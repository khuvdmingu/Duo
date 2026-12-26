import { recordMeaningMix } from '@/srs/meaningMix'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, HelpCircle, X } from 'lucide-react'
import { lines } from '@/components/Lines'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { TopBar } from '@/components/TopBar'
import { db } from '@/db/db'
import { koParts } from '@/data/senses'
import { sameMeaning } from '@/data/sameMeaning'
import type { Word } from '@/data/types'
import { shuffle } from '@/lib/utils'
import { sfx } from '@/lib/sfx'
import { PosTag } from '@/features/study/WordDetail'
import { LeaveSheet, useBackGuard } from '@/components/LeaveSheet'
import { fitWord } from '@/lib/fitWord'

/*
 * 뜻 확인: 「안다」는 「본 적 있다」일 수도 있다 (알아보기 ≠ 뜻 알기).
 * 안다고 한 단어 몇 개를 4지선다로 뜻까지 확인해, 어휘량 재기는 점수에 반영하고
 * 거르기는 뜻을 모른 단어를 바로 배울 단어로 돌린다.
 */
export interface MeaningCheckResult {
  wordId: string
  level: Word['level']
  ok: boolean
}

interface Q {
  word: Word
  options: string[]
  /** 보기마다 그 뜻의 단어 (헷갈린 뜻을 오답노트에 남길 때, 12/10) */
  lemmas?: (string | undefined)[]
  answer: number
}

/** 안다고 한 단어 중 확인할 단어 고르기: 수준마다 고르게 (높은 수준 먼저), 최대 n개 */
export function pickForCheck(known: Word[], n = 10): Word[] {
  const withKo = known.filter((w) => w.ko)
  const byLevel = new Map<string, Word[]>()
  for (const w of shuffle(withKo)) byLevel.set(w.level ?? '-', [...(byLevel.get(w.level ?? '-') ?? []), w])
  const order = ['C1', 'B2', 'B1', 'A2', 'A1', '-']
  const out: Word[] = []
  while (out.length < Math.min(n, withKo.length)) {
    let added = false
    for (const lv of order) {
      const next = byLevel.get(lv)?.shift()
      if (next && out.length < n) {
        out.push(next)
        added = true
      }
    }
    if (!added) break
  }
  return out
}

/** 두 낱말의 앞에서부터 같은 글자 수 */
export const prefixLen = (a: string, b: string): number => {
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  return i
}

/**
 * 정답 보기 글 (12/10 결정 ⑪): feedback「피드백, 의견」처럼 대표 뜻에 외래어 표기가 그대로 있으면 소리로 맞힌다 →
 * 뜻 토막이 둘 넘으면 외래어 표기 아닌 쪽만 보기로 (토막이 하나뿐이면 그대로)
 */
export function answerText(w: Pick<Word, 'ko' | 'loan'>): string {
  if (!w.loan?.same || !w.loan.ko) return w.ko
  const loanKo = w.loan.ko.replace(/\s/g, '')
  const parts = koParts(w.ko)
  const rest = parts.filter((k) => k.replace(/\s/g, '') !== loanKo)
  return rest.length && rest.length < parts.length ? rest.join(', ') : w.ko
}

/**
 * 4지선다 오답 3개 (12/9 C4-1): 무작위 같은 수준 단어만이면 너무 쉬워 「본 적은 있는데 뜻은 모름」을 못 거른다.
 * - 1~2개는 뜻이 가까운 단어(가까운 단어 nn, 같은 의미 묶음 sem)에서, 같은 품사 먼저
 * - 나머지는 예전처럼 같은 품사·같은 수준(없으면 같은 품사)
 * - 뜻이 사실상 같은 말은 오답으로 안 쓴다: 유의어(syn), 같은 표제어, 뜻 토막이 겹치는 단어, 글자는 달라도 뜻이 같은 짝(data/sameMeaning.ts, 12/27)
 */
