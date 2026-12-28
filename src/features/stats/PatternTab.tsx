import { useEffect, useState, type ReactNode } from 'react'
import { Emoji } from '@/components/Emoji'
import { lines } from '@/components/Lines'
import { db } from '@/db/db'
import type { Level } from '@/data/types'
import { cn } from '@/lib/utils'
import { getSettings } from '@/srs/session'
import { spellAnswer } from '@/srs/mistakes'
import { learnerModel, type LearnerModel } from '@/srs/model'

/*
 * 통계 「내 패턴」: 내 답 기록으로 알아낸 것과, 그래서 앱이 바꾼 것 (srs/model.ts).
 * 기록이 적을 땐 「더 쌓이면 보여요」로. 모든 계산은 폰 안에서만.
 */
const SKILL_KO: Record<string, string> = { meaning: '뜻 카드', spelling: '빈칸 문장', listening: '듣고 쓰기', sense: '다른 뜻' }
const pct = (x: number) => `${Math.round(x * 100)}%`

export function PatternTab() {
  const [m, setM] = useState<LearnerModel | null>(null)
  const [adaptive, setAdaptive] = useState(true)
  const [check, setCheck] = useState<{ n: number; ok: number } | null>(null)
  const [spellWeak, setSpellWeak] = useState<SpellWeak[] | null>(null)
  useEffect(() => {
    void getSettings().then(async (s) => {
      setAdaptive(s.adaptive !== false)
      setM(await learnerModel(s, true))
    })
    void db.words
      .filter((w) => !!w.decision?.check)
      .toArray()
      .then((ws) => setCheck({ n: ws.length, ok: ws.filter((w) => w.decision!.check!.ok).length }))
    void spellingWeakWords().then(setSpellWeak)
  }, [])
  if (!m) return <p className="p-8 text-muted-foreground">기록을 살펴보는 중…</p>

  const weak = m.clusters.filter((c) => c.delta < -0.3).slice(0, 3)
  const strong = [...m.clusters].reverse().filter((c) => c.delta > 0.3).slice(0, 3)
  const slots = m.slots.filter((s) => s.sessions > 0)
  const best = [...slots].filter((s) => s.sessions >= 2).sort((a, b) => b.acc - a.acc)[0]

  return (
    <div className="flex flex-col gap-3">
      <Box emoji="brain" title="내 실력으로 본 「알 확률」">
        {!m.ready && <Wait n={m.n} need={30} what="고른 단어, 첫 복습" />}
        <div className="flex flex-col gap-2">
          {(['A2', 'B1', 'B2', 'C1'] as Level[]).map((lv) => (
            <div key={lv} className="flex items-center gap-3">
              <span className="w-8 text-sm font-semibold">{lv}</span>
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: pct(m.levelP[lv] ?? 0) }} />
              </div>
              <span className="w-10 text-right text-sm tabular-nums">{pct(m.levelP[lv] ?? 0)}</span>
            </div>
          ))}
        </div>
        <Note>{lines('그 수준의 보통 단어를 내가 알 확률이에요. 고른 단어, 거르기, 첫 복습, 어휘량 재기 결과로 계산해요.')}</Note>
      </Box>

      <Box emoji="bullseye" title="그래서 새 단어는 이렇게 골라요">
        <p>
          {lines(
            adaptive
              ? m.ready
                ? '목표 수준 안에서 알 확률 45~90%인 「조금 어려운」 단어부터 내요. 이미 알 것 같은 단어(90% 넘음)는 뒤로 미루고, 약한 묶음은 먼저 내요.'
                : '기록이 30개쯤 쌓이면 알 확률에 맞춰 새 단어 순서를 바꿔요. 그 전엔 원래 순서대로 나와요.'
              : '설정에서 「내 실력에 맞춰 새 단어 고르기」를 껐어요. 원래 순서대로 나와요.',
          )}
        </p>
      </Box>

      <Box emoji="card-index-dividers" title="약한 묶음, 강한 묶음">
        {!weak.length && !strong.length && m.clusters.length ? (
          // 묶음이 모였는데 치우친 게 없는 것이지 기록이 모자란 게 아니다 (「14/1」로 보였다, 12/22)
          <p className="rounded-md bg-muted/60 px-3 py-2 text-meta text-muted-foreground">{lines('아직 눈에 띄게 약하거나 강한 묶음이 없어요. 주제와 품사를 고르게 아는 편이에요.')}</p>
        ) : !weak.length && !strong.length ? (
          <Wait n={m.clusters.length} need={1} what="주제, 품사별 기록 (묶음마다 5개)" />
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Col title="😣 더 자주 낼게요" rows={weak.map((c) => [c.label, `${pct(c.acc)}, ${c.n}개`])} tone="danger" />
            <Col title="😎 이미 강해요" rows={strong.map((c) => [c.label, `${pct(c.acc)}, ${c.n}개`])} tone="success" />
          </div>
        )}
        <Note>주제 태그, 품사마다 예상보다 더 아는지, 덜 아는지 봐요.</Note>
      </Box>

      <Box emoji="calendar" title="시간대별">
        {!slots.length ? (
          <Wait n={m.answers} need={20} what="답" />
        ) : (
          <div className="flex flex-col gap-1.5">
            {slots.map((s) => (
              <div key={s.key} className="flex items-center justify-between rounded-md bg-muted/60 px-3 py-2 text-meta">
                <span className="font-semibold">
                  {s.label}
                  {best?.key === s.key && <span className="text-primary">, 제일 잘 돼요</span>}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  {s.sessions}판, 한 판 {s.medianCards}장, 정답 {pct(s.acc)}
                </span>
              </div>
            ))}
          </div>
        )}
        <Note>시작 창의 기본 개수를 그 시간대에 보통 푸는 만큼으로 맞춰요.</Note>
      </Box>

      <Box emoji="high-voltage" title="지치는 지점">
        {m.fatigueCurve.length < 2 ? (
          <Wait n={m.fatigueCurve.reduce((s, b) => s + b.n, 0)} need={40} what="15장 넘게 푼 판의 답" />
        ) : (
          <>
            <div className="flex h-16 items-end gap-1.5">
              {m.fatigueCurve.slice(0, 8).map((b) => (
                <div key={b.from} className="flex flex-1 flex-col items-center gap-1">
                  <div className={cn('w-full rounded-t-sm', m.fatigueAt !== null && b.from > m.fatigueAt ? 'bg-warning' : 'bg-primary')} style={{ height: `${Math.max(6, b.acc * 100)}%` }} />
                  <span className="text-cap text-muted-foreground">{b.from}~</span>
                </div>
              ))}
            </div>
            <p>{m.fatigueAt ? lines(`한 판에서 ${m.fatigueAt}장쯤 넘어가면 정답률이 떨어져요. 그쯤 「여기서 끊어도 돼요」라고 알려 드려요.`) : '아직은 한 판이 길어져도 정답률이 잘 버텨요.'}</p>
          </>
        )}
      </Box>

      <Box emoji="memo" title="카드 종류별 정답률">
        {!m.skills.length ? (
          <Wait n={0} need={1} what="복습" />
        ) : (
          <div className="flex flex-col gap-1.5">
            {m.skills.map((s) => (
              <div key={s.skill} className="flex items-center justify-between text-meta">
                <span>{SKILL_KO[s.skill] ?? s.skill}</span>
                <span className="tabular-nums text-muted-foreground">
                  {pct(s.acc)}, {s.n}장
                </span>
              </div>
            ))}
          </div>
        )}
      </Box>

      <Box emoji="open-book" title="뜻은 아는데 철자가 약한 단어">
        {!spellWeak?.length ? (
          <Note>{lines('아직 없어요. 뜻 카드는 잘 맞히는데 빈칸(철자)에서 틀린 단어가 여기 모여요.')}</Note>
        ) : (
          <div className="flex flex-col gap-1.5">
            {spellWeak.map((s) => (
              <div key={s.lemma} className="flex flex-wrap items-center justify-between gap-x-2 rounded-md bg-muted/60 px-3 py-2 text-meta">
                {/* 글자를 키우면 긴 단어가 「철자 1번 틀림」과 겹쳤다 → 다음 줄로 (12/23) */}
                <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                  <span lang="en" className="font-word text-body font-semibold">{s.lemma}</span>
                  {s.typed && <span lang="en" className="font-word text-danger line-through">{s.typed}</span>}
                  {s.answer && s.answer !== s.lemma && <span lang="en" className="font-word text-muted-foreground">→ {s.answer}</span>}
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">철자 {s.misses}번 틀림</span>
              </div>
            ))}
          </div>
        )}
        <Note>{lines('뜻을 아는 게 먼저라, 이 단어들은 뜻 카드는 맞은 걸로 치고 빈칸 카드로 철자만 더 자주 연습해요. 최근 30일 기록이에요.')}</Note>
      </Box>

      <Box emoji="eyes" title="안다고 한 단어, 진짜 알았을까">
        {!check?.n ? (
          <Note>{lines('아직 확인한 단어가 없어요. 3~10일 뒤 뜻 카드로 다시 물어봐요. 「고른 단어」에서 바로 확인해도 돼요.')}</Note>
        ) : (
          <p>
            {lines(`확인한 ${check.n}개 중 ${check.ok}개를 맞혔어요 (${pct(check.ok / check.n)}).${check.n > check.ok ? ` 틀린 ${check.n - check.ok}개는 다시 외울 단어로 옮겼어요.` : ''}`)}
          </p>
        )}
      </Box>

      {m.confusions.length > 0 && (
        <Box emoji="light-bulb" title="헷갈린 철자">
          <div className="flex flex-col gap-1.5">
            {m.confusions.map((c, i) => (
              <div lang="en" key={`${c.at}|${c.typed}|${i}`} className="flex flex-wrap items-center gap-x-2 font-word text-note">
                <span className="text-danger line-through">{c.typed}</span>
                <span className="text-muted-foreground">→</span>
                <span className="font-semibold">{c.lemma}</span>
              </div>
            ))}
          </div>
        </Box>
      )}
      <p className="px-1 text-cap text-muted-foreground">기록은 이 폰 안에서만 계산하고 밖으로 보내지 않아요.</p>
    </div>
  )
}

