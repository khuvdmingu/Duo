import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { lines } from '@/components/Lines'
import type { Word } from '@/data/types'
import { PosTag, SpeakButton } from '@/features/study/WordDetail'
import { announce } from '@/lib/announce'
import { sfx } from '@/lib/sfx'
import { cn, plainDots } from '@/lib/utils'
import { voiceText } from '@/speech/voiceFix'
import { KNOW_LABEL } from '@/srs/progress'
import type { TodayItem } from './todayData'
import { guessPos, meet, saveMet, undoMet, type Met, type MetUndo } from './meetWord'

/** 줄 오른쪽에 짧게 적는 지금 상태 */
const STATE: Record<Exclude<Met['know'], 'out' | 'new'>, string> = {
  'original-pending': '아는 단어',
  original: '아는 단어',
  learned: KNOW_LABEL.learned,
  learning: KNOW_LABEL.learning,
  relearning: KNOW_LABEL.learning,
  suspended: '뺀 단어',
}
const DONE = { intro: '담았어요. 다음 학습에서 나와요.', pull: '오늘 복습에 넣었어요.' } as const

/**
 * 영어 문장의 단어 (12/23): 처음 보는 단어는 「외울게요」 한 번에 담고, 줄을 누르면 그 자리에 발음과 단어장 뜻이 펼쳐진다.
 * 이미 배우거나 안다고 해 둔 단어는 펼친 자리에서 모르는 단어로 되돌린다. 창을 닫기 전까지 되돌리기
 */
export function TodayWords({ item, onChange }: { item: TodayItem; onChange: () => void }) {
  const [met, setMet] = useState<Met[] | null>(null)
  const [undo, setUndo] = useState<Record<number, MetUndo>>({})
  const [open, setOpen] = useState<number | null>(null)
  const [fail, setFail] = useState<number | null>(null)
  const busy = useRef(false)
  const last = useRef({ i: -1, at: 0 })

  useEffect(() => {
    let alive = true
    setMet(null)
    setUndo({})
    setOpen(null)
    setFail(null)
    void Promise.all(item.w.map((x) => meet(x))).then((m) => alive && setMet(m), () => {})
    return () => {
      alive = false
    }
  }, [item])

  // 「외울게요」 자리에 바로 「되돌리기」가 떠서, 두 번 빠르게 누르면 담자마자 취소됐다. 같은 줄은 뜬 직후 0.3초를 무시 (12/14 S1 규칙)
  async function run(i: number, job: () => Promise<MetUndo | null>) {
    if (busy.current || (last.current.i === i && performance.now() - last.current.at < 300)) return
    busy.current = true
    setFail(null)
    try {
      const u = await job()
      const now = await meet(item.w[i])
      setUndo(({ [i]: _, ...rest }) => (u ? { ...rest, [i]: u } : rest))
      setMet((m) => m && m.map((v, j) => (j === i ? now : v)))
      if (u) sfx.correct()
      announce(u ? DONE[u.how] : '되돌렸어요.')
      onChange()
    } catch {
      setFail(i)
    } finally {
      busy.current = false
      last.current = { i, at: performance.now() }
    }
  }
  const save = (i: number) => run(i, () => saveMet(item.w[i], item))
  const back = (i: number) => run(i, () => undoMet(undo[i]).then(() => null))

  const fresh = (m: Met) => m.know === 'new' || m.know === 'out'
  return (
    <div className="flex flex-col border-t pt-3">
      <p className="text-cap font-semibold text-muted-foreground">이 문장의 단어</p>
      <ul className="flex flex-col">
        {item.w.map((x, i) => {
          const m = met?.[i]
          const u = undo[i]
          const isOpen = open === i
          return (
            <li key={x.w} className="flex flex-col">
              {/* 큰 글자에서는 긴 단어가 쪼개지지 않게 단추가 아랫줄로 내려간다 */}
              <div className="flex flex-wrap items-center gap-x-2">
                <button onClick={() => setOpen(isOpen ? null : i)} aria-expanded={isOpen} className="flex min-h-14 min-w-0 flex-1 basis-40 items-center gap-2 py-1.5 text-left">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b lang="en" className="font-word text-body leading-5 break-words">
                      {x.w}
                    </b>
                    <span className="text-note leading-5 text-muted-foreground break-keep">{x.ko}</span>
                  </span>
                  {m && !u && m.know !== 'new' && m.know !== 'out' && <span className="shrink-0 text-cap font-semibold text-muted-foreground">{STATE[m.know]}</span>}
                  <ChevronDown className={cn('size-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none', isOpen && 'rotate-180')} />
                </button>
                {u ? (
                  <Button size="sm" variant="ghost" className="ml-auto shrink-0 text-muted-foreground" onClick={() => void back(i)}>
                    되돌리기
                  </Button>
                ) : (
                  m &&
                  fresh(m) && (
                    <Button size="sm" variant="outline" className="ml-auto shrink-0" onClick={() => void save(i)}>
                      외울게요
                    </Button>
                  )
                )}
              </div>
              {u && (
                <div className="flex flex-col gap-0.5 pb-2 text-meta leading-5">
                  <p className="flex items-center gap-1 font-semibold text-success">
                    <Check className="size-4 shrink-0" /> {DONE[u.how]}
                  </p>
                  {/* 문장 속 뜻과 단어장 뜻이 다른 단어가 있다 (release 개봉하다, 풀어 주다). 학습에 나올 뜻을 미리 보여 준다 */}
                  {!isOpen && m?.word && m.word.source !== 'user' && <p className="text-muted-foreground break-keep">단어장 뜻: {sensesOf(m.word)}</p>}
                </div>
              )}
              {fail === i && <p className="pb-2 text-meta text-danger">담지 못했어요. 다시 눌러 주세요.</p>}
              {isOpen && m && <Detail x={x} m={m} saved={!!u} onSave={() => void save(i)} />}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const sensesOf = (w: Word) => [w.ko, ...(w.moreSenses ?? []).map((s) => s.ko)].filter(Boolean).map(plainDots).join(', ')

function Detail({ x, m, saved, onSave }: { x: TodayItem['w'][number]; m: Met; saved: boolean; onSave: () => void }) {
  const { word: w, know } = m
  const again = saved || know === 'new' || know === 'out' ? null : know === 'suspended' ? '다시 외울게요' : know === 'original' || know === 'original-pending' ? '모르는 단어로 바꾸기' : '몰랐어요, 오늘 다시 볼게요'
  return (
    <div className="mb-2 flex flex-col gap-2 rounded-md bg-card p-3">
      <div className="flex items-center gap-2">
        <PosTag pos={w?.pos ?? guessPos(x)} />
        {w?.level && <span className="rounded-full border px-2 py-0.5 text-cap font-semibold text-muted-foreground">{w.level}</span>}
        <span className="-my-2 -mr-2 ml-auto">
          <SpeakButton text={w ? voiceText(w, x.w) : x.w} />
        </span>
      </div>
      {w && w.source !== 'user' && <p className="text-note leading-5 break-keep">단어장 뜻: {sensesOf(w)}</p>}
      {know === 'out' && <p className="text-meta leading-5 text-muted-foreground break-keep">{lines('단어장에 없는 단어예요. 외우면 단어장에 새로 들어가고, 위 문장이 예문이 돼요.')}</p>}
      {again &&
        (m.dueNow ? (
          <p className="text-meta leading-5 text-muted-foreground">오늘 복습에 이미 들어 있어요.</p>
        ) : (
          <Button size="sm" variant="outline" onClick={onSave}>
            {again}
          </Button>
        ))}
    </div>
  )
}
