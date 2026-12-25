import { useEffect, useState } from 'react'
import './fun.css'
import { Button } from '@/components/ui/button'
import { lines } from '@/components/Lines'
import { hypeSfx } from './hypeSfx'
import { fineMotion, labOn } from './lab'
import { sfx } from '@/lib/sfx'
import { cn } from '@/lib/utils'
import { BOSS_HP, type BossFight } from './boss'
import { BOSS_H, BOSS_W, bossCells, type BossMood } from './bossArt'
import { BossCanvas } from './fine/BossCanvas'
import { LEN, STRIKE } from './fine/bossRig'
import { SlamText } from './fine/parts'

/*
 * 보스전 화면 조각 (12/23): 등장, 카드 위 한 줄, 한 칸 깎일 때. 규칙은 boss.ts, 그림은 bossArt.ts
 * 12/25: 촘촘한 움직임(fineMotion)이면 관절이 있는 족쇄(fine/bossRig.ts)로 그린다. 아니면 예전 그림 그대로
 */

const cache = new Map<string, string>()
function urlOf(hp: number, mood: BossMood): string {
  const key = `${hp}${mood}`
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  const cv = document.createElement('canvas')
  cv.width = BOSS_W
  cv.height = BOSS_H
  const c = cv.getContext('2d')
  if (c)
    bossCells(hp, mood).forEach((row, y) =>
      row.forEach((col, x) => {
        if (!col) return
        c.fillStyle = col
        c.fillRect(x, y, 1, 1)
      }),
    )
  const url = c ? cv.toDataURL() : ''
  cache.set(key, url)
  return url
}

/** px = 한 칸 크기 */
export function BossSprite({ hp, mood = 'idle', px = 6, className }: { hp: number; mood?: BossMood; px?: number; className?: string }) {
  return <img src={urlOf(hp, mood)} alt="" draggable={false} className={cn('shrink-0 [image-rendering:pixelated]', className)} style={{ width: BOSS_W * px, height: BOSS_H * px }} />
}

/** lost = 방금 깎인 칸이 떨어져 나간다, enter = 몇 ms 뒤에 한 칸씩 채워지며 나타난다 (둘 다 촘촘한 움직임에서만) */
export function BossHp({ hp, className, lost, enter }: { hp: number; className?: string; lost?: boolean; enter?: number }) {
  return (
    <span role="img" aria-label={`보스 체력 ${BOSS_HP}칸 중 ${hp}칸`} className={cn('flex gap-1', className)}>
      {Array.from({ length: BOSS_HP }, (_, i) =>
        lost || enter !== undefined ? (
          <span key={i} className="fx-hp">
            <span className="border bg-muted" />
            {i < hp && <span className={cn('bg-danger', enter !== undefined && 'fx-hp-in')} style={{ ['--i' as string]: i, ['--d' as string]: `${enter}ms` }} />}
            {lost && i === hp && <span className="fx-hp-lost bg-danger" />}
          </span>
        ) : (
          <span key={i} className={cn('h-3 w-8 rounded-[4px] border', i < hp ? 'border-danger bg-danger' : 'border-border bg-muted')} />
        ),
      )}
    </span>
  )
}

/** 등장. 단어는 아직 말하지 않는다: 철자를 묻는 날이면 답이 되니까 */
export function BossIntro({ fight, onStart, onSkip }: { fight: BossFight; onStart: () => void; onSkip: () => void }) {
  const { hp, tries } = fight.state
  const [fine] = useState(fineMotion)
  useEffect(() => sfx.meme('dun'), [])
  const title = tries ? '족쇄가 다시 나타났어요!' : '발목 잡은 단어, 족쇄 등장!'
  return (
    <div className="flex flex-1 flex-col">
      <div className="pt-top flex flex-1 flex-col items-center justify-center gap-5 px-8 text-center">
        {fine ? <BossCanvas mode="intro" hp={hp} /> : <BossSprite hp={hp} className="boss-drop" />}
        <BossHp hp={hp} enter={fine ? 420 : undefined} className={cn(fine && 'fx-jolt')} />
        <h2 className="text-title2 font-bold break-keep">{fine ? <SlamText text={title} stay delay={460} /> : title}</h2>
        <p className={cn('text-body leading-relaxed text-muted-foreground', fine && 'fx-rise')} style={fine ? { ['--d' as string]: '760ms' } : undefined}>
          {lines(
            hp < BOSS_HP
              ? `남은 체력 ${hp}칸. 맞히면 한 칸 더 깎아요.${fight.extra ? ' 이번엔 다른 문장으로 물어봐요.' : ''}`
              : `두 달 동안 ${fight.misses}번 넘어뜨린 단어예요. 맞히면 체력이 한 칸 깎여요. 하루에 한 번씩, 세 번 맞히면 이겨요.`,
          )}
        </p>
      </div>
      <div className="action-bar flex flex-col gap-2">
        <Button size="lg" className="w-full" onClick={onStart} autoFocus>
          붙어 보기
        </Button>
        <Button size="lg" variant="ghost" className="w-full" onClick={onSkip}>
          오늘은 피하기
        </Button>
      </div>
    </div>
  )
}

