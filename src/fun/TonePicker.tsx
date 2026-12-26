import { Check } from 'lucide-react'
import type { Settings } from '@/data/types'
import { cn } from '@/lib/utils'
import './fine/fine.css'
import { fineMotion } from './lab'
import { SwitchMark } from '@/components/ui/switch'
import { FaceSprite } from './FaceSprite'
import { type Face, type Mood } from './emote'
import { sfx } from '@/lib/sfx'
import { announce } from '@/lib/announce'
import { hypeSfx } from './hypeSfx'
import { TONES, toggleTone, tonesOf } from './tones'

const SAMPLE: [Face, Mood][] = [
  [{ kind: 'cat' }, 'laugh'],
  [{ kind: 'mushroom' }, 'wow'],
  [{ kind: 'bob' }, 'cheer'],
  [{ kind: 'toast' }, 'cry'],
  [{ kind: 'robot' }, 'load'],
]

/** 설정 → 도파민 모드 → 주접 채팅 → 말투 (12/22). 여러 개 고르면 반응마다 섞여 나오고, 하나는 늘 남는다 */
interface Props {
  value: Settings['hypeTones']
  onChange: (v: NonNullable<Settings['hypeTones']>) => void
  /** 줄 앞 픽셀 프로필을 보여 줄지 */
  face: boolean
  onFace: (v: boolean) => void
}
export function TonePicker({ value, onChange, face, onFace }: Props) {
  const on = tonesOf(value).map((t) => t.key)
  return (
    <div role="group" aria-label="채팅 말투" className="flex flex-col gap-2 rounded-xl bg-muted/40 p-3">
      <span className="text-note font-semibold">채팅 말투</span>
      <p className="text-cap leading-5 break-keep text-muted-foreground">여러 개 고르면 반응마다 섞여 나와요. 하나는 켜 두어야 해요. 고를 때 그 말투의 효과음이 들려요.</p>
      {TONES.map((t) => {
        const sel = on.includes(t.key)
        // 하나는 남겨야 해서 끌 수 없다 (12/24 QA H10: 눌리는 것처럼 보이고 아무 일도 없었다)
        const last = sel && on.length === 1
        return (
          <button
            key={t.key}
            role="checkbox"
            aria-checked={sel}
            aria-disabled={last || undefined}
            onClick={() => {
              // 마지막 하나는 끄지 못한다: 소리 대신 까닭을 알린다 (Y4)
              if (last) return announce('말투는 하나는 남겨 둬야 해요')
              onChange(toggleTone(value, t.key))
              // 고르면 그 말투의 소리를 들려준다
              if (sel) return
              if (t.key === 'live') sfx.airhorn()
              else hypeSfx.big(t.key)
            }}
            className={cn('flex items-center gap-3 rounded-lg border bg-card px-3 py-2 text-left', sel && 'border-primary bg-primary/10', last && 'opacity-80')}
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-note font-semibold">
                {t.emoji} {t.title}
              </span>
              <span className="text-cap leading-5 break-keep text-muted-foreground">맞힘: {t.sample[0]}</span>
              <span className="text-cap leading-5 break-keep text-muted-foreground">틀림: {t.sample[1]}</span>
            </span>
            <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full border', sel ? 'border-primary bg-primary text-primary-foreground' : 'text-transparent')} aria-hidden>
              <Check className={cn('size-4', sel && fineMotion() && 'fx-check')} />
            </span>
          </button>
        )
      })}
      <button role="switch" aria-checked={face} onClick={() => onFace(!face)} className="mt-1 flex items-center justify-between gap-3 text-left">
        <span className="flex min-w-0 flex-col gap-1">
          <span className="text-note font-semibold">프로필 보이기</span>
          <span className="text-cap leading-5 break-keep text-muted-foreground">시청자마다 픽셀 캐릭터가 붙고, 하는 말에 따라 표정이 바뀌어요.</span>
          <span className={cn('flex gap-2', !face && 'opacity-40')}>
            {SAMPLE.map(([f, m]) => (
              <FaceSprite key={f.kind} face={f} mood={m} />
            ))}
          </span>
        </span>
        <SwitchMark on={face} />
      </button>
    </div>
  )
}
