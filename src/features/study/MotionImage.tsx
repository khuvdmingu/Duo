import { cn } from '@/lib/utils'
import motionDefs from '../../../data/lexicon/motions.json'

/*
 * 단어 그림 + 움직임 (data/lexicon/motions.json 의 틀)
 * - 기본: 아주 느리게 다가가는 줌 (모든 그림)
 * - whole: 그림 전체를 움직인다 (wave·expand·shrink·shake·drop·pulse·pan)
 * - overlay: 그림 위에 움직이는 표시를 얹는다 (rise·fall·spin·merge·split·ripple·glow)
 * 기기의 "움직임 줄이기" 설정이면 모두 멈춘다 (index.css 의 prefers-reduced-motion)
 */
const KIND = Object.fromEntries(motionDefs.presets.map((p) => [p.key, p.kind])) as Record<string, 'whole' | 'overlay'>

export function MotionImage({ src, motion }: { src: string; motion?: string }) {
  const kind = motion ? KIND[motion] : undefined
  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border bg-card">
      <img
        src={import.meta.env.BASE_URL + src}
        alt=""
        loading="lazy"
        draggable={false}
        className={cn('h-full w-full object-cover motion-kb', kind === 'whole' && `motion-${motion}`)}
      />
      {kind === 'overlay' && <Overlay motion={motion!} />}
    </div>
  )
}

/** 그림 오른쪽 위에 얹는 작은 움직임 표시 (호박색, 반투명) */
function Overlay({ motion }: { motion: string }) {
  const stroke = 'var(--warning)'
  const common = { fill: 'none', stroke, strokeWidth: 6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return (
    <svg viewBox="0 0 100 100" className={cn('pointer-events-none absolute top-3 right-3 size-16 opacity-90 drop-shadow', `overlay-${motion}`)} aria-hidden>
      {motion === 'rise' && <path {...common} d="M20 80 L50 45 L62 58 L82 30 M66 30 H82 V46" />}
      {motion === 'fall' && <path {...common} d="M20 25 L50 60 L62 47 L82 75 M66 75 H82 V59" />}
      {motion === 'spin' && <path {...common} d="M78 50 A28 28 0 1 1 64 26 M64 12 V28 H80" />}
      {motion === 'merge' && <path {...common} d="M10 50 H40 M30 40 L40 50 L30 60 M90 50 H60 M70 40 L60 50 L70 60" />}
      {motion === 'split' && <path {...common} d="M42 50 H12 M22 40 L12 50 L22 60 M58 50 H88 M78 40 L88 50 L78 60" />}
      {motion === 'ripple' && (
        <g {...common} strokeWidth={4}>
          <circle cx="50" cy="50" r="10" className="ripple-ring" />
          <circle cx="50" cy="50" r="10" className="ripple-ring ripple-2" />
          <circle cx="50" cy="50" r="10" className="ripple-ring ripple-3" />
        </g>
      )}
      {motion === 'glow' && <circle cx="50" cy="50" r="22" fill={stroke} className="glow-dot" />}
    </svg>
  )
}
