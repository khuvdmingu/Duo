import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { hushAside, isMuted, sfx } from '@/lib/sfx'
import { onHypeEvent, type HypeEv } from './hype'
import { DEFAULT_MEMES, loadMyMemes, memeSoundUrl, memeUrl, momentOf, pickMeme, shouldShow, type DefaultMeme, type MemePick } from './meme'
import { fineMotion } from './lab'
import { SCENES } from './memeScenes'
import { MemeStage } from './MemeStage'

/*
 * 밈 짤 팝업 (도파민 모드, 12/13). 학습 화면에 하나만 둔다.
 * - 화면 가운데 위쪽에 짤 카드가 툭 튀어나왔다 사라진다. 누르면 바로 닫힘 (다음 카드를 막지 않게 짧게)
 * - 기본 짤 (12/22 다시 만듦): 화면 전체를 쓰는 2.6~3.2초짜리 장면(memeScenes.ts) + 네모반듯체 자막 + 합성 효과음
 * - 내 짤: 그림(+붙인 소리) 2.2초 · 영상은 4초까지(끝나면 바로) · 소리 짤은 기본 장면 위에 그 소리를 3초쯤까지
 * - 학습 화면 「소리 끄기」면 영상·소리도 소리 없이
 */
type Shown = { id: number; pick: MemePick }

export function MemePop({ outro }: { outro?: HypeEv }) {
  const [shown, setShown] = useState<Shown | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  /** 뜨기 전 기다리는 타이머들 — 화면을 나가면 지운다 (12/14 S7: 그림 없이 소리만 났다) */
  const waits = useRef(new Set<ReturnType<typeof setTimeout>>())

  /** byTap: 눌러 닫음. 그때만 나던 효과음을 끊는다 (저절로 닫힐 때 끊으면 같이 나던 족쇄 등장 소리까지 잘린다) */
  const close = (byTap = false) => {
    if (timer.current) clearTimeout(timer.current)
    audio.current?.pause()
    audio.current = null
    if (byTap) sfx.memeStop()
    hushAside(false, 'meme')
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
        let ms = 3000
        // 짤 소리가 나는 동안 채팅 효과음은 뒤로 물러난다
        hushAside(true, 'meme')
        if (pick.kind === 'default') {
          sfx.meme(pick.meme.sound)
          ms = SCENES[pick.meme.id].len * 1000
        } else {
          const m = pick.meme
          if (m.kind === 'image') ms = 2200
          if (m.kind === 'video') ms = 4000
          if (m.kind === 'audio') ms = SCENES[pick.visual.id].len * 1000
          const src = m.kind === 'audio' ? memeUrl(m.id) : m.sound ? memeSoundUrl(m.id) : undefined
          if (src && !isMuted()) {
            const a = new Audio(src)
            a.volume = 0.9
            void a.play().catch(() => {})
            audio.current = a
          }
        }
        timer.current = setTimeout(() => close(), ms)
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
      // 화면을 나가면 나던 효과음도 끊는다 (남으면 홈에서 최대 3초 더 났다)
      close(true)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  if (!shown) return null
  const { pick } = shown
  const vis: DefaultMeme = pick.kind === 'default' ? pick.meme : pick.visual
  const mine = pick.kind === 'mine' && pick.meme.kind !== 'audio' ? pick.meme : null

  return (
    <MemeOverlay key={shown.id} onClose={() => close(true)} dim={!!mine}>
      {mine ? (
        <div className={(fineMotion() ? 'fx-memecard' : 'meme-pop-card') + ' absolute top-[16%] left-1/2 w-[min(300px,calc(100vw-48px))] -translate-x-1/2'}>
          <div className="overflow-hidden rounded-3xl border-4 border-white bg-black shadow-2xl">
            {mine.kind === 'image' ? (
              <img src={memeUrl(mine.id)} alt="" className="block max-h-[46vh] w-full object-contain" />
            ) : (
              <video
                src={memeUrl(mine.id)}
                autoPlay
                playsInline
                muted={isMuted()}
                onEnded={() => close()}
                className="block max-h-[46vh] w-full object-contain"
              />
            )}
          </div>
        </div>
      ) : (
        <MemeStage scene={vis.id} caption={pick.caption} />
      )}
    </MemeOverlay>
  )
}

/**
 * 짤이 뜨는 바탕. 어디든 누르면 닫힘: 다음 카드를 누르려던 손가락이 짤에 막혀도 한 번이면 풀린다.
 * 글 쓰는 중(자판이 올라옴)에 눌러 닫아도 입력칸 포커스가 빠지지 않게 기본 동작을 막는다.
 * 기본 짤 장면은 제 배경을 스스로 깔아서(12/19 「사각형 카드로 나올 필요가 있나」) 내 짤일 때만 살짝 어둡게.
 */
function MemeOverlay({ onClose, dim, children }: { onClose: () => void; dim: boolean; children: ReactNode }) {
  return (
    <div
      className={'fixed inset-0 z-[38] overflow-hidden' + (dim ? ' bg-black/25' : '')}
      onPointerDown={(e) => {
        e.preventDefault()
        onClose()
      }}
      onMouseDown={(e) => e.preventDefault()}
      role="presentation"
    >
      {children}
    </div>
  )
}

/** 설정 → 도파민 모드 → 밈 짤 → 「기본 짤 보기」 (12/22): 이름을 누르면 그 장면을 소리와 함께 한 번 튼다 */
export function MemeDemo() {
  const [demo, setDemo] = useState<{ id: number; meme: DefaultMeme; caption: string } | null>(null)
  useEffect(() => {
    if (!demo) return
    const t = setTimeout(() => setDemo(null), SCENES[demo.meme.id].len * 1000)
    return () => clearTimeout(t)
  }, [demo])
  const play = (meme: DefaultMeme) => {
    const all = Object.values(meme.captions).flat()
    sfx.meme(meme.sound)
    setDemo({ id: Date.now(), meme, caption: all[Math.floor(Math.random() * all.length)] })
  }
  return (
    <div role="group" aria-label="기본 짤 보기" className="flex flex-col gap-2 rounded-xl bg-muted/40 p-3">
      <span className="text-note font-semibold">기본 짤 보기</span>
      <div className="flex flex-wrap gap-2">
        {DEFAULT_MEMES.map((m) => (
          <button key={m.id} onClick={() => play(m)} className="rounded-full border bg-card px-3 py-1.5 text-meta font-semibold">
            {m.emoji} {m.name}
          </button>
        ))}
      </div>
      {demo && createPortal(
        <MemeOverlay key={demo.id} onClose={() => setDemo(null)} dim={false}>
          <MemeStage scene={demo.meme.id} caption={demo.caption} />
        </MemeOverlay>,
        document.body,
      )}
    </div>
  )
}