interface SpellWeak {
  lemma: string
  misses: number
  typed?: string
  /** 그 자리의 정답 (빈칸이 바뀐 꼴이면 표제어와 다르다) */
  answer?: string
}

/** 최근 30일 빈칸(철자)에서 틀렸지만 뜻은 아는 단어 (뜻 카드 기억 3일 넘음 또는 아는 단어), 많이 틀린 순 8개 */
async function spellingWeakWords(): Promise<SpellWeak[]> {
  const since = Date.now() - 30 * 86_400_000
  const misses = await db.logs
    .where('at')
    .aboveOrEqual(since)
    .and((l) => l.skill === 'spelling' && !l.correct)
    .toArray()
  const by = new Map<string, { misses: number; typed?: string; ex?: string }>()
  for (const l of misses) {
    const x = by.get(l.wordId) ?? { misses: 0 }
    x.misses++
    if (l.typed) {
      x.typed = l.typed
      x.ex = l.ex
    }
    by.set(l.wordId, x)
  }
  const ids = [...by.keys()]
  const [words, meaning] = await Promise.all([db.words.bulkGet(ids), db.cards.bulkGet(ids.map((id) => `${id}|meaning`))])
  return ids
    .map((id, i) => ({ id, w: words[i], m: meaning[i] }))
    .filter((x) => x.w && (x.w.status === 'known' || (x.m?.fsrs.stability ?? 0) >= 3))
    .map((x) => {
      const { misses, typed, ex } = by.get(x.id)!
      return { lemma: x.w!.lemma, misses, typed, answer: typed ? spellAnswer(x.w!, typed, ex) : undefined }
    })
    .sort((a, b) => b.misses - a.misses)
    .slice(0, 8)
}

