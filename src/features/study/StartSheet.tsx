import { useEffect, useState } from 'react'
import { Sheet, SheetClose } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { lines } from '@/components/Lines'
import { Emoji } from '@/components/Emoji'
import { cn } from '@/lib/utils'
import type { QuizMode } from '@/data/types'
import { QUIZ_MODES } from '@/srs/quizMode'
import type { Pace } from '@/srs/pace'

/*
 * 학습 시작 전: 이번에 새 단어를 몇 개 할지 고른다 (버튼 · 슬라이더 · 직접 입력)
 * 문제 모양(자동 · 카드만 · 빈칸으로)도 여기서 고른다 (12/9). 고른 것은 다음 공부 기본값으로 남는다.
 * 복습은 오늘 몫을 먼저 한다. 밀린 복습이 많으면 새 단어를 줄이라고 알려 준다.
 */
const PRESETS = [0, 10, 20, 30, 40, 50]
const MAX = 60

export function StartSheet({
  due: due0,
  countFor,
  suggested,
  capFor,
  roundSize,
  onStart,
  onClose,
  fit,
  quiz: quiz0,
  pace,
  held: held0 = 0,
}: {
  due: number
  /** 이 문제 모양이면 복습이 몇 장인지. 「카드만」으로 바꾸면 빈칸, 듣기가 빠지는데 장수와 시간은 그대로였다 (12/22) */
  countFor?: (q: QuizMode) => Promise<{ due: number; held: number }>
  /** 「카드만」·소리 끔으로 미뤄 둔 빈칸·듣기 장수 (12/10 P4). 복습이 이것뿐이어도 시작할 수 있게 */
  held?: number
  /** 공부 속도·하루 공부 시간 (srs/pace.ts). 없으면 예전 어림(복습 9초·새 단어 30초) */
  pace?: Pick<Pace, 'reviewSec' | 'newWordSec' | 'availMin'>
  suggested: number
  /** 새 단어 n개와 같이 할 때 복습 최대 장수 (복습 단어 비율 설정, null = 제한 없음) */
  capFor?: (n: number) => number | null
  roundSize: number
  onStart: (newCount: number, quiz: QuizMode) => void
  onClose: () => void
  /** 내 패턴으로 맞춘 기본 개수와 이유 (이 시간대에 보통 푸는 만큼) */
  fit?: { n: number; why: string }
  /** 지난번에 고른 문제 모양 */
  quiz: QuizMode
}) {
  const [quiz, setQuiz] = useState<QuizMode>(quiz0)
  const [{ due, held }, setCounts] = useState({ due: due0, held: held0 })
  useEffect(() => {
    if (quiz === quiz0) return setCounts({ due: due0, held: held0 })
    let live = true
    void countFor?.(quiz).then((c) => live && setCounts(c))
    return () => {
      live = false
    }
  }, [quiz]) // eslint-disable-line react-hooks/exhaustive-deps
  const [n, setN] = useState(Math.min(MAX, fit ? Math.min(fit.n, suggested) : suggested))
  // 복습 단어 비율 설정에 따라 이번 판 복습 장수
  const cap = capFor?.(n) ?? null
  const reviews = cap === null ? due : Math.min(due, cap)
  const rounds = n ? Math.ceil(n / roundSize) : 0
  const minutes = Math.max(1, Math.round(pace ? (reviews * pace.reviewSec + n * pace.newWordSec) / 60 : reviews * 0.15 + n * 0.5))
  // 오늘 복습만으로 하루 공부 시간의 4분의 3을 넘으면 새 단어를 줄이라고 알린다 (12/9 C1, 시간으로 잼)
  const dueMin = pace ? Math.round((due * pace.reviewSec) / 60) : 0
  const heavy = pace ? dueMin > pace.availMin * 0.75 : reviews > Math.max(40, n * 10)

  return (
    <Sheet label="이번 학습 분량" onClose={onClose} className="sheet-in flex max-h-[92dvh] w-full max-w-[440px] flex-col gap-4 rounded-t-[38px] border-t bg-card px-4 pt-6 pb-sheet">
        <div className="flex items-center gap-3">
          <Emoji name="bullseye" className="size-10" />
          <div className="flex min-w-0 flex-1 flex-col">
            <h2 className="text-lg font-bold">이번에 몇 개 할까요?</h2>
            {reviews > 0 && (
              <p className="text-meta text-muted-foreground">
                복습 <b className="text-foreground tabular-nums">{reviews}</b>장 먼저{reviews < due ? `, 남은 ${due - reviews}장은 다음 판에` : ''}
              </p>
            )}
            <p className="text-meta text-muted-foreground">오늘 목표는 새 단어 {suggested}개</p>
            {fit && fit.n < suggested && <p className="text-cap text-primary">✨ {fit.why}</p>}
          </div>
          <SheetClose onClose={onClose} className="-mr-2 self-start" />
        </div>

        {/* 글자를 키우면 창이 화면보다 길어진다: 가운데만 스크롤, 제목 줄과 「시작」은 늘 보이게 (12/23) */}
        <div className="-mx-4 flex flex-col gap-4 overflow-y-auto overscroll-contain px-4 *:shrink-0">
        <div className="flex items-end gap-3">
          <div className="flex flex-1 flex-col gap-1">
            <span className="text-meta text-muted-foreground">새 단어</span>
            <span className="text-5xl leading-none font-bold tabular-nums">{n}</span>
          </div>
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX}
            value={n}
            onChange={(e) => setN(Math.max(0, Math.min(MAX, Math.round(Number(e.target.value) || 0))))}
            className="w-24 text-center text-lg"
            aria-label="새 단어 수 직접 입력"
          />
        </div>

        <input
          type="range"
          min={0}
          max={MAX}
          step={1}
          value={n}
          onChange={(e) => setN(Number(e.target.value))}
          className="h-8 w-full accent-[var(--primary)]"
          aria-label="새 단어 수"
        />

        {/* 보통 글자는 여섯 칸 한 줄, 글자를 키우면 줄을 나눈다 (12/23: 「복습만」이 세로 세 줄로 쪼개졌다) */}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(3rem,1fr))] gap-2">
          {PRESETS.map((p) => (
            <button
              key={p}
              onClick={() => setN(p)}
              aria-pressed={n === p}
              className={cn('min-h-11 rounded-full border text-sm font-semibold tabular-nums', n === p ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
            >
              {p === 0 ? '복습만' : p}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-meta text-muted-foreground">문제 모양</span>
          <div className="grid grid-cols-3 gap-2">
            {QUIZ_MODES.map((m) => (
              <button
                key={m.key}
                onClick={() => setQuiz(m.key)}
                aria-pressed={quiz === m.key}
                className={cn('min-h-10 rounded-full border px-2 py-1 text-sm leading-tight font-semibold text-balance', quiz === m.key ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="text-cap leading-4 text-muted-foreground">{QUIZ_MODES.find((m) => m.key === quiz)?.desc}</p>
        </div>

        <p className={cn('text-meta leading-5', heavy ? 'text-warning' : 'text-muted-foreground')}>
          {heavy
            ? lines(
                pace
                  ? `밀린 복습만 약 ${dueMin}분이에요. 하루에 보통 ${pace.availMin}분쯤 공부하니까 오늘은 새 단어를 조금만 하는 게 좋아요.`
                  : `밀린 복습이 ${due}장 쌓였어요. 오늘은 새 단어를 조금만 하는 게 좋아요.`,
              )
            : n
              ? `${roundSize}개씩 ${rounds}바퀴, 약 ${minutes}분`
              : `복습만 해요, 약 ${minutes}분`}
        </p>
        </div>

        <Button size="lg" className="rounded-full" onClick={() => onStart(n, quiz)} disabled={n === 0 && due === 0 && held === 0}>
          시작
        </Button>
    </Sheet>
  )
}
