import { useEffect, useRef, useState } from 'react'
import { isMuted, sfx } from '@/lib/sfx'
import { ClawdActor } from './Coach'
import { onHypeEvent, type HypeEv } from './hype'
import { loadMyMemes, memeSoundUrl, memeUrl, momentOf, pickMeme, shouldShow, type DefaultMeme, type MemePick } from './meme'

/*
 * 밈 짤 팝업 (도파민 모드, 12/13). 학습 화면에 하나만 둔다.
 * - 화면 가운데 위쪽에 짤 카드가 툭 튀어나왔다 사라진다. 누르면 바로 닫힘 (다음 카드를 막지 않게 짧게)
 * - 기본 짤: 클라드 몸짓 + 연출 + 네모반듯체 자막 + 합성 효과음, 1.9초
 * - 내 짤: 그림(+붙인 소리) 2.2초 · 영상은 4초까지(끝나면 바로) · 소리 짤은 기본 연출 위에 그 소리를 3초까지
 * - 학습 화면 「소리 끄기」면 영상·소리도 소리 없이
 */
type Shown = { id: number; pick: MemePick }

export function MemePop({ outro }: { outro?: HypeEv }) {
  const [shown, setShown] = useState<Shown | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  /** 뜨기 전 기다리는 타이머들 — 화면을 나가면 지운다 (12/14 S7: 그림 없이 소리만 났다) */
  const waits = useRef(new Set<ReturnType<typeof setTimeout>>())

  const close = () => {
    if (timer.current) clearTimeout(timer.current)
    audio.current?.pause()
    audio.current = null
    setShown(null)
  }

  useEffect(() => {
    void loadMyMemes()
    const play = (ev: HypeEv) => {
      const tag = momentOf(ev)
      if (!tag || !shouldShow(tag)) return
      const pick = pickMeme(tag, ev)
      // 다음 카드가 그려지고 주접 채팅이 먼저 한 줄 뜬 뒤에
      const w = setTimeout(() => {
        waits.current.delete(w)
        close()
        setShown({ id: Date.now(), pick })
        let ms = 1900
        if (pick.kind === 'default') sfx.meme(pick.meme.sound)
        else {
          const m = pick.meme
          if (m.kind === 'image') ms = 2200
          if (m.kind === 'video') ms = 4000
          if (m.kind === 'audio') ms = 3000
          const src = m.kind === 'audio' ? memeUrl(m.id) : m.sound ? memeSoundUrl(m.id) : undefined
          if (src && !isMuted()) {
            const a = new Audio(src)
            a.volume = 0.9
            void a.play().catch(() => {})
            audio.current = a
          }
        }
        timer.current = setTimeout(close, ms)
      }, 260)
      waits.current.add(w)
    }
    const off = onHypeEvent(play)
    const ws = waits.current
    if (outro) ws.add(setTimeout(() => play(outro), 700))
    return () => {
      off()
      ws.forEach(clearTimeout)
      ws.clear()
      close()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  if (!shown) return null
  const { pick } = shown
  const vis: DefaultMeme = pick.kind === 'default' ? pick.meme : pick.visual
  const mine = pick.kind === 'mine' && pick.meme.kind !== 'audio' ? pick.meme : null

  return (
    // 바깥(살짝 어둡게)을 누르면 닫힘 — 다음 카드를 누르려던 손가락이 짤에 막혀도 한 번이면 풀림
    // 글 쓰는 중(자판이 올라옴)에 짤을 눌러 닫아도 입력칸 포커스가 빠지지 않게 기본 동작을 막는다
    <div
      className="fixed inset-0 z-[38] bg-black/25"
      onPointerDown={(e) => {
        e.preventDefault()
        close()
      }}
      onMouseDown={(e) => e.preventDefault()}
      role="presentation"
    >
      <div key={shown.id} className={(mine ? 'meme-pop-card' : 'meme-pop') + ' absolute left-1/2 top-[16%] w-[min(300px,calc(100vw-48px))] -translate-x-1/2'}>
        {mine ? (
          <div className="overflow-hidden rounded-3xl border-4 border-white bg-black shadow-2xl">
            {mine.kind === 'image' ? (
              <img src={memeUrl(mine.id)} alt="" className="block max-h-[46vh] w-full object-contain" />
            ) : (
              <video
                src={memeUrl(mine.id)}
                autoPlay
                playsInline
                muted={isMuted()}
                onEnded={close}
                className="block max-h-[46vh] w-full object-contain"
              />
            )}
          </div>
        ) : (
          <DefaultMemeCard meme={vis} caption={pick.caption} />
        )}
      </div>
    </div>
  )
}

/**
 * 기본 짤 (12/19 사용자: 「굳이 사각형 카드로 나올 필요가 있나」): 카드 틀 없이 클라드가 화면에 바로 튀어나온다.
 * 뒤에는 가장자리 없이 퍼지는 빛(연출마다 색), 꽃가루·비·별은 틀 밖까지 흩어지고, 자막은 클라드 위에 뜬다.
 * 내 짤(그림·영상)은 그대로 흰 테두리 카드.
 */
function DefaultMemeCard({ meme, caption }: { meme: DefaultMeme; caption: string }) {
  return (
    <div className={`meme-stage meme-fx-${meme.fx} relative flex h-64 items-end justify-center`}>
      <span className="meme-glow" aria-hidden />
      {/* 연출 조각 */}
      {meme.fx === 'confetti' && Array.from({ length: 18 }, (_, i) => <span key={i} className="meme-confetti" style={{ left: `${(i * 7.3) % 110 - 5}%`, animationDelay: `${(i % 6) * 90}ms`, background: ['#ffd23f', '#ff6b9a', '#7cc8ff', '#8fe3a1'][i % 4] }} />)}
      {meme.fx === 'rain' && Array.from({ length: 18 }, (_, i) => <span key={i} className="meme-raindrop" style={{ left: `${(i * 6.7) % 110 - 5}%`, animationDelay: `${(i % 6) * 110}ms` }} />)}
      {meme.fx === 'rocket' && Array.from({ length: 20 }, (_, i) => <span key={i} className="meme-star" style={{ left: `${(i * 5.9) % 110 - 5}%`, top: `${(i * 13.7) % 100}%`, animationDelay: `${(i % 6) * 80}ms` }} />)}
      <div className={`meme-actor relative mb-2 meme-actor-${meme.fx}`}>
        <ClawdActor move={meme.move} px={9} />
        {meme.fx === 'shades' && <span className="meme-shades" aria-hidden />}
      </div>
      {caption && <span className="hype-title meme-caption absolute inset-x-0 top-2 text-center text-[32px] leading-tight break-keep">{caption}</span>}
    </div>
  )
}
