import { useEffect, useState } from 'react'
import type { TodayItem, TodayKind } from './todayData'
import { COLS, ROWS, STAMP_PATHS, TV_PATHS, yearPixels } from './framePixels'
import './today.css'

/**
 * 그날의 사진이 들어가는 작은 픽셀 틀. 방송과 미디어는 텔레비전, 역사적 사건은 우표(모양은 framePixels.ts).
 * 사진은 선명하게 두고 틀만 칸으로 그려 위에 얹는다.
 * 사진이 없거나 인터넷이 끊겨 못 받으면 이모지를 보인다
 */
export function TodayFrame({ kind, item }: { kind: TodayKind; item: TodayItem }) {
  const [state, setState] = useState<'wait' | 'ok' | 'bad'>('wait')
  const url = item.img?.u
  useEffect(() => setState('wait'), [url])
  const year = kind === 'history' ? yearPixels(item.y) : null
  return (
    <span aria-hidden className={kind === 'media' ? 'today-frame today-tv' : 'today-frame today-stamp'}>
      <span className="today-hole">
        <span className="grid size-full place-items-center text-[2rem] leading-none">{item.e}</span>
        {url && state !== 'bad' && <img src={url} alt="" loading="eager" decoding="async" referrerPolicy="no-referrer" onLoad={() => setState('ok')} onError={() => setState('bad')} className={state === 'ok' ? 'today-pic today-pic-on' : 'today-pic'} />}
      </span>
      <svg viewBox={`0 0 ${COLS} ${ROWS}`} shapeRendering="crispEdges" className="today-ink">
        {(kind === 'media' ? TV_PATHS : STAMP_PATHS).map((p) => (
          <path key={p.fill} fill={p.fill} d={p.d} />
        ))}
        {/* 화면에 비친 빛: 계단으로 */}
        {kind === 'media' && <path fill="#fff" opacity="0.3" d="M5 4h3v1h-3zM4 5h3v1h-3zM4 6h2v1h-2zM4 7h1v1h-1z" />}
      </svg>
      {year && (
        <svg viewBox={`-1 -1 ${year.w + 2} 7`} width={(year.w + 2) * 2} height={14} shapeRendering="crispEdges" className="today-year">
          <path fill="#fff" d={year.d} />
        </svg>
      )}
    </span>
  )
}
