import { useState } from 'react'
import { MessageCircle, RotateCcw } from 'lucide-react'
import type { Settings } from '@/data/types'
import { lines } from '@/components/Lines'
import { cn } from '@/lib/utils'
import { SwitchMark } from '@/components/ui/switch'
import { ClawdActor, Coach, resetCoach, useCoach, type CoachStep } from './Coach'
import { COACH } from './coachScripts'
import { LAB_ITEMS, type LabKey } from './lab'
import { MemeDemo } from './MemePop'
import { MyMemes } from './MyMemes'
import { TonePicker } from './TonePicker'

/*
 * 설정 → 도파민 모드 (12/8).
 * 고민: 「공부용」과 「재미용」을 나눌까, 엮을까 → 엮는다.
 * 따로 노는 게임 모드는 공부와 떨어져서 재미가 식으면 같이 버려지기 쉽다. 그래서 장치 모두
 * 평소 학습 흐름 안에서 돌고, 항목마다 「재미」와 「공부 효과」를 나란히 보여 준다.
 */
/** 인사하는 클라드 (12/22): 다 켜면 신난 몸짓을 돌아가며 */
const PARTY_MOVES = ['fire', 'tumble', 'dance', 'sparkle', 'juggle', 'confetti', 'spin', 'trophy', 'clap'] as const
const CALM_MOVES = ['card', 'wave', 'idea', 'wink'] as const

export function LabSection({ s, update }: { s: Settings; update: (p: Partial<Settings>) => void }) {
  const [intro, closeIntro] = useCoach('lab-intro', true)
  const [demo, setDemo] = useState<CoachStep[] | null>(null)
  const [reset, setReset] = useState(false)
  const onCount = LAB_ITEMS.filter((x) => s.lab?.[x.key]).length
  const all = onCount === LAB_ITEMS.length
  const setAll = (v: boolean) => update({ lab: Object.fromEntries(LAB_ITEMS.map((x) => [x.key, v])) as Settings['lab'] })
  const demoOf = (k: LabKey) => (k === 'pack' ? [...COACH.pack, ...COACH['pack-level']] : COACH[k]).map((st) => ({ ...st, target: undefined }))

  return (
    <div className="flex flex-col gap-4">
      {/* 클라드 인사 */}
      <div className="flex items-end gap-3 rounded-2xl border bg-card px-4 pt-3 pb-4">
        <ClawdActor move={all ? PARTY_MOVES : CALM_MOVES} px={5} className="shrink-0" />
        <p className="pb-1 text-note leading-6 break-keep">
          {lines(`공부를 게임처럼 만드는 장치 ${LAB_ITEMS.length}개예요. 전부 공부랑 엮여 있어서, 놀다 보면 외워져요.`)}
        </p>
      </div>

      {/* 한꺼번에 켜기 */}
      <button
        data-coach="lab-master"
        role="switch"
        aria-checked={all}
        onClick={() => setAll(!all)}
        className={cn('flex items-center justify-between gap-4 rounded-2xl border-2 px-4 py-4 text-left transition-colors', all ? 'border-warning bg-warning/10' : 'border-border')}
      >
        <span className="flex flex-col gap-0.5">
          <span className="text-md font-bold">⚡ 도파민 모드 한꺼번에 켜기</span>
          <span className="text-meta text-muted-foreground">{onCount ? `${onCount}/${LAB_ITEMS.length}개 켜짐` : '모두 꺼짐, 꺼도 기록은 그대로예요'}</span>
        </span>
        <SwitchMark on={all} />
      </button>

      {/* 움직임: 촘촘하게 | 간단하게 (12/25) */}
      <div role="radiogroup" aria-label="움직임" className="flex flex-col gap-3 rounded-2xl border px-4 py-3">
        <span className="flex flex-col gap-1">
          <span className="text-body font-semibold">움직임</span>
          <span className="text-meta leading-5 break-keep text-muted-foreground">{lines('장면이 촘촘하게 이어져요. 폰이 버벅이거나 정신없으면 간단하게로 바꿔요. 폰에서 애니메이션 줄이기를 켜면 저절로 간단해져요.')}</span>
        </span>
        <span data-slot="segmented" className="grid grid-cols-2 gap-2">
          {([[undefined, '촘촘하게'], ['simple', '간단하게']] as const).map(([v, name]) => {
            const sel = s.labMotion === v
            return (
              <button key={name} type="button" role="radio" aria-checked={sel} onClick={() => update({ labMotion: v })} className={cn('min-h-12 rounded-md border px-3 text-note font-semibold', sel ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}>
                {name}
              </button>
            )
          })}
        </span>
      </div>

      {/* 하나씩 */}
      <div className="flex flex-col gap-3">
        {LAB_ITEMS.map((x) => {
          const on = !!s.lab?.[x.key]
          return (
            <div key={x.key} className={cn('flex flex-col gap-2 rounded-2xl border px-4 py-3', on && 'border-primary/50')}>
              <button className="flex min-h-11 items-center justify-between gap-4 text-left" role="switch" aria-checked={on} onClick={() => update({ lab: { ...s.lab, [x.key]: !on } })}>
                <span className="text-body font-semibold">
                  {x.emoji} {x.title}
                </span>
                <SwitchMark on={on} />
              </button>
              <p className="text-meta leading-5 break-keep">
                <span className="mr-1 font-semibold text-primary">🎮 재미</span>
                {x.fun}
              </p>
              <p className="text-meta leading-5 break-keep text-muted-foreground">
                <span className="mr-1 font-semibold text-foreground">📚 공부</span>
                {x.study}
              </p>
              <button className="tap-44 flex items-center gap-1.5 self-start text-meta font-semibold text-primary" onClick={() => setDemo(demoOf(x.key))}>
                <MessageCircle className="size-4" aria-hidden /> 클라드 설명 보기
              </button>
              {/* 밈 짤을 켜면 내 짤 넣기 */}
              {x.key === 'meme' && on && <MemeDemo />}
              {x.key === 'meme' && on && <MyMemes />}
              {/* 주접 채팅을 켜면 말투 고르기 */}
              {x.key === 'hype' && on && <TonePicker value={s.hypeTones} onChange={(hypeTones) => update({ hypeTones })} face={s.hypeFace !== false} onFace={(hypeFace) => update({ hypeFace })} />}
            </div>
          )
        })}
      </div>

      <button
        className="tap-44 flex items-center gap-1.5 self-start text-meta text-muted-foreground"
        onClick={async () => {
          await resetCoach()
          setReset(true)
        }}
      >
        <RotateCcw className="size-4" aria-hidden />
        {reset ? '다시 볼게요! 기능을 만나면 클라드가 또 알려 줘요' : '클라드 튜토리얼 처음부터 다시 보기'}
      </button>

      {intro && <Coach steps={COACH['lab-intro']} onDone={closeIntro} />}
      {demo && <Coach steps={demo} onDone={() => setDemo(null)} />}
    </div>
  )
}