export function pickDistractors(w: Word, pool: Word[], rand: () => number = Math.random): string[] {
  // 다른 뜻까지 본다 (12/10 F5: busy[바쁜 / 붐비는] 에 「붐비는」이 틀린 보기로 나와 정답이 둘이던 것)
  const allSenses = new Set([w.ko, ...(w.moreSenses ?? []).map((s) => s.ko)].flatMap(koParts))
  const mine = allSenses
  // 12/10 V2: 같은 어근 다른 품사(begin 의 보기로 「시작, 처음」= beginning)도 정답 같아 뺀다 — 앞 5글자 넘게 같은 표제어
  const sameRoot = (p: Word) => prefixLen(p.lemma, w.lemma) >= 5
  const synonym = (p: Word) =>
    p.id === w.id || p.lemma === w.lemma || p.ko === w.ko || !!w.syn?.includes(p.lemma) || !!p.syn?.includes(w.lemma) || koParts(p.ko).some((k) => mine.has(k)) || sameRoot(p) || sameMeaning(w, p)
  const ok = pool.filter((p) => p.ko && !synonym(p))
  const mix = <T,>(xs: T[]) => xs.map((x) => ({ x, r: rand() })).sort((a, b) => a.r - b.r).map((y) => y.x)
  const nn = new Set(w.nn ?? [])
  // 가까운 보기는 같은 품사만 (12/10 V2: 다른 품사 nn 은 문법만으로 지워지고 같은 어근 낱말이 끌려왔다)
  const close = [...mix(ok.filter((p) => nn.has(p.id) && p.pos === w.pos)), ...mix(ok.filter((p) => w.sem !== undefined && p.sem === w.sem && p.pos === w.pos && !nn.has(p.id)))]
  const out: string[] = []
  const add = (ko: string) => !out.includes(ko) && out.length < 3 && out.push(ko)
  // 콩글리시(12/9): 한국에서 쓰는 뜻을 틀린 보기로 꼭 넣는다 — 「로열티라서 안다」가 뜻까지 아는 건지 가른다.
  // 영어에도 있는 다른 뜻(bug 「버그」)은 틀린 보기가 될 수 없어 ff 만, 다른 뜻 목록과 겹쳐도 뺀다
  if (w.loan?.ff && w.loan.note && !koParts(w.loan.note).some((k) => allSenses.has(k))) add(w.loan.note)
  // 콩글리시 보기는 「가까운 보기」 수에 안 친다 (12/10)
  const nClose = out.length + (rand() < 0.5 ? 1 : 2)
  for (const p of close) if (out.length < nClose) add(p.ko)
  const same = ok.filter((p) => p.pos === w.pos)
  const near = same.filter((p) => p.level === w.level)
  for (const p of mix(near.length >= 3 ? near : same)) add(p.ko)
  for (const p of mix(ok)) add(p.ko) // 같은 품사가 모자랄 때
  return out
}

