import { useEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import './fun.css'
import tagDefs from '../../data/lexicon/tags.json'
import { Button } from '@/components/ui/button'
import { getKV, setKV } from '@/db/db'
import type { Level, Word } from '@/data/types'
import { fitWord } from '@/lib/fitWord'
import { sfx } from '@/lib/sfx'
import { cn } from '@/lib/utils'

/*
 * 실험실 「하루 팩 열기」(12/8). 근거: 리서치-2026-12-08.md 카드게임 표(포켓몬 카드 게임 포켓) + 1차 3번 궁금증 틈.
 * - 새 단어 한 바퀴 = 팩 하나. 윗부분을 쓸어 찢으면 카드가 부채꼴로 나온다
 * - 12/19 바꿈 (사용자: 「뒷면 보고 예측하는 게 억지스럽다, 차라리 A1 인지 수준을 맞히는 게」):
 *   카드마다 진짜 단어를 보여 주고 수준(A1~C1)을 한 번 찍는다 → 바로 정답 수준. 뒷면만 보고 뜻을 짐작하던 단계는 없앰
 * - 반짝이는 운이 아니라 맞혀서 얻는다: 정확히 맞히면 반짝이, C1 을 맞히면 황금. 도감에서도 반짝인다. 재화는 없다
 * - 찍기 화면에는 뜻 단서(그림·예문·뜻)를 넣지 않는다: 바로 다음 「알 것 같아요」 판단이 흐려지지 않게
 */
export type Rarity = 'gold' | 'shine' | 'plain'

export const RARITY: Record<Rarity, { name: string; back: string; chip: string }> = {
  gold: { name: '황금 카드', back: 'bg-[linear-gradient(135deg,#f9d976,#f39f86_55%,#e8b04b)] text-[#3b2a07]', chip: 'bg-[#f9d976] text-[#3b2a07]' },
  shine: { name: '반짝이 카드', back: 'bg-[linear-gradient(135deg,#a8edea,#c3b8f5_50%,#fed6e3)] text-[#2a2440]', chip: 'bg-[#c3b8f5] text-[#2a2440]' },
  plain: { name: '보통 카드', back: 'bg-[linear-gradient(135deg,var(--secondary),var(--muted))] text-foreground', chip: 'bg-muted text-muted-foreground' },
}

const TOPIC: Record<string, string> = Object.fromEntries([...tagDefs.topics, ...tagDefs.traits].map((t) => [t.key, t.ko]))
export const topicOf = (w: Word) => (w.tags ?? []).map((t) => TOPIC[t]).filter(Boolean)[0] ?? '기타'

/** 팩을 열 때는 모두 보통 카드. 수준을 맞히면 그 카드만 반짝이·황금으로 올라간다 (earnRarity) */
export function startRarity(words: Word[]): Record<string, Rarity> {
  return Object.fromEntries(words.map((w) => [w.id, 'plain' as Rarity]))
}

export const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1']
/** 찍은 수준 → 카드 등급: 정확히 맞히면 반짝이, C1 을 맞히면 황금 */
export function earnRarity(guess: Level | null, actual: Level | null): Rarity {
  if (!guess || !actual || guess !== actual) return 'plain'
  return actual === 'C1' ? 'gold' : 'shine'
}

/** 반짝이로 나온 단어를 남겨 둔다 (도감에서 반짝이게) */
export async function saveRarity(r: Record<string, Rarity>) {
  const keep = Object.fromEntries(Object.entries(r).filter(([, v]) => v !== 'plain'))
  if (!Object.keys(keep).length) return
  await setKV('cardRarity', { ...(await getKV<Record<string, Rarity>>('cardRarity', {})), ...keep })
}

/** 팩 찢기: 윗부분을 옆으로 쓸거나 눌러서 연다 */
export function PackOpen({ words, rarity, onDone }: { words: Word[]; rarity: Record<string, Rarity>; onDone: () => void }) {
  const [torn, setTorn] = useState(false)
  const [cut, setCut] = useState(0)
  const start = useRef<{ x: number; w: number } | null>(null)
  const special = words.filter((w) => rarity[w.id] !== 'plain')
  const tear = () => {
    if (torn) return
    sfx.tear()
    setCut(1)
    setTorn(true)
  }
  return (
    <div className="flex flex-1 flex-col">
      <div className="pt-top flex flex-1 flex-col items-center justify-center gap-5 px-8 text-center">
        {!torn ? (
          <>
            <h2 className="text-2xl font-bold">오늘의 단어 팩</h2>
            <p className="-mt-3 text-body text-muted-foreground">새 단어 {words.length}장이 들어 있어요</p>
          </>
        ) : (
          <>
            <h2 className="text-2xl font-bold">{special.length ? `✨ 반짝이 ${special.length}장!` : `새 단어 ${words.length}장`}</h2>
            <p className="-mt-3 text-body leading-6 text-muted-foreground">
              한 장씩 열어요.
              <br />
              단어를 보고 수준(A1~C1)을 맞히면 반짝이 카드가 돼요.
            </p>
          </>
        )}
        <div className="relative h-72 w-52">
          {torn ? (
            // 찢은 뒤: 카드 뒷면이 부채꼴로
            <div className="absolute inset-0">
              {words.slice(0, 10).map((w, i, arr) => {
                const mid = (arr.length - 1) / 2
                // 바깥 칸이 부채꼴 자리·기울기, 안쪽 칸이 올라오는 움직임 (같은 칸에 두면 움직임이 자리를 덮어씀)
                return (
                  <div
                    key={w.id}
                    className="absolute top-8 left-1/2 h-44 w-28 origin-bottom"
                    style={{ transform: `translateX(calc(-50% + ${(i - mid) * 14}px)) translateY(${Math.abs(i - mid) * 4}px) rotate(${(i - mid) * 6}deg)`, zIndex: i }}
                  >
                    <div
                      className={cn('lab-fan-in relative size-full rounded-xl border-2 border-background shadow-lg', RARITY[rarity[w.id]].back, rarity[w.id] !== 'plain' && 'lab-shine')}
                      style={{ animationDelay: `${i * 45}ms` }}
                    />
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="absolute inset-0 flex flex-col overflow-hidden rounded-2xl bg-[linear-gradient(160deg,var(--primary),#7c5cff)] text-primary-foreground shadow-[0_12px_40px_rgba(0,0,0,0.35)]">
              {/* 찢는 띠 */}
              <div
                role="button"
                aria-label="팩 윗부분을 찢어서 열기"
                data-coach="pack-strip"
                className={cn('relative flex h-14 touch-none items-center justify-center border-b-2 border-dashed border-white/50 text-cap font-semibold', cut === 1 && 'lab-tear-off')}
                onPointerDown={(e) => {
                  ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
                  start.current = { x: e.clientX, w: e.currentTarget.getBoundingClientRect().width }
                }}
                onPointerMove={(e) => {
                  if (!start.current) return
                  const p = Math.max(0, Math.min(1, Math.abs(e.clientX - start.current.x) / start.current.w))
                  setCut(p)
                  if (p > 0.6) tear()
                }}
                onPointerUp={(e) => {
                  const moved = start.current ? Math.abs(e.clientX - start.current.x) : 0
                  start.current = null
                  if (moved < 6) tear()
                  else if (!torn) setCut(0)
                }}
              >
                ✂ 여기를 옆으로 쓸어서 찢어요
                <span className="absolute bottom-[-2px] left-0 h-[3px] bg-white" style={{ width: `${cut * 100}%` }} />
              </div>
              <div className="flex flex-1 flex-col items-center justify-center gap-2">
                <Sparkles className="size-10" aria-hidden />
                <span className="text-lg font-bold">발목 잡히지마!</span>
                <span className="text-meta opacity-80">단어 카드 {words.length}장</span>
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="action-bar">
        {torn ? (
          <Button size="lg" className="w-full" onClick={onDone} autoFocus>
            한 장씩 열기
          </Button>
        ) : (
          <Button size="lg" variant="outline" className="w-full" onClick={tear}>
            눌러서 찢기
          </Button>
        )}
      </div>
    </div>
  )
}

/**
 * 수준 맞히기 (12/19): 진짜 단어를 보여 주고 A1~C1 을 한 번 찍는다. 바로 정답 수준을 보여 주고 잠깐 뒤 새 단어 카드로 뒤집힌다.
 * 정확히 맞히면 반짝이(C1 이면 황금), 한 칸 차이면 「아깝다」. 모르면 넘기기. 수준이 없는 단어는 이 화면 없이 바로 넘어간다 (Study)
 */
export function PackLevelGuess({ word, index, count, onDone }: { word: Word; index: number; count: number; onDone: (r: Rarity) => void }) {
  const [guess, setGuess] = useState<Level | null>(null)
  const [flipping, setFlipping] = useState(false)
  const actual = word.level
  const result = guess ? earnRarity(guess, actual) : null
  // 자동 넘김과 「다음」이 겹쳐도 한 번만 (12/20 D20: 옛 렌더의 finish 가 flipping 을 false 로 봐 onDone 이 두 번 → 희귀 카드 주접이 두 번)
  const doneRef = useRef(false)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const finish = (r: Rarity) => {
    if (doneRef.current) return
    doneRef.current = true
    setFlipping(true)
    timers.current.push(setTimeout(() => onDone(r), 260))
  }
  const pick = (lv: Level) => {
    if (guess) return
    setGuess(lv)
    const r = earnRarity(lv, actual)
    sfx.flip(r !== 'plain')
    timers.current.push(setTimeout(() => finish(r), r === 'plain' ? 1100 : 1500))
  }
  const gap = guess && actual ? Math.abs(LEVELS.indexOf(guess) - LEVELS.indexOf(actual)) : 0
  const R = result ? RARITY[result] : null
  return (
    <div className="flex flex-1 flex-col">
      <div className="relative flex flex-1 px-4 pt-2 [perspective:900px]">
        <div
          className={cn(
            // 학습 화면 글은 왼쪽 정렬 (새 단어 카드와 같은 자리에 같은 순서로)
            'card-in relative flex flex-1 flex-col items-start gap-5 rounded-2xl border p-5 text-left shadow-[0_8px_32px_rgba(0,0,0,0.35)]',
            result && result !== 'plain' ? cn(R!.back, 'lab-shine') : 'bg-card',
            flipping && 'lab-flip-out',
          )}
        >
          <span className="text-sm font-semibold opacity-75">
            팩 카드 {index}/{count}
          </span>
          <span lang="en" className="font-word font-bold" style={fitWord(word.lemma, 48, 88)}>
            {word.lemma}
          </span>
          <span className="flex flex-col items-start gap-3" data-coach="pack-card">
            <span className="text-body font-semibold">이 단어 수준은?</span>
            <span className="grid w-full grid-cols-5 gap-2">
              {LEVELS.map((lv) => {
                const mine = guess === lv
                const right = guess && actual === lv
                return (
                  <button
                    key={lv}
                    onClick={() => pick(lv)}
                    disabled={!!guess}
                    aria-pressed={mine}
                    className={cn(
                      'h-12 min-w-14 rounded-xl border-2 text-md font-bold transition-colors',
                      right ? 'border-success bg-success text-background' : mine ? 'border-danger bg-danger/15 text-danger' : 'border-border',
                      guess && !right && !mine && 'opacity-40',
                    )}
                  >
                    {lv}
                  </button>
                )
              })}
            </span>
          </span>
          {guess && (
            <span className="text-md font-bold" role="status">
              {result === 'gold' ? '👑 C1을 맞혔어요! 황금 카드' : result === 'shine' ? `✨ 맞혔어요! 반짝이 카드` : gap === 1 ? `아깝다! 정답은 ${actual} 수준이에요` : `정답은 ${actual} 수준이에요`}
            </span>
          )}
        </div>
      </div>
      <div className="action-bar">
        <Button size="lg" variant="outline" className="w-full" onClick={() => finish(result ?? 'plain')}>
          {guess ? '다음' : '모르겠어요, 넘기기'}
        </Button>
      </div>
    </div>
  )
}

/** 뒤집은 뒤 새 단어 카드 위 한 줄 (반짝이일 때만) */
export function RarityLine({ rarity }: { rarity: Rarity }) {
  if (rarity === 'plain') return null
  return (
    <div className="px-5 pt-1">
      <span className={cn('lab-shine relative inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-cap font-bold', RARITY[rarity].chip)}>✨ {RARITY[rarity].name}</span>
    </div>
  )
}
