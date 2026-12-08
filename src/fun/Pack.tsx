import { useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import './fun.css'
import tagDefs from '../../data/lexicon/tags.json'
import { Button } from '@/components/ui/button'
import { getKV, setKV } from '@/db/db'
import type { Word } from '@/data/types'
import { POS_KO } from '@/features/study/WordDetail'
import { sfx } from '@/lib/sfx'
import { cn } from '@/lib/utils'

/*
 * 실험실 「하루 팩 열기」(12/8). 근거: 리서치-2026-12-08.md 카드게임 표(포켓몬 카드 게임 포켓) + 1차 3번 궁금증 틈.
 * - 새 단어 한 바퀴 = 팩 하나. 윗부분을 쓸어 찢으면 카드가 부채꼴로 나온다
 * - 카드는 뒷면부터: 수준·품사·주제만 보이고 단어는 가린다 → 「무슨 단어일까?」(궁금증 틈, Gruber 2014) → 눌러 뒤집기
 * - 가끔 반짝이 카드 (예고 없는 깜짝, 확률은 낮게). 반짝이는 도감에서도 반짝인다. 재화는 없다
 * - 뒷면에는 뜻을 짐작할 단서(그림·예문)를 넣지 않는다: 바로 다음 「알 것 같아요」 판단이 흐려지지 않게
 */
export type Rarity = 'gold' | 'shine' | 'plain'

export const RARITY: Record<Rarity, { name: string; back: string; chip: string }> = {
  gold: { name: '황금 카드', back: 'bg-[linear-gradient(135deg,#f9d976,#f39f86_55%,#e8b04b)] text-[#3b2a07]', chip: 'bg-[#f9d976] text-[#3b2a07]' },
  shine: { name: '반짝이 카드', back: 'bg-[linear-gradient(135deg,#a8edea,#c3b8f5_50%,#fed6e3)] text-[#2a2440]', chip: 'bg-[#c3b8f5] text-[#2a2440]' },
  plain: { name: '보통 카드', back: 'bg-[linear-gradient(135deg,var(--secondary),var(--muted))] text-foreground', chip: 'bg-muted text-muted-foreground' },
}

const TOPIC: Record<string, string> = Object.fromEntries([...tagDefs.topics, ...tagDefs.traits].map((t) => [t.key, t.ko]))
export const topicOf = (w: Word) => (w.tags ?? []).map((t) => TOPIC[t]).filter(Boolean)[0] ?? '기타'

/** 반짝이 확률: 황금 1/25, 반짝이 1/8. 8장 넘는 팩에 하나도 없으면 하나는 반짝이 (천장) */
export function rollRarity(words: Word[], rnd = Math.random): Record<string, Rarity> {
  const out: Record<string, Rarity> = {}
  for (const w of words) {
    const r = rnd()
    out[w.id] = r < 0.04 ? 'gold' : r < 0.04 + 0.125 ? 'shine' : 'plain'
  }
  if (words.length >= 8 && words.every((w) => out[w.id] === 'plain')) out[words[Math.floor(rnd() * words.length)].id] = 'shine'
  return out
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
      <div className="flex flex-1 flex-col items-center justify-center gap-5 px-8 text-center">
        {!torn ? (
          <>
            <h2 className="text-2xl font-bold">오늘의 단어 팩</h2>
            <p className="-mt-3 text-[15px] text-muted-foreground">새 단어 {words.length}장이 들어 있어요</p>
          </>
        ) : (
          <>
            <h2 className="text-2xl font-bold">{special.length ? `✨ 반짝이 ${special.length}장!` : `새 단어 ${words.length}장`}</h2>
            <p className="-mt-3 text-[15px] leading-6 text-muted-foreground">
              한 장씩 뒤집어 봐요.
              <br />
              뒷면의 수준·주제를 보고 무슨 단어일지 짐작해 봐요.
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
                className={cn('relative flex h-14 touch-none items-center justify-center border-b-2 border-dashed border-white/50 text-[12px] font-semibold', cut === 1 && 'lab-tear-off')}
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
                <span className="text-[13px] opacity-80">단어 카드 {words.length}장</span>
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

/** 카드 뒷면: 수준·품사·주제만 보여 주고, 누르면 뒤집혀 새 단어 카드가 된다 */
export function PackCardBack({ word, rarity, index, count, onFlip }: { word: Word; rarity: Rarity; index: number; count: number; onFlip: () => void }) {
  const [flipping, setFlipping] = useState(false)
  const R = RARITY[rarity]
  // 보통 카드(어두운 바탕)는 칩을 밝게, 반짝이(밝은 바탕)는 어둡게
  const chip = cn('rounded-full px-3 py-1 text-[13px] font-semibold', rarity === 'plain' ? 'bg-foreground/10' : 'bg-black/10')
  const flip = () => {
    if (flipping) return
    setFlipping(true)
    sfx.flip(rarity !== 'plain')
    setTimeout(onFlip, 260)
  }
  return (
    <div className="flex flex-1 flex-col">
      <div className="relative flex flex-1 px-4 pt-2 [perspective:900px]">
        <button
          onClick={flip}
          aria-label={`${R.name} 뒤집기`}
          data-coach="pack-card"
          className={cn(
            // 학습 화면 글은 왼쪽 정렬 (새 단어 카드와 같은 자리에 같은 순서로)
            'card-in relative flex flex-1 flex-col items-start justify-between gap-4 rounded-2xl border p-5 text-left shadow-[0_8px_32px_rgba(0,0,0,0.35)]',
            R.back,
            rarity !== 'plain' && 'lab-shine',
            flipping && 'lab-flip-out',
          )}
        >
          <span className="text-sm font-semibold opacity-75">
            {index}/{count} · {R.name}
          </span>
          <span className="flex flex-col items-start gap-4">
            <span className="text-8xl leading-none font-black opacity-80">?</span>
            <span className="flex flex-wrap gap-2">
              {word.level && <span className={cn(chip, 'font-bold')}>{word.level}</span>}
              {(word.posList?.length ? word.posList : [word.pos]).slice(0, 2).map((p) => (
                <span key={p} className={chip}>
                  {POS_KO[p] ?? p}
                </span>
              ))}
              <span className={chip}>{topicOf(word)}</span>
            </span>
          </span>
          <span className="pb-2 text-sm opacity-80">무슨 단어일까요? 짐작해 보고 눌러서 뒤집어요</span>
        </button>
      </div>
      <div className="action-bar">
        <Button size="lg" className="w-full" onClick={flip}>
          뒤집기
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
      <span className={cn('lab-shine relative inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-[12px] font-bold', RARITY[rarity].chip)}>✨ {RARITY[rarity].name}</span>
    </div>
  )
}
