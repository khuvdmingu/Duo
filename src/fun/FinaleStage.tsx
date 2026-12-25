import { useEffect, useState, type ReactNode } from 'react'
import './fun.css'
import { Confetti } from '@/components/Confetti'
import { lines } from '@/components/Lines'
import { sfx } from '@/lib/sfx'
import { cn } from '@/lib/utils'
import { fineMotion, labOn } from './lab'
import { Fireworks } from './fine/Fireworks'
import { CountUp, Impact, SlamText, useSeen } from './fine/parts'
import type { Highlights } from './finale'

/* 방송 마무리 화면 조각 (12/23): 마지막 한 장 알림, 축포, 끝 화면의 하이라이트와 예고. 규칙은 finale.ts */

/** 마지막 한 장이 나와 있는 동안 카드 위 한 줄 */
export function LastCardBar() {
  const [fine] = useState(fineMotion)
  if (fine)
    return (
      <div role="status" className="px-4 pt-1 pb-2">
        {/* 심장 박동처럼 두 번 뛰고 쉬며, 뛸 때마다 테두리가 퍼진다 */}
        <p className="fx-last relative rounded-full bg-warning/15 px-4 py-1.5 text-center text-note font-bold text-warning">
          <span aria-hidden className="fx-last-echo" />
          <span aria-hidden className="fx-sheen" style={{ ['--d' as string]: '620ms' }} />
          마지막 한 장! 맞히면 축포예요
        </p>
      </div>
    )
  return (
    <div role="status" className="px-4 pt-1 pb-2">
      <p className="finale-bar rounded-full bg-warning/15 px-4 py-1.5 text-center text-note font-bold text-warning">마지막 한 장! 맞히면 축포예요</p>
    </div>
  )
}

/** 마지막 한 장을 맞힌 직후. 채팅이 켜져 있으면 글자와 소리는 채팅이 맡는다 */
export function FinaleBurst() {
  const [fine] = useState(fineMotion)
  const quiet = labOn('hype') || labOn('meme')
  useEffect(() => {
    if (!quiet) sfx.meme('fanfare')
  }, [quiet])
  if (fine)
    return (
      <>
        <Fireworks />
        {!labOn('hype') && (
          <div role="status" className="pointer-events-none fixed inset-x-0 top-[38%] z-[41] flex justify-center px-side-4 text-center">
            {/* 큰 축포가 터지는 때(0.95초)에 글자가 박힌다 */}
            <span className="fx-out hype-title relative text-[1.75rem] leading-tight break-keep text-[#ffe27a]" style={{ ['--at' as string]: '2150ms' }}>
              <Impact color="#ffd23f" delay={950} />
              <SlamText text="마지막 한 장까지 성공!" stay delay={760} className="fx-stroke relative" />
            </span>
          </div>
        )}
      </>
    )
  return (
    <>
      <Confetti burst={150} duration={1800} />
      {!labOn('hype') && (
        <div role="status" className="boss-fx pointer-events-none fixed inset-x-0 top-[38%] z-[33] flex justify-center px-side-4 text-center">
          <span className="rounded-full bg-black/80 px-5 py-3 text-lead font-bold text-white">마지막 한 장까지 성공!</span>
        </div>
      )}
    </>
  )
}

function Row({ emoji, title, sub, en, i }: { emoji: string; title: ReactNode; sub: string; en?: string; /** 몇 번째로 들어올지 (촘촘한 움직임) */ i?: number }) {
  return (
    <li className={cn('flex items-start gap-3', i !== undefined && 'fx-rise')} style={{ ['--i' as string]: i, ['--d' as string]: '160ms' }}>
      <span aria-hidden className={cn('w-[1.5em] shrink-0 text-center text-lead leading-6', i !== undefined && 'fx-emoji')}>
        {emoji}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-body font-semibold break-keep">
          {title}
          {en && (
            <span lang="en" className="ml-1.5 text-primary">
              {en}
            </span>
          )}
        </span>
        <span className="text-meta leading-5 break-keep text-muted-foreground">{lines(sub)}</span>
      </span>
    </li>
  )
}

