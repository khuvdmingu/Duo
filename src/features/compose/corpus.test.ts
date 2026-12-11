import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { appWordsForTest } from './testdata'
import { buildLexicon, findGPs, tokenize, type GP, type Tok } from './tokens'
import { makeItem, trapCandidates, type Item } from './items'
import { gradeToks, gradeWrite, normText } from './grade'
import { plainExample } from '@/data/load'
import * as T from './tuning'

/*
 * 전체 예문에 돌리기 (문서 13장 자료 시험, 12/11). 숫자는 문서 16장에 적었다.
 * 평소 pnpm test 에선 열 문장에 하나만 돈다 (전체는 50초 가까이 걸려서).
 * 전체로 다시 재려면: COMPOSE_CORPUS=all COMPOSE_REPORT=<json 경로> pnpm vitest run src/features/compose/corpus.test.ts
 */
const words = appWordsForTest()
const lex = buildLexicon(words)
const rng = () => 0.37
const all = words.flatMap((w) => w.examples.filter((e) => e.ko && /\[[^\]]+\]/.test(e.en)).map((e) => ({ w, en: e.en, ko: e.ko! })))
const srcs = process.env.COMPOSE_CORPUS === 'all' ? all : all.filter((_, i) => i % 10 === 0)
const report: Record<string, unknown> = {}

/** 함정을 정답 자리에 넣은 토큰 줄 */
function withTrap(ans: Tok[], tr: { tok: Tok; vs: number; extra?: true }): Tok[] {
  const a = ans.slice()
  if (tr.extra) a.splice(tr.vs, 0, tr.tok)
  else a[tr.vs] = tr.tok
  return a
}

