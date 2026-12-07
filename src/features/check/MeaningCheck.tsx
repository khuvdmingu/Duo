import { useEffect, useMemo, useState } from 'react'
import { Check, HelpCircle, X } from 'lucide-react'
import { lines } from '@/components/Lines'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { TopBar } from '@/components/TopBar'
import { db } from '@/db/db'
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

export function MeaningCheck({ words, title, onDone, onExit, canSavePartial = false }: { words: Word[]; title: string; onDone: (r: MeaningCheckResult[]) => void; onExit: () => void; canSavePartial?: boolean }) {
  const [qs, setQs] = useState<Q[] | null>(null)
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [results, setResults] = useState<MeaningCheckResult[]>([])

  // 오답 보기: 같은 품사의 다른 단어 뜻 (가능하면 같은 수준)
  useEffect(() => {
    void db.words.toArray().then((all) => {
      const pool = all.filter((w) => w.ko && w.source !== 'user')
      setQs(
        words.map((w) => {
          const same = pool.filter((p) => p.id !== w.id && p.pos === w.pos && p.ko !== w.ko)
          const near = same.filter((p) => p.level === w.level)
          const wrong = [...new Set(shuffle(near.length >= 3 ? near : same).map((p) => p.ko))].slice(0, 3)
          const options = shuffle([w.ko, ...wrong])
          return { word: w, options, answer: options.indexOf(w.ko) }
        }),
      )
    })
  }, [words])

  // 중간에 나가기: 답한 게 있으면 저장할지 묻는다 (휴대폰 뒤로 가기도 같이)
  const [askExit, setAskExit] = useState(false)
  const leave = () => (canSavePartial && results.length > 0 ? setAskExit(true) : onExit())
  useBackGuard(leave)

  const q = qs?.[i]
  const progress = useMemo(() => (qs ? i / qs.length : 0), [i, qs])

  function choose(k: number) {
    if (!q || picked !== null) return
    setPicked(k)
    const ok = k === q.answer
    if (ok) sfx.correct()
    else sfx.wrong()
    const next = [...results, { wordId: q.word.id, level: q.word.level, ok }]
    setResults(next)
    setTimeout(() => {
      setPicked(null)
      if (i + 1 >= qs!.length) onDone(next)
      else setI(i + 1)
    }, ok ? 550 : 1100)
  }

  return (
    <div className="flex min-h-full flex-col">
      {askExit && (
        <LeaveSheet
          summary={`${results.length}개 답했어요 (맞힘 ${results.filter((r) => r.ok).length}개).`}
          onSave={() => {
            setAskExit(false)
            onDone(results)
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
            <p className="font-word text-5xl font-bold" style={fitWord(q.word.lemma, 48, 48)}>{q.word.lemma}</p>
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
                  <span className="truncate">{o}</span>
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
