import './fine/fine.css'
import { fineMotion } from './lab'
import { useEffect, useRef, useState } from 'react'
import './fun.css'
import tagDefs from '../../data/lexicon/tags.json'
import { seasonOf } from '@/components/looks'
import { Button } from '@/components/ui/button'
import { getKV, setKV } from '@/db/db'
import type { Level, Word } from '@/data/types'
import { fitWord } from '@/lib/fitWord'
import { sfx } from '@/lib/sfx'
import { cn } from '@/lib/utils'
import { PACK_SCENE, stickerOf, type PackSeason } from './packArt'
import { PackScene, PackSticker } from './PackScene'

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

/** 봉투 제목이 놓이는 왼쪽 위 자리 (점 풍경을 재운다) */
const TITLE = [112, 78] as const
/** 찢는 자리의 톱니: 띠의 아랫변과 몸통의 윗변이 맞물린다 (이빨 수 · 깊이 px) */
const TEETH = 15
const zig = (edge: 'top' | 'bottom', depth = 6) => {
  const pts = Array.from({ length: TEETH * 2 + 1 }, (_, i) => {
    const x = `${((i / (TEETH * 2)) * 100).toFixed(2)}%`
    return edge === 'top' ? `${x} ${i % 2 ? 0 : depth}px` : `${x} calc(100% - ${i % 2 ? depth : 0}px)`
  })
  return edge === 'top' ? `polygon(${pts.join(',')},100% 100%,0 100%)` : `polygon(0 0,100% 0,${pts.reverse().join(',')})`
}

/**
 * 팩 찢기: 윗부분을 옆으로 쓸거나 눌러서 연다.
 * 12/23 새 모습: 숯색 봉투에 점으로 찍은 철마다 다른 풍경, 그 안에서 고른 친구가 논다. 찢으면 카드가 봉투에서 솟아 부채로 펴진다
 */
