import { useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import type { TodayItem, TodayKind } from './todayData'
import { MARK, halfPx, stampFrame, tvFrame, type Ink } from './framePixels'
import './today.css'

// 같은 색 조각이 둘일 수 있어 key 는 순서로 (12/24 QA F7: 소인 테두리와 연도 숫자가 같은 색이라 key 가 겹쳤다)
const draw = (list: Ink[]) => list.map((p, i) => <path key={i} fill={p.fill} opacity={p.opacity} d={p.d} />)

/**
 * 그날의 사진이 들어가는 작은 픽셀 틀. 방송과 미디어는 그때의 텔레비전, 역사적 사건은 그날 소인이 찍힌 우표(모양은 framePixels.ts).
 * 사진은 선명하게 두고 틀만 칸으로 그려 위에 얹는다.
 * 사진이 없거나 인터넷이 끊겨 못 받으면 이모지를 보인다. size = 반 칸의 크기(px), 설정의 미리보기는 작게
 */
export function TodayFrame({ kind, item, day, size }: { kind: TodayKind; item: Pick<TodayItem, 'y' | 'e' | 'img'>; day: string; size?: number }) {
  const url = item.img?.u
  // 어느 사진의 결과인지 같이 적는다. 사진이 바뀔 때 「기다림」으로 되돌리던 효과가, 저장해 둔 사진이 먼저 뜨면 「다 받음」을 지워서 이모지만 보였다 (12/23)
  const [got, setGot] = useState<{ url: string; s: 'ok' | 'bad' } | null>(null)
  const state = got && got.url === url ? got.s : 'wait'
  const c = halfPx(window.devicePixelRatio || 1, size)
  const f = useMemo(() => (kind === 'media' ? tvFrame(item.y, day) : stampFrame(item.y, day)), [kind, item.y, day])
  const { hole } = f
  const box = `0 0 ${f.w} ${f.h}`
  return (
    <span aria-hidden className={cn('today-frame', kind === 'media' ? 'today-tv' : 'today-stamp')} style={{ width: f.w * c, height: f.h * c }}>
      <span className="today-hole" style={{ left: hole.x * c, top: hole.y * c, width: hole.w * c, height: hole.h * c, background: state === 'ok' ? undefined : f.back }}>
        {state !== 'ok' && (
          <span className="grid size-full place-items-center leading-none" style={{ fontSize: hole.h * c * 0.52 }}>
            {item.e}
          </span>
        )}
        {url && state !== 'bad' && <img src={url} alt="" loading="eager" decoding="async" referrerPolicy="no-referrer" onLoad={() => setGot({ url, s: 'ok' })} onError={() => setGot({ url, s: 'bad' })} className={state === 'ok' ? 'today-pic today-pic-on' : 'today-pic'} />}
      </span>
      <svg viewBox={box} shapeRendering="crispEdges" className="today-ink">
        {draw(f.glass)}
        {draw(f.ink)}
      </svg>
      {f.mark && (
        <svg viewBox={box} shapeRendering="crispEdges" className="today-ink today-mark" style={{ transformOrigin: `${MARK.x * c}px ${MARK.y * c}px` }}>
          {draw(f.mark)}
        </svg>
      )}
    </span>
  )
}

/** 설정 단추에 넣는 미리보기: 사진 없이 이모지로 */
export function TodayThumb({ kind, size = 0.75 }: { kind: TodayKind; size?: number }) {
  return <TodayFrame kind={kind} day="07-20" size={size} item={kind === 'media' ? { y: 1981, e: '🎵' } : { y: 1969, e: '🚀' }} />
}