/** 보스 문제가 나와 있는 동안 카드 위 한 줄 */
export function BossBar({ hp, graded }: { hp: number; graded: boolean }) {
  const [fine] = useState(fineMotion)
  return (
    <div className="flex items-center gap-3 px-5 pt-1 pb-2">
      {fine ? <BossCanvas mode="idle" hp={hp} px={1.5} up={29} fps={30} /> : <BossSprite hp={hp} px={1.5} className="boss-bob" />}
      <span className="flex min-w-0 flex-col gap-1">
        <BossHp hp={hp} />
        <span className="text-cap font-semibold text-muted-foreground">{graded ? '보스전, 맞히면 한 칸' : '보스전, 복습 날짜는 그대로'}</span>
      </span>
    </div>
  )
}

export interface BossFx {
  id: number
  ok: boolean
  won: boolean
  hp: number
}
/** 답한 직후 잠깐 (누르기를 막지 않는다) */
export function BossResult({ fx, onDone }: { fx: BossFx; onDone: () => void }) {
  const [fine] = useState(fineMotion)
  const mode = fx.won ? 'won' : fx.ok ? 'hit' : 'guard'
  useEffect(() => {
    // 채팅이나 짤이 켜져 있으면 큰 소리는 그쪽이 낸다
    const cue = () => hypeSfx.cue('stamp')
    let c: ReturnType<typeof setTimeout> | undefined
    if (fx.won && !labOn('meme') && !labOn('hype')) sfx.meme('fanfare')
    // 촘촘한 판에서는 베인 자국이 닿는 때에 맞춘다
    else if (fx.ok && fine) c = setTimeout(cue, STRIKE * 1000)
    else if (fx.ok) cue()
    const t = setTimeout(onDone, fine ? LEN[mode] * 1000 : fx.won ? 2000 : 1300)
    return () => {
      clearTimeout(t)
      clearTimeout(c)
    }
  }, [fx.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const say = fx.won ? '족쇄를 끊었어요!' : fx.ok ? `한 칸 깎았어요! 남은 체력 ${fx.hp}칸` : '족쇄가 버텼어요. 내일 다시 붙어요'
  if (fine)
    return (
      <div role="status" className="pointer-events-none fixed inset-x-0 top-[34%] z-[33] px-side-4">
        <div className="fx-out flex flex-col items-center gap-3 text-center" style={{ ['--at' as string]: `${LEN[mode] * 1000 - 240}ms` }}>
          <BossCanvas mode={mode} hp={fx.hp} px={5} up={40} />
          {/* 끊으면 터지는 순간(0.95초)에 글이 튀어나온다 */}
          <span className="fx-pill rounded-full bg-black/80 px-4 py-2 text-body font-bold text-white" style={{ ['--d' as string]: fx.won ? '960ms' : '200ms' }}>
            {say}
          </span>
          {fx.ok && !fx.won && <BossHp hp={fx.hp} lost className="rounded-full bg-black/80 px-3 py-2" />}
        </div>
      </div>
    )
  return (
    <div role="status" className="boss-fx pointer-events-none fixed inset-x-0 top-[38%] z-[33] flex flex-col items-center gap-3 px-side-4 text-center">
      <BossSprite hp={fx.hp} mood={fx.won ? 'down' : fx.ok ? 'hit' : 'idle'} px={5} className={fx.won ? 'boss-shake boss-down' : fx.ok ? 'boss-shake' : 'boss-bob'} />
      <span className="rounded-full bg-black/80 px-4 py-2 text-body font-bold text-white">{say}</span>
    </div>
  )
}