export function PackOpen({ words, rarity, onDone, season = seasonOf() }: { words: Word[]; rarity: Record<string, Rarity>; onDone: () => void; season?: PackSeason }) {
  const [torn, setTorn] = useState(false)
  const [cut, setCut] = useState(0)
  const start = useRef<{ x: number; w: number } | null>(null)
  const special = words.filter((w) => rarity[w.id] !== 'plain')
  const scene = PACK_SCENE[season]
  const today = new Date()
  const tear = () => {
    if (torn) return
    sfx.tear()
    setCut(1)
    setTorn(true)
  }
  return (
    <div className="flex flex-1 flex-col">
      <div className="pt-top flex flex-1 flex-col items-center justify-center gap-5 overflow-x-clip px-8 text-center">
        {!torn ? (
          <>
            <h2 className="text-2xl font-bold">오늘의 단어 팩</h2>
            <p className="-mt-3 text-body text-muted-foreground">새 단어 {words.length}장이 들어 있어요</p>
          </>
        ) : (
          <>
            <h2 className="text-2xl font-bold">{special.length ? `✨ 반짝이 ${special.length}장!` : `새 단어 ${words.length}장`}</h2>
            <p className="-mt-3 text-body leading-6 text-muted-foreground">
              단어를 보고 수준(A1~C1)을 맞혀 보세요.
              <br />
              맞히면 친구 스티커가 붙어요.
            </p>
          </>
        )}
        {/* 글자를 키워도 봉투는 화면 폭의 72% 까지만 (150% 에서 폭을 꽉 채워 제목이 밀려나던 것) */}
        <div className="relative aspect-[5/7] w-[min(15rem,72vw)] shrink-0">
          {torn &&
            // 봉투 뒤에서 솟아올라 부채꼴로 펴진다 (자리와 기울기는 --x --y --r, 움직임은 fun.css 의 lab-pack-rise)
            words.slice(0, 10).map((w, i, arr) => {
              const off = i - (arr.length - 1) / 2
              return (
                <div
                  key={w.id}
                  className={cn(
                    'lab-pack-rise absolute top-18 left-1/2 h-44 w-28 origin-bottom overflow-hidden rounded-xl border shadow-[0_6px_18px_rgba(0,0,0,0.45)]',
                    rarity[w.id] === 'plain' ? 'border-white/20 bg-[#1B1E25]' : cn('lab-shine border-white/60', RARITY[rarity[w.id]].back),
                  )}
                  style={{ '--x': `${off * 13}px`, '--y': `${Math.abs(off) * 4}px`, '--r': `${off * 5.5}deg`, zIndex: i, animationDelay: `${i * 40}ms` } as React.CSSProperties}
                >
                  <PackSticker kind={stickerOf(w.id)} pose={i} tilt={i % 2 ? 9 : -9} cell={4.4} dots className="size-full" />
                </div>
              )
            })}
          <div className={cn('absolute inset-0 z-20 flex flex-col drop-shadow-[0_12px_28px_rgba(0,0,0,0.45)]', torn && 'pointer-events-none')}>
            {/* 찢는 띠 */}
            <div
              role="button"
              aria-label="팩 윗부분을 찢어서 열기"
              aria-hidden={torn}
              data-coach="pack-strip"
              className={cn('relative flex h-13 shrink-0 origin-bottom-right touch-none items-center justify-center rounded-t-2xl bg-[#2A2E38] pb-1 text-cap font-semibold text-white/90', torn && 'lab-tear-off')}
              style={{ clipPath: zig('bottom'), rotate: torn ? undefined : `${cut * 7}deg` }}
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
              onPointerCancel={() => {
                start.current = null
                if (!torn) setCut(0)
              }}
            >
              ✂ 여기를 옆으로 쓸어서 찢어요
              <span className="absolute bottom-1.5 left-0 h-[3px] bg-white" style={{ width: `${cut * 100}%` }} />
            </div>
            <div className={cn('relative -mt-1.5 flex min-h-0 flex-1 flex-col rounded-b-2xl bg-[#16181D] text-white', torn && 'lab-pack-drop')} style={{ clipPath: zig('top') }}>
              <div className="relative min-h-0 flex-1">
                <PackScene season={season} step={4} cell={4} count={words.length} quiet={TITLE} />
                <span className="absolute top-5 left-4 text-left font-serif text-xl leading-7 font-bold">
                  {scene.name}
                  <br />
                  단어 팩
                </span>
              </div>
              <span className="mx-3 flex h-11 shrink-0 items-center justify-between border-t-2 border-dotted border-white/35 px-1 text-cap font-semibold text-white/80">
                <span>{scene.short}</span>
                <span className="tabular-nums">
                  {today.getMonth() + 1}월 {today.getDate()}일
                </span>
              </span>
            </div>
          </div>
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
 * 정확히 맞히면 반짝이(C1 이면 황금)가 되고 친구 스티커가 붙는다. 한 칸 차이면 「아깝다」. 모르면 넘기기. 수준이 없는 단어는 이 화면 없이 바로 넘어간다 (Study)
 */
export function PackLevelGuess({ word, index, count, onDone, season }: { word: Word; index: number; count: number; onDone: (r: Rarity) => void; season?: PackSeason }) {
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
  const fine = fineMotion()
  const gap = guess && actual ? Math.abs(LEVELS.indexOf(guess) - LEVELS.indexOf(actual)) : 0
  const R = result ? RARITY[result] : null
  const won = !!result && result !== 'plain'
  const friend = stickerOf(word.id)
  return (
    <div className="flex flex-1 flex-col">
      {/* 스티커가 크게 떴다 붙을 때 화면 너비가 늘지 않게 옆만 자른다 */}
      <div className="relative flex flex-1 overflow-x-clip px-4 pt-2 [perspective:900px]">
        {/* 맞히면 이 단어의 친구 스티커가 카드 모서리에 붙는다 */}
        {won && !flipping && <PackSticker kind={friend} pose={result === 'gold' ? 1 : index} tilt={10} cell={3.2} crown={result === 'gold'} className="lab-sticker-pop pointer-events-none absolute -top-5 right-4 z-10 h-24 w-28" />}
        <div
          className={cn(
            // 학습 화면 글은 왼쪽 정렬 (새 단어 카드와 같은 자리에 같은 순서로)
            'card-in relative flex flex-1 flex-col items-start gap-5 rounded-2xl border p-5 text-left shadow-[0_8px_32px_rgba(0,0,0,0.35)]',
            won ? cn(R!.back, 'lab-shine') : 'bg-card',
            flipping && 'lab-flip-out',
          )}
        >
          <span className="text-sm font-semibold opacity-75">
            팩 카드 {index}/{count}
          </span>
          <span lang="en" className="font-word font-bold" style={fitWord(word.lemma, 48, 88)}>
            {word.lemma}
          </span>
          <span className="flex flex-col items-start gap-3 self-stretch" data-coach="pack-card">
            <span className="text-body font-semibold">이 단어 수준은?</span>
            <span className="grid w-full grid-cols-[repeat(auto-fit,minmax(3rem,1fr))] gap-2">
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
                      'h-12 min-w-0 rounded-xl border-2 text-md font-bold transition-colors',
                      right ? 'border-success bg-success text-background' : mine ? 'border-danger bg-danger/15 text-danger' : 'border-border',
                      guess && !right && !mine && 'opacity-40',
                      // 고른 순간 (12/27): 정답 칸은 통 튀고, 틀리게 고른 칸은 고개를 젓는다
                      fine && right && 'fx-pick',
                      fine && mine && !right && 'fx-no',
                    )}
                  >
                    {lv}
                  </button>
                )
              })}
            </span>
          </span>
          {guess && (
            <span className={cn('text-md font-bold', fine && 'fx-note')} role="status">
              {result === 'gold' ? '👑 C1을 맞혔어요! 황금 카드' : result === 'shine' ? `✨ 맞혔어요! 반짝이 카드` : gap === 1 ? `아깝다! 정답은 ${actual} 수준이에요` : `정답은 ${actual} 수준이에요`}
            </span>
          )}
          {/* 남는 아래 자리: 점 풍경에서 그 친구가 같이 고민하고, 맞히면 좋아한다. 단어 단서는 아니다 */}
          <span className="-mx-5 -mb-5 relative min-h-0 flex-1 self-stretch overflow-hidden rounded-b-2xl" aria-hidden>
            <PackScene season={season} kind={friend} mood={!result ? 'think' : result === 'gold' ? 'gold' : won ? 'right' : 'miss'} at={0.5} strength={0.55} />
          </span>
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