/** 끝 화면: 오늘 방송 하이라이트와 다음 방송 예고 */
export function HighlightPanel({ h, boss }: { h: Highlights; boss: { ok: boolean; won: boolean; hp: number; lemma: string } | null }) {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set())
  const [fine] = useState(fineMotion)
  // 끝 화면 아래쪽에 있어서, 눈에 들어왔을 때 줄을 세운다
  const [box, seen] = useSeen<HTMLDivElement>(fine)
  const any = h.combo || h.revenge || h.comment || boss
  if (!any && !h.next.length) return null
  let n = 0
  const nth = () => (fine ? n++ : undefined)
  return (
    <div ref={box} key={seen ? 'on' : 'wait'} className={cn('flex w-full flex-col gap-4 rounded-2xl border bg-card p-4 text-left', !seen && '*:invisible')}>
      {any && (
        <section className="flex flex-col gap-3">
          <h2 className="text-md font-bold">{fine ? <><span className="fx-clap">🎬</span> 오늘 방송 하이라이트</> : '🎬 오늘 방송 하이라이트'}</h2>
          <ul className="flex flex-col gap-3">
            {boss && <Row i={nth()} emoji="👹" title={boss.won ? '족쇄를 끊었어요!' : boss.ok ? '족쇄 한 칸 깎음' : '족쇄와 무승부'} en={boss.lemma} sub={boss.won ? '며칠에 걸쳐 세 번 맞힌 단어예요. 이제 발목을 잡지 않아요.' : `남은 체력 ${boss.hp}칸, 내일 다른 문장으로 다시 붙어요.`} />}
            {h.combo && <Row i={nth()} emoji="🔥" title={fine ? <>최고 <CountUp from={0} to={h.combo.n} delay={320} />연속</> : `최고 ${h.combo.n}연속`} en={h.combo.lemma} sub="여기까지 한 번도 안 틀렸어요" />}
            {h.revenge && <Row i={nth()} emoji="🥊" title="설욕한 단어" en={h.revenge.lemma} sub={h.revenge.why + (h.revenge.more ? `. 이런 단어가 ${h.revenge.more}개 더 있어요.` : '')} />}
            {h.comment && <Row i={nth()} emoji="💬" title="베스트 댓글" sub={`${h.comment.nick} 「${h.comment.text}」`} />}
          </ul>
        </section>
      )}
      {h.next.length > 0 && (
        <section className={cn('flex flex-col gap-3', any && 'border-t pt-4')}>
          <div className="flex flex-col gap-0.5">
            <h2 className="text-md font-bold">📢 다음 방송 예고</h2>
            <p className="text-meta leading-5 break-keep text-muted-foreground">{lines('이 단어들이 다시 나와요. 뜻을 먼저 떠올려 보고 눌러서 맞춰 봐요.')}</p>
          </div>
          <ul className="flex flex-col gap-2">
            {h.next.map((w) => {
              const on = open.has(w.id)
              return (
                <li key={w.id} className={cn(fine && 'fx-rise')} style={{ ['--i' as string]: nth(), ['--d' as string]: '260ms' }}>
                  <button className={cn(fine && 'fx-press', 'flex min-h-12 w-full flex-wrap items-center justify-between gap-x-3 rounded-xl bg-muted px-4 py-2 text-left')} aria-expanded={on} onClick={() => setOpen((s) => new Set(s).add(w.id))}>
                    <span lang="en" className="text-body font-bold">
                      {w.lemma}
                    </span>
                    <span key={on ? 'on' : 'off'} className={cn('text-note break-keep', on ? 'font-semibold' : 'text-muted-foreground', on && fine && 'fx-flip')}>{on ? w.ko : '뜻이 뭐였죠?'}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