function Box({ emoji, title, children }: { emoji: string; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-4 text-note leading-6">
      <div className="flex items-center gap-3">
        <Emoji name={emoji} className="size-8" />
        <h2 className="text-body font-bold">{title}</h2>
      </div>
      {children}
    </section>
  )
}

function Note({ children }: { children: ReactNode }) {
  return <p className="text-cap leading-5 text-muted-foreground">{children}</p>
}

function Wait({ n, need, what }: { n: number; need: number; what: string }) {
  return (
    <p className="rounded-md bg-muted/60 px-3 py-2 text-meta text-muted-foreground">
      기록이 더 쌓이면 보여요. 지금 {what} {n}/{need}
    </p>
  )
}

function Col({ title, rows, tone }: { title: string; rows: [string, string][]; tone: 'danger' | 'success' }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-md bg-muted/60 px-3 py-2">
      <span className={cn('text-cap font-semibold', tone === 'danger' ? 'text-danger' : 'text-success')}>{title}</span>
      {rows.length ? (
        rows.map(([a, b]) => (
          <span key={a} className="flex flex-col text-meta leading-5">
            <span className="font-semibold">{a}</span>
            <span className="text-cap text-muted-foreground">{b}</span>
          </span>
        ))
      ) : (
        <span className="text-cap text-muted-foreground">아직 없어요</span>
      )}
    </div>
  )
}
