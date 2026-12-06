import { useEffect, useRef, useState } from 'react'
import { Check, Flame, Undo2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { TopBar } from '@/components/TopBar'
import { db } from '@/db/db'
import type { CardRow, Settings, Word } from '@/data/types'
import { applyReview, buildQueue, getSettings, introduceWord, restoreSnapshot, takeSnapshot, type QueueItem, type UndoSnapshot } from '@/srs/session'
import { markTodayDone, recordAnswer, recordNewWord, unrecordAnswer, unrecordNewWord } from '@/srs/streak'
import { autoBackup } from '@/backup/backup'
import { IntroCard, ListeningCard, MeaningCard, SpellingCard, type CardResult } from './Cards'
import { WordDetail } from './WordDetail'

const SKILL_LABEL = { meaning: '뜻', spelling: '철자', listening: '듣기' } as const
const RETEST_AFTER = 3 // 새 단어는 카드 3장 뒤에 바로 떠올리기 시험

interface Feedback {
  item: Extract<QueueItem, { kind: 'review' }>
  result: CardResult
  leech: boolean
  unlocked: boolean
}

/** 방금 한 답 하나를 되돌리기 위한 기록 */
interface UndoEntry {
  snap: UndoSnapshot
  item: QueueItem
  correct?: boolean
  newWord?: boolean
  requeuedCardId?: string
}

interface Summary {
  cards: number
  correct: number
  newWords: number
  streak: number
  best: number
  firstToday: boolean
}

export function Study({ onExit }: { onExit: () => void }) {
  const [queue, setQueue] = useState<QueueItem[] | null>(null)
  const [current, setCurrent] = useState<QueueItem | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [rate, setRate] = useState(0.9)
  const [mode, setMode] = useState<Settings['inputStyle']>('swipe')
  const [done, setDone] = useState<Summary | null>(null)
  const [undo, setUndo] = useState<UndoEntry | null>(null)
  const busy = useRef(false)
  const stats = useRef({ cards: 0, correct: 0, newWords: 0, intros: 0, total: 0 })

  useEffect(() => {
    let stale = false // 늦게 도착한 목록이 진행 중인 목록을 덮어쓰지 않게
    ;(async () => {
      const s = await getSettings()
      const q = await buildQueue()
      if (stale) return
      setRate(s.speechRate)
      setMode(s.inputStyle)
      stats.current.total = q.length
      setQueue(q)
    })()
    return () => {
      stale = true
    }
  }, [])

  // 다음 카드 고르기: 지금 나올 수 있는 카드 먼저, 없으면 가장 빠른 카드
  useEffect(() => {
    if (!queue || current || feedback || done) return
    if (queue.length === 0) {
      void finish()
      return
    }
    const now = Date.now()
    let idx = queue.findIndex((q) => q.kind === 'intro' || q.notBefore <= now)
    if (idx < 0) idx = 0
    setCurrent(queue[idx])
    setQueue(queue.filter((_, i) => i !== idx))
  }, [queue, current, feedback, done]) // eslint-disable-line react-hooks/exhaustive-deps

  async function finish() {
    const s = await markTodayDone()
    void autoBackup('session')
    setDone({ ...stats.current, streak: s.streak, best: s.best, firstToday: s.first })
  }

  async function onIntro(word: Word, known: boolean) {
    if (busy.current) return
    busy.current = true
    const snap = await takeSnapshot(word.id)
    stats.current.intros++
    if (known) {
      await introduceWord(word, { asKnown: true, checkInDays: 3 })
    } else {
      const meaning = await introduceWord(word)
      await recordNewWord()
      stats.current.newWords++
      stats.current.total++
      const fresh = (await db.words.get(word.id)) ?? word
      setQueue((q) => {
        const next = [...(q ?? [])]
        next.splice(Math.min(RETEST_AFTER, next.length), 0, { kind: 'review', card: meaning, word: fresh, notBefore: 0 })
        return next
      })
    }
    setUndo({ snap, item: { kind: 'intro', word }, newWord: !known })
    setCurrent(null)
    busy.current = false
  }

  async function onAnswer(item: Extract<QueueItem, { kind: 'review' }>, r: CardResult) {
    if (busy.current) return
    busy.current = true
    const snap = await takeSnapshot(item.card.wordId)
    const out = await applyReview(item.card, r.grade, r.correct, r.ms, new Date(), r.confidence)
    await recordAnswer(r.correct)
    stats.current.cards++
    if (r.correct) stats.current.correct++
    if (out.againAt) {
      stats.current.total++
      setQueue((q) => [...(q ?? []), { ...item, card: out.card, notBefore: out.againAt! }])
    }
    // 뜻 카드는 이미 답을 보고 채점했으니, 알릴 게 없으면 바로 다음으로
    if (item.card.skill !== 'meaning' || out.leech || out.unlockedNow) {
      setFeedback({ item, result: r, leech: out.leech, unlocked: out.unlockedNow })
    }
    setUndo({ snap, item, correct: r.correct, requeuedCardId: out.againAt ? item.card.id : undefined })
    setCurrent(null)
    busy.current = false
  }

  /** 방금 한 답을 취소하고 그 카드를 다시 보여 준다 */
  async function undoLast() {
    if (!undo || busy.current) return
    busy.current = true
    const u = undo
    await restoreSnapshot(u.snap)
    const st = stats.current
    if (u.item.kind === 'review') {
      await unrecordAnswer(!!u.correct)
      st.cards--
      if (u.correct) st.correct--
    } else {
      st.intros--
      if (u.newWord) {
        await unrecordNewWord()
        st.newWords--
        st.total--
      }
    }
    setQueue((q) => {
      let next = [...(q ?? [])]
      // 이 답 때문에 끼워 넣은 카드(새 단어 재시험·1분 뒤 재시험)를 뺀다
      if (u.item.kind === 'intro') next = next.filter((x) => !(x.kind === 'review' && x.card.wordId === u.snap.wordId))
      if (u.requeuedCardId) {
        const i = next.map((x) => (x.kind === 'review' ? x.card.id : '')).lastIndexOf(u.requeuedCardId)
        if (i >= 0) {
          next.splice(i, 1)
          st.total--
        }
      }
      // 지금 보던 카드는 다시 앞으로
      if (current) next.unshift(current)
      return next
    })
    setFeedback(null)
    setCurrent(u.item)
    setUndo(null)
    busy.current = false
  }

  const progress = stats.current.total ? (stats.current.cards + stats.current.intros) / stats.current.total : 0

  if (done) return <Done s={done} onExit={onExit} />

  return (
    <div className="flex min-h-full flex-col">
      <TopBar
        onBack={onExit}
        title={current?.kind === 'review' ? `${SKILL_LABEL[current.card.skill]} 카드` : current?.kind === 'intro' ? '새 단어' : ''}
        right={
          <div className="flex items-center gap-1 pr-2">
            {undo && (
              <Button variant="ghost" size="sm" onClick={undoLast} aria-label="방금 한 답 되돌리기">
                <Undo2 className="size-4" /> 되돌리기
              </Button>
            )}
            <span className="text-sm tabular-nums text-muted-foreground">{queue ? queue.length + (current ? 1 : 0) : ''} 남음</span>
          </div>
        }
      />
      <div className="px-4">
        <Progress value={progress} />
      </div>
      {!queue && <p className="p-8 text-center text-muted-foreground">불러오는 중…</p>}
      {feedback && <FeedbackView f={feedback} onNext={() => setFeedback(null)} />}
      {!feedback && current?.kind === 'intro' && (
        <IntroCard key={current.word.id} word={current.word} rate={rate} mode={mode} onLearn={() => onIntro(current.word, false)} onKnown={() => onIntro(current.word, true)} />
      )}
      {!feedback && current?.kind === 'review' && <ReviewCard item={current} rate={rate} mode={mode} onDone={(r) => onAnswer(current, r)} />}
    </div>
  )
}

function ReviewCard({ item, rate, mode, onDone }: { item: Extract<QueueItem, { kind: 'review' }>; rate: number; mode: Settings['inputStyle']; onDone: (r: CardResult) => void }) {
  const key = `${item.card.id}-${item.card.fsrs.reps}`
  switch (item.card.skill) {
    case 'meaning':
      return <MeaningCard key={key} word={item.word} rate={rate} mode={mode} onDone={onDone} />
    case 'spelling':
      return <SpellingCard key={key} word={item.word} onDone={onDone} />
    case 'listening':
      return <ListeningCard key={key} word={item.word} rate={rate} onDone={onDone} />
  }
}

function FeedbackView({ f, onNext }: { f: Feedback; onNext: () => void }) {
  const { item, result } = f
  const [mnemonic, setMnemonic] = useState(item.word.mnemonic ?? '')
  const isSelf = item.card.skill === 'meaning'

  // 맞힌 입력형 카드는 잠깐 보여 주고 넘어간다
  useEffect(() => {
    if (!isSelf && result.correct && !f.leech && !f.unlocked) {
      const t = setTimeout(onNext, 900)
      return () => clearTimeout(t)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Enter' && onNext()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onNext])

  async function saveMnemonic() {
    await db.words.update(item.word.id, { mnemonic: mnemonic.trim() || undefined })
    onNext()
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-5 px-4 pt-4">
        {!isSelf && (
          <div
            className={
              result.correct
                ? 'flex items-center gap-2 rounded-md bg-success-soft px-3 py-2 font-semibold text-success'
                : 'flex items-center gap-2 rounded-md bg-danger-soft px-3 py-2 font-semibold text-danger'
            }
          >
            {result.correct ? <Check className="size-5" /> : <X className="size-5" />}
            {result.correct ? '맞았어요' : '틀렸어요'}
          </div>
        )}
        <h2 className="font-word text-4xl font-bold">{result.answer ?? item.word.lemma}</h2>
        <WordDetail word={item.word} />
        {f.unlocked && (
          <p className="rounded-md bg-secondary px-3 py-2 text-sm text-secondary-foreground">
            뜻이 익었으니 이 단어의 철자·듣기 카드를 열었습니다.
          </p>
        )}
        {f.leech && (
          <div className="flex flex-col gap-2 rounded-md border border-warning/40 p-3">
            <p className="text-sm font-semibold text-warning">자꾸 잊는 단어예요. 나만의 연상 문장을 적어 두면 다음에 같이 보여 줍니다.</p>
            <Input value={mnemonic} onChange={(e) => setMnemonic(e.target.value)} placeholder="예: abandon - 어! 밴(van)을 버리고 도망" />
          </div>
        )}
      </div>
      <div className="action-bar">
        <Button size="lg" className="w-full" onClick={f.leech ? saveMnemonic : onNext}>
          다음
        </Button>
      </div>
    </div>
  )
}

function Done({ s, onExit }: { s: Summary; onExit: () => void }) {
  const acc = s.cards ? Math.round((s.correct / s.cards) * 100) : 0
  return (
    <div className="flex min-h-full flex-col">
      <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
        <div className="flex size-28 animate-[pop_600ms_ease-out] items-center justify-center rounded-full bg-warning/15">
          <Flame className="size-14 text-warning" />
        </div>
        <div>
          <p className="text-5xl font-bold tabular-nums">{s.streak}일</p>
          <p className="mt-1 text-muted-foreground">{s.firstToday ? '연속 학습 기록을 이어 갔어요' : '오늘 목표는 이미 채웠어요'}</p>
          {s.streak > 0 && s.streak === s.best && <p className="mt-1 text-sm font-semibold text-warning">최고 기록</p>}
        </div>
        <div className="grid w-full grid-cols-3 gap-3">
          <Stat label="푼 카드" value={s.cards} />
          <Stat label="정답률" value={`${acc}%`} />
          <Stat label="새 단어" value={s.newWords} />
        </div>
      </div>
      <div className="action-bar">
        <Button size="lg" className="w-full" onClick={onExit}>
          홈으로
        </Button>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-lg border bg-card py-3">
      <p className="text-xl font-bold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  )
}

export type { CardRow }
