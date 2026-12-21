import { useEffect, useState } from 'react'
import type { TodayItem, TodayKind } from './todayData'
import './today.css'

/**
 * 그날의 사진이 들어가는 작은 틀. 방송과 미디어는 안테나 달린 텔레비전, 역사적 사건은 우표.
 * 사진이 없거나 인터넷이 끊겨 못 받으면 이모지를 보인다
 */
export function TodayFrame({ kind, item }: { kind: TodayKind; item: TodayItem }) {
  const [state, setState] = useState<'wait' | 'ok' | 'bad'>('wait')
  const url = item.img?.u
  useEffect(() => setState('wait'), [url])
  const picture = (
    <>
      <span aria-hidden className="grid size-full place-items-center text-[2rem] leading-none">
        {item.e}
      </span>
      {url && state !== 'bad' && <img src={url} alt="" loading="eager" decoding="async" referrerPolicy="no-referrer" onLoad={() => setState('ok')} onError={() => setState('bad')} className={state === 'ok' ? 'today-pic today-pic-on' : 'today-pic'} />}
    </>
  )
  if (kind === 'media')
    return (
      <span aria-hidden className="today-tv">
        <span className="today-tv-screen">{picture}</span>
        <span className="today-tv-side">
          <i />
          <i />
          <b />
        </span>
      </span>
    )
  return (
    <span aria-hidden className="today-stamp">
      <span className="today-stamp-in">{picture}</span>
      <span className="today-stamp-year">{item.y}</span>
    </span>
  )
}
