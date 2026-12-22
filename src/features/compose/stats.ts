import { getKV } from '@/db/db'
import { dayKey } from '@/srs/streak'
import type { Mode } from './items'
import { GP_NAME, LV_NAME, MODE_NAME, subName } from './labels'
import { LOG_KEY, loadComposeState, type ComposeLogRow } from './round'
import { addDaysKey as addDays, errMean, median, type ComposeState } from './skill'
import { GPS, type GP } from './tokens'

/*
 * 문장 만들기 통계 (12/11, 문서 8.5): 통계 화면 카드 하나 + 학습 리포트 한 문단.
 * 셈은 순수 함수 composeSummary · reportLines, DB 는 loadComposeSummary 만 읽는다.
 */

export interface GpLine {
  gp: GP
  /** 최근 30일 · 그 전 30일: 그 지점을 물은 문항 수와 맞힌 수 (힌트·self 뺌) */
  now: { n: number; ok: number }
  prev: { n: number; ok: number }
}

export interface ComposeSummary {
  lv: number
  items: number
  rounds: number
  gps: GpLine[]
  /** 가장 자주 틀린 갈래 (최근 30일, 굳은 차이) */
  top: { gp: GP; sub: string; n: number }[]
  /** 무른 차이 수 (the/a 를 다르게 고름 등) · 「맞아요」로 넘긴 수 */
  soft: number
  self: number
  hint: number
  /** 단마다 걸린 시간 가운데값(초)과 문항 수 */
  pace: { lv: number; sec: number; n: number }[]
  /** 연습 꼴 (12/12): 최근 30일 문항 수 · 맞힌 수(힌트·self 뺌, 빠르게 다시는 한도 안에 맞힌 수) · 가장 자주 틀린 갈래 · 걸린 시간 가운데값(초) */
  modes: { m: Mode; n: number; ok: number; counted: number; top?: { gp: GP; sub: string; n: number }; sec: number; self: number }[]
}

function modeSummary(log: ComposeLogRow[], from30: string): ComposeSummary['modes'] {
  const out: ComposeSummary['modes'] = []
  for (const m of ['dict', 'fix', 'fast'] as Mode[]) {
    // 그 판 끝에 한 번 더 낸 줄(retry)은 빼고 센다
    const rows = log.filter((r) => r.m === m && r.d >= from30 && !r.retry)
    if (!rows.length) continue
    const counted = rows.filter((r) => !r.hint && r.res !== 'self')
    const subs = new Map<string, { gp: GP; sub: string; n: number }>()
    for (const r of counted)
      for (const d of r.diffs ?? []) {
        if (d.length !== 2) continue
        const k = `${d[0]}.${d[1]}`
        subs.set(k, { gp: d[0], sub: d[1], n: (subs.get(k)?.n ?? 0) + 1 })
      }
    out.push({
      // 빠르게 다시는 시간 한도 안에 맞힌 것만 맞힌 수로
      m, n: rows.length, counted: counted.length, ok: counted.filter((r) => (r.res === 'ok' || r.res === 'soft') && !r.over).length,
      top: [...subs.values()].sort((a, b) => b.n - a.n)[0],
      // 힌트 없이 푼 문항이 없으면 NaN — 보고서에는 「–」 (Duet C7: 「한 문항 NaN초」)
      sec: Math.round(median(rows.filter((r) => !r.hint).map((r) => r.ms)) / 100) / 10,
      // 「보여 준 문장도 맞아요」로 넘긴 수 — 고치기에서 이 수가 큰 갈래가 문항 규칙이 헐거운 곳이다
      self: rows.filter((r) => r.res === 'self').length,
    })
  }
  return out
}