export function MeaningCheck({
  words,
  title,
  onDone,
  onExit,
  canSavePartial = false,
  before,
}: {
  words: Word[]
  title: string
  onDone: (r: MeaningCheckResult[]) => void
  onExit: () => void
  canSavePartial?: boolean
  /** 이 화면 앞 단계에서 이미 답한 것이 있다 (어휘량 재기): 뜻을 하나도 안 골랐어도 나갈 때 묻고, 저장하면 앞 단계 답만으로 끝낸다
   *  (12/24 QA: 첫 뜻 문제에서 뒤로 가면 묻지 않고 나가, 재기에 답한 것이 모두 사라졌다) */
  before?: { summary: string; note: string; confirmNote: string }
}) {
  const [qs, setQs] = useState<Q[] | null>(null)
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [results, setResults] = useState<MeaningCheckResult[]>([])

  // 오답 보기: 뜻이 가까운 단어 1~2개 + 같은 품사·수준의 다른 단어 (pickDistractors)
  useEffect(() => {
    void db.words.toArray().then((all) => {
      const pool = all.filter((w) => w.ko && w.source !== 'user')
      const lemmaOf = new Map(pool.map((p) => [p.ko, p.lemma] as const))
      setQs(
        words.map((w) => {
          const right = answerText(w)
          const options = shuffle([right, ...pickDistractors(w, pool)])
          return { word: w, options, lemmas: options.map((o) => (o === right ? w.lemma : lemmaOf.get(o))), answer: options.indexOf(right) }
        }),
      )
    })
  }, [words])

  // 중간에 나가기: 답한 게 있으면 저장할지 묻는다 (휴대폰 뒤로 가기도 같이)
  const [askExit, setAskExit] = useState(false)
  const leave = () => (before || (canSavePartial && results.length > 0) ? setAskExit(true) : onExit())
  useBackGuard(leave)
  // 답한 뒤 다음 문제로 넘어가는 타이머. 나가기 창이 떠 있는 동안은 넘어가기를 미뤘다가 「계속하기」 뒤에 한다 (12/14 S9)
  const nextTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const heldNext = useRef<(() => void) | null>(null)
  const askRef = useRef(false)
  askRef.current = askExit
  useEffect(
    () => () => {
      if (nextTimer.current) clearTimeout(nextTimer.current)
    },
    [],
  )
  // 결과는 한 번만 넘긴다 (12/20 D19: 마지막 답 직후 뒤로 → 「저장」 하면 미뤄 둔 넘김이 onDone 을 한 번 더 불러 결과가 두 번 적용되던 것)
  const doneRef = useRef(false)
  const finishOnce = (r: MeaningCheckResult[]) => {
    if (doneRef.current) return
    doneRef.current = true
    if (nextTimer.current) clearTimeout(nextTimer.current)
    nextTimer.current = null
    heldNext.current = null
    onDone(r)
  }
  useEffect(() => {
    if (askExit || !heldNext.current) return
    const go = heldNext.current
    heldNext.current = null
    go()
  }, [askExit])

  const q = qs?.[i]
  const progress = useMemo(() => (qs ? i / qs.length : 0), [i, qs])

  function choose(k: number) {
    if (!q || picked !== null || doneRef.current) return
    setPicked(k)
    const ok = k === q.answer
    if (ok) sfx.correct()
    else {
      sfx.wrong()
      // 오답노트 「헷갈린 뜻」 (12/10). 「사실 잘 모르겠어요」(k = -1)는 고른 뜻이 없으니 남기지 않는다
      // (12/20: 예전엔 options[-1] = undefined 를 뜻으로 남겨 오답노트가 「…reading 'split'」으로 멈췄다)
      if (k >= 0 && q.options[k]) void recordMeaningMix({ wordId: q.word.id, ko: q.options[k], lemma: q.lemmas?.[k], at: Date.now(), src: 'check' })
    }
    const next = [...results, { wordId: q.word.id, level: q.word.level, ok }]
    setResults(next)
    // 넘어가기 전에 나가기 창이 뜨거나 화면을 나가면 타이머를 지운다 (12/14 S9: 마지막 문제 직후 뒤로 → 창이 저절로 닫히고 저장됐다)
    const go = () => {
      setPicked(null)
      if (i + 1 >= qs!.length) finishOnce(next)
      else setI(i + 1)
    }
    nextTimer.current = setTimeout(() => {
      nextTimer.current = null
      if (askRef.current) heldNext.current = go
      else go()
    }, ok ? 550 : 1100)
  }

  return (
    <div className="flex min-h-full flex-col">
      {askExit && (
        <LeaveSheet
          summary={before ? `${before.summary} 뜻 확인은 ${qs?.length ?? words.length}개 중 ${results.length}개에 답했어요.` : `${results.length}개 답했어요 (맞힘 ${results.filter((r) => r.ok).length}개).`}
          note={before?.note}
          confirmNote={before?.confirmNote}
          onSave={() => {
            setAskExit(false)
            finishOnce(results)
          }}
          onDiscard={onExit}
          onStay={() => setAskExit(false)}
        />
      )}
      <TopBar title={title} onBack={leave} right={qs && <span className="pr-3 text-sm text-muted-foreground">{Math.min(i + 1, qs.length)} / {qs.length}</span>} />
      <div className="px-4">
        <Progress value={progress} />
      </div>
      {!q ? (
        <p className="p-8 text-center text-muted-foreground">준비 중…</p>
      ) : (
        <>
          <div className="flex flex-1 flex-col items-start justify-center gap-3 px-4">
            <p className="text-sm text-muted-foreground">{lines('안다고 한 단어예요. 뜻을 골라 보세요.')}</p>
            <p lang="en" className="font-word text-5xl font-bold" style={fitWord(q.word.lemma, 48, 48)}>{q.word.lemma}</p>
            <PosTag pos={q.word.pos} />
          </div>
          <div className="action-bar flex flex-col gap-2">
            {q.options.map((o, k) => {
              const state = picked === null ? '' : k === q.answer ? 'right' : k === picked ? 'wrong' : 'dim'
              return (
                <Button
                  key={o + k}
                  size="lg"
                  variant="outline"
                  className={
                    state === 'right'
                      ? 'w-full justify-start border-success bg-success-soft text-success'
                      : state === 'wrong'
                        ? 'w-full justify-start border-danger bg-danger-soft text-danger'
                        : state === 'dim'
                          ? 'w-full justify-start opacity-50'
                          : 'w-full justify-start'
                  }
                  onClick={() => choose(k)}
                >
                  {state === 'right' ? <Check /> : state === 'wrong' ? <X /> : <span className="w-5 text-center text-sm text-muted-foreground">{k + 1}</span>}
                  <span className="text-left break-keep">{o}</span>
                </Button>
              )
            })}
            <Button size="lg" variant="ghost" className="w-full" onClick={() => choose(-1)}>
              <HelpCircle /> 사실 잘 모르겠어요
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