describe('전체 예문 (자료 시험)', { timeout: 300_000 }, () => {
  it('토큰으로 자르고 다시 붙이면 원문과 같다 (문장부호 빼고)', () => {
    let same = 0
    const bad: string[] = []
    for (const s of srcs) {
      const toks = tokenize(s.en, lex, s.w.id)
      const want = normText(plainExample(s.en)).replace(/(^|\s)['‘’]+|['‘’]+(?=\s|$)/g, '$1').replace(/—/g, ' ').replace(/\s+/g, ' ').trim()
      const got = toks.map((t) => t.k).join(' ').replace(/(^|\s)'+|(?<!s)'+(?=\s|$)/g, '$1')
      if (want.replace(/'(?=\s|$)/g, '') === got.replace(/'(?=\s|$)/g, '')) same++
      else if (bad.length < 10) bad.push(`${want} ≠ ${got}`)
    }
    report.sentences = srcs.length
    report.roundtrip = same
    report.roundtripBad = bad
    expect(same / srcs.length).toBeGreaterThan(0.999)
  })

  it('정답을 그대로 넣으면 ok (조각 꼴 · 직접 쓰기)', () => {
    let chipOk = 0
    let writeOk = 0
    const bad: string[] = []
    for (const s of srcs) {
      const src = { key: s.en, wordId: s.w.id, en: s.en, ko: s.ko }
      const it2 = makeItem(src, 2, lex, {}, rng)!
      if (gradeToks(it2, it2.ans, lex).res === 'ok') chipOk++
      const it5 = makeItem(src, 5, lex, {}, rng)
      if (it5 && gradeWrite(it5, plainExample(s.en), lex, s.en).res === 'ok') writeOk++
      else if (bad.length < 10) bad.push(s.en)
    }
    report.selfChipOk = chipOk
    report.selfWriteOk = writeOk
    report.selfWriteBad = bad
    expect(chipOk).toBe(srcs.length)
    expect(writeOk / srcs.length).toBeGreaterThan(0.999)
  })

  it('함정을 정답 자리에 넣으면 그 함정의 지점으로 나뉜다', () => {
    const by: Record<string, { n: number; right: number; miss: string[] }> = {}
    let noTrap = 0
    for (const s of srcs) {
      const it2 = makeItem({ key: s.en, wordId: s.w.id, en: s.en, ko: s.ko }, 2, lex, {}, rng)!
      const cands = trapCandidates(it2.ans, lex)
      if (!cands.length) noTrap++
      for (const tr of cands) {
        const g = gradeToks(it2, withTrap(it2.ans, tr), lex)
        const x = (by[tr.gp] ??= { n: 0, right: 0, miss: [] })
        x.n++
        const right = g.diffs.length === 1 && g.diffs[0].gp === tr.gp && g.diffs[0].hard === !tr.soft
        if (right) x.right++
        else if (x.miss.length < 5) x.miss.push(`${plainExample(s.en)} | ${tr.tok.k}@${tr.vs} → ${g.diffs.map((d) => d.gp + '.' + d.sub).join(',')}`)
      }
    }
    report.noTrap = noTrap
    report.traps = Object.fromEntries(Object.entries(by).map(([g, x]) => [g, { n: x.n, right: x.right, miss: x.miss }]))
    for (const x of Object.values(by)) expect(x.right / x.n).toBeGreaterThan(0.95)
  })

  it('단마다 만들 수 있는 문항 수 · 길이 띠 · 칸을 못 만드는 문장', () => {
    const lens: Record<string, number> = {}
    const makeable: Record<number, number> = {}
    const inBand: Record<number, number> = {}
    let noSlot = 0
    for (const s of srcs) {
      const src = { key: s.en, wordId: s.w.id, en: s.en, ko: s.ko }
      const n = tokenize(s.en, lex, s.w.id).length
      const b = n <= 7 ? '≤7' : n <= 9 ? '8~9' : n <= 11 ? '10~11' : '12+'
      lens[b] = (lens[b] ?? 0) + 1
      for (const lv of [1, 2, 3, 4, 5] as const) {
        const [lo, hi] = T.LEN_BAND[lv]
        if (n < lo || n > hi) continue
        inBand[lv] = (inBand[lv] ?? 0) + 1
        const it = makeItem(src, lv, lex, {}, rng)
        if (it) makeable[lv] = (makeable[lv] ?? 0) + 1
        else if (lv === 4) noSlot++
      }
    }
    // L0: 연어
    let colloc = 0
    let collocOk = 0
    for (const [wi, w] of words.entries()) {
      if (srcs !== all && wi % 10) continue
      for (const c of w.collocations ?? []) {
        colloc++
        if (makeItem({ key: c.en, wordId: w.id, en: c.en, ko: c.ko, colloc: true }, 0, lex, {}, rng)) collocOk++
      }
    }
    report.lengths = lens
    report.inBand = inBand
    report.makeable = makeable
    report.l4NoSlot = noSlot
    report.colloc = { n: colloc, makeable: collocOk }
    expect(makeable[2]).toBeGreaterThan(srcs.length / 10)
  })

  it('문법 지점이 든 문장 수 (토큰으로 센 값, 3.1 의 정규식 어림을 바꾼다)', () => {
    const cnt: Record<string, number> = {}
    const bump = (k: string) => (cnt[k] = (cnt[k] ?? 0) + 1)
    let unknownForms = 0
    let zeroUnknown = 0
    for (const s of srcs) {
      const toks = tokenize(s.en, lex, s.w.id)
      for (const g of findGPs(toks, lex) as GP[]) bump(g)
      const ks = toks.map((t) => t.k)
      const isBe = (k: string) => ['am', 'is', 'are', 'was', 'were', 'be', 'been', 'being'].includes(k)
      const isHave = (k: string) => ['have', 'has', 'had', 'having'].includes(k)
      const skip = (i: number) => (['not', 'already', 'just', 'never', 'also', 'recently', 'always', 'still', 'been', 'being', 'ever'].includes(ks[i]) ? i - 1 : i)
      let perf = false
      let prog = false
      let pass = false
      toks.forEach((t, i) => {
        const p = skip(i - 1)
        const pk = ks[p] ?? ''
        if (t.form === 'pp' && isHave(pk)) perf = true
        if (t.form === 'pp' && isBe(pk)) pass = true
        if (t.k === 'been' && isHave(ks[skip(i - 1)] ?? '')) perf = true
        if (t.form === 'ing' && isBe(pk)) prog = true
      })
      if (perf) bump('perfect')
      if (prog) bump('progressive')
      if (pass) bump('passive')
      if (toks.some((t) => t.cls === 'modal')) bump('modal')
      if (toks.some((t, i) => i > 0 && ['who', 'which', 'whose', 'where'].includes(t.k))) bump('relative')
      if (ks.includes('if')) bump('if')
      const unk = toks.filter((t) => !t.cls && !t.w && !/^\d/.test(t.k) && !/^[A-Z]/.test(t.t)).length
      unknownForms += unk
      if (!unk) zeroUnknown++
    }
    report.gpSentences = cnt
    report.unknownForms = unknownForms
    report.zeroUnknownSentences = zeroUnknown
    expect(cnt.order).toBe(srcs.length)
  })

  it('첫 낱말을 소문자로 내린 것 표본 (눈으로 보는 용) · 보고서 쓰기', () => {
    const lowered: string[] = []
    const kept: string[] = []
    for (const s of srcs) {
      const first = plainExample(s.en).trim().split(/\s+/)[0].replace(/^[^A-Za-z]+/, '')
      const t = tokenize(s.en, lex, s.w.id)[0]
      if (!t || !/^[A-Z]/.test(first) || first === 'I' || first.startsWith("I'")) continue
      if (/^[a-z]/.test(t.t)) lowered.push(first)
      else kept.push(first)
    }
    const step = Math.max(1, Math.floor(lowered.length / 100))
    report.firstLowered = lowered.length
    report.firstKept = kept.length
    report.firstLoweredSample = lowered.filter((_, i) => i % step === 0).slice(0, 100)
    report.firstKeptSample = [...new Set(kept)].slice(0, 80)
    const out = process.env.COMPOSE_REPORT
    if (out) writeFileSync(out, JSON.stringify(report, null, 1))
    expect(lowered.length).toBeGreaterThan(0)
  })
})

export type { Item }
