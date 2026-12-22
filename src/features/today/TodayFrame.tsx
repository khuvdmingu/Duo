import { useEffect, useState } from 'react'
import type { TodayItem, TodayKind } from './todayData'
import { STAMP_HOLE, STAMP_PATHS, STAMP_ROWS, TV_HOLE, TV_PATHS, TV_ROWS, YEAR_AT, YEAR_INK, cellPx, yearPixels } from './framePixels'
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
  const c = cellPx(window.devicePixelRatio || 1)
  const [rows, hole, ink] = kind === 'media' ? [TV_ROWS, TV_HOLE, TV_PATHS] : [STAMP_ROWS, STAMP_HOLE, STAMP_PATHS]
  const [cols, lines] = [rows[0].length, rows.length]
  const year = kind === 'history' ? yearPixels(item.y) : null
  return (
    <span aria-hidden className="today-frame" style={{ width: cols * c, height: lines * c }}>
      <span className="today-hole" style={{ left: hole.x * c, top: hole.y * c, width: hole.w * c, height: hole.h * c }}>
        <span className="grid size-full place-items-center text-[2rem] leading-none">{item.e}</span>
        {url && state !== 'bad' && <img src={url} alt="" loading="eager" decoding="async" referrerPolicy="no-referrer" onLoad={() => setState('ok')} onError={() => setState('bad')} className={state === 'ok' ? 'today-pic today-pic-on' : 'today-pic'} />}
      </span>
      <svg viewBox={`0 0 ${cols} ${lines}`} shapeRendering="crispEdges" className="today-ink">
        {kind === 'media' && (
          <>
            {/* 안으로 들어간 화면: 왼쪽 위 테두리가 드리운 그늘 한 칸, 유리에 비친 빛은 계단으로 */}
            <path fill="#000" opacity="0.35" d="M4 3h22v1h-22zM3 4h1v15h-1z" />
            <path fill="#fff" opacity="0.3" d="M7 5h3v1h-3zM6 6h3v1h-3zM5 7h3v1h-3zM5 8h2v1h-2z" />
          </>
        )}
        {ink.map((p) => (
          <path key={p.fill} fill={p.fill} d={p.d} />
        ))}
        {year && <path fill={YEAR_INK} d={year.d} transform={`translate(${YEAR_AT.right - year.w} ${YEAR_AT.y})`} />}
      </svg>
    </span>
  )
}