export function composeSummary(st: ComposeState, log: ComposeLogRow[], today: string): ComposeSummary {
  const from30 = addDays(today, -29)
  const from60 = addDays(today, -59)
  const lines = new Map<GP, GpLine>()
  const subs = new Map<string, { gp: GP; sub: string; n: number }>()
  let soft = 0
  let self = 0
  let hint = 0
  // 연습 꼴(듣고 쓰기 · 고치기) 줄은 만들기 통계에 넣지 않는다 — 따로 modes 에
  const make = log.filter((r) => !r.m)
  for (const r of make) {
    if (r.d < from60) continue
    const recent = r.d >= from30
    if (recent && r.res === 'self') self++
    if (recent && r.hint) hint++
    if (r.hint || r.res === 'self') continue
    const hard = new Set((r.diffs ?? []).filter((d) => d.length === 2).map((d) => d[0]))
    if (recent) soft += (r.diffs ?? []).filter((d) => d.length === 3).length
    for (const g of r.stake) {
      const x = lines.get(g) ?? { gp: g, now: { n: 0, ok: 0 }, prev: { n: 0, ok: 0 } }
      const b = recent ? x.now : x.prev
      b.n++
      if (!hard.has(g)) b.ok++
      lines.set(g, x)
    }
    if (recent)
      for (const d of r.diffs ?? []) {
        if (d.length !== 2) continue
        const k = `${d[0]}.${d[1]}`
        subs.set(k, { gp: d[0], sub: d[1], n: (subs.get(k)?.n ?? 0) + 1 })
      }
  }
  const byLv = new Map<number, number[]>()
  for (const r of make) if (r.d >= from30 && !r.hint) byLv.set(r.lv, [...(byLv.get(r.lv) ?? []), r.ms])
  return {
    lv: st.lv,
    items: st.items ?? make.length,
    rounds: st.rounds ?? 0,
    gps: GPS.filter((g) => lines.has(g)).map((g) => lines.get(g)!),
    top: [...subs.values()].sort((a, b) => b.n - a.n).slice(0, 3),
    soft,
    self,
    hint,
    pace: [...byLv.entries()].sort((a, b) => a[0] - b[0]).map(([lv, ms]) => ({ lv, sec: Math.round(median(ms) / 100) / 10, n: ms.length })),
    modes: modeSummary(log, from30),
  }
}

const pct = (ok: number, n: number) => (n ? `${Math.round((ok / n) * 100)}%` : '–')

/** 학습 리포트 한 문단 (문서 8.5): 이 숫자로 tuning.ts 의 상수를 다시 맞춘다 */
export function reportLines(sum: ComposeSummary, st: ComposeState, now: number): string[] {
  const L: string[] = []
  L.push('## 문장 만들기 (한→영, 최근 30일)')
  const modeLines = sum.modes.map(
    (x) => `- ${MODE_NAME[x.m]}: ${x.n}문항, 맞힌 비율 ${pct(x.ok, x.counted)}, 한 문항 ${Number.isFinite(x.sec) ? `${x.sec}초` : '–'}${x.top ? `, 자주 틀린 곳 ${subName(x.top.gp, x.top.sub)} ${x.top.n}번` : ''}${x.self ? `, 「맞아요」로 넘김 ${x.self}` : ''}${x.m === 'dict' ? `, 문장 길이 띠 ${st.px?.dict?.band ?? '-'}` : x.m === 'fast' ? `, 빠르기 단 ${st.px?.fast?.band ?? '-'}` : ''}`,
  )
  if (!sum.items) {
    L.push('- 아직 안 했음', ...modeLines)
    return L
  }
  L.push(`- 지금 단 L${sum.lv} ${LV_NAME[sum.lv] ?? ''}, 푼 문항 ${sum.items}개, ${sum.rounds}판, 힌트 ${sum.hint}, 「맞아요」로 넘김 ${sum.self}, 무른 차이(a/the 등) ${sum.soft}`)
  L.push(`- 지점별 맞힌 비율 (최근 30일 / 그 전 30일): ${sum.gps.map((g) => `${GP_NAME[g.gp]} ${pct(g.now.ok, g.now.n)}(${g.now.n}) / ${pct(g.prev.ok, g.prev.n)}`).join(', ')}`)
  const gpModel = GPS.filter((g) => st.gp[g]).map((g) => `${GP_NAME[g]} ${Math.round(errMean(st.gp[g], now) * 100)}%`)
  if (gpModel.length) L.push(`- 약점 모델 (틀릴 확률 평균, 반감기 30일): ${gpModel.join(', ')}`)
  if (sum.top.length) L.push(`- 자주 틀린 갈래: ${sum.top.map((t) => `${subName(t.gp, t.sub)} ${t.n}번`).join(', ')}`)
  if (sum.pace.length) L.push(`- 단마다 한 문항 걸린 시간(가운데값): ${sum.pace.map((p) => `L${p.lv} ${p.sec}초(${p.n})`).join(', ')}`)
  L.push(...modeLines)
  return L
}

export async function loadComposeSummary(now = Date.now()): Promise<{ sum: ComposeSummary; st: ComposeState }> {
  const [st, log] = await Promise.all([loadComposeState(), getKV<ComposeLogRow[]>(LOG_KEY, [])])
  return { sum: composeSummary(st, log, dayKey(new Date(now))), st }
}

export async function composeReport(now = Date.now()): Promise<string[]> {
  const { sum, st } = await loadComposeSummary(now)
  return reportLines(sum, st, now)
}
