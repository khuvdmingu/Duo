import { useEffect, useState } from 'react'
import { AudioLines } from 'lucide-react'
import type { Settings } from '@/data/types'
import { getKV, setKV } from '@/db/db'
import { autoSpeakSetting, autoSpeakOn, setAutoSpeak } from '@/lib/sfx'
import { speaker } from '@/speech/tts'
import { cn } from '@/lib/utils'

/*
 * 카드가 나올 때 발음 같이 듣기 (12/11 사용자: 「복습·거르기 할 때 카드 글자랑 소리 같이, 윗줄에서 켜고 끄게」)
 * - 아는 단어 거르기는 윗줄 단추(AutoSpeakToggle), 학습은 윗줄 「문제 모양」 메뉴 안 줄(AutoSpeakMenuItem) — 학습 윗줄은
 *   가운데 친구와 겹쳐서 메뉴 안에 둔다. Settings.autoSpeak (기본 켬)
 * - 「소리 끄기」면 이 단추와 상관없이 안 난다 (autoSpeakOn)
 * - 철자·듣기 카드와 어휘량 재기(가짜 단어 섞임)에는 쓰지 않는다: 답이나 가짜가 드러난다
 */
function useAutoSpeak() {
  const [on, set] = useState(autoSpeakSetting())
  const toggle = async () => {
    const v = !on
    set(v)
    setAutoSpeak(v)
    const cur = await getKV<Partial<Settings>>('settings', {})
    await setKV('settings', { ...cur, autoSpeak: v })
  }
  return [on, toggle] as const
}

export function AutoSpeakToggle() {
  const [on, toggle] = useAutoSpeak()
  return (
    <button
      type="button"
      onClick={() => void toggle()}
      aria-pressed={on}
      aria-label={on ? '카드 나올 때 발음 듣기: 켬 (누르면 끔)' : '카드 나올 때 발음 듣기: 끔 (누르면 켬)'}
      className={cn('tap-44 flex h-8 items-center gap-1 rounded-full border px-2.5 text-cap font-semibold', on ? 'border-primary text-primary' : 'text-muted-foreground')}
    >
      <AudioLines className="size-3.5" aria-hidden />
      <span className={cn(!on && 'line-through')}>발음</span>
    </button>
  )
}

/** 학습 윗줄 「문제 모양」 메뉴 안의 켜고 끄기 줄 */
export function AutoSpeakMenuItem() {
  const [on, toggle] = useAutoSpeak()
  return (
    <>
      {/* 나눔선은 단추와 따로 둔다: 둥근 단추에 border-t 를 주면 선이 모서리를 따라 휜다 */}
      <div role="separator" className="mx-2 my-1 h-px bg-border" />
      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={on}
        onClick={() => void toggle()}
        className="flex items-center justify-between gap-3 rounded-md px-2 py-2 text-left active:bg-muted"
      >
        <span className="flex flex-col gap-0.5">
          <span className="flex items-center gap-1.5 text-sm font-semibold">
            <AudioLines className="size-4 text-primary" aria-hidden /> 카드 나올 때 발음 듣기
          </span>
          <span className="text-cap leading-4 text-muted-foreground">단어 카드가 뜨면 발음도 같이 나와요. 철자, 듣기 카드는 빼요.</span>
        </span>
        <span className={cn('relative h-6 w-10 shrink-0 rounded-full transition-colors', on ? 'bg-primary' : 'bg-muted')} aria-hidden>
          <span className={cn('absolute top-0.5 size-5 rounded-full bg-background shadow transition-all', on ? 'left-[18px]' : 'left-0.5')} />
        </span>
      </button>
    </>
  )
}

/** 붙을 때 한 번 발음 (key 를 카드마다 바꿔 붙이면 카드마다 난다) */
export function SpeakOnShow({ text, rate }: { text: string; rate?: number }) {
  useEffect(() => {
    if (autoSpeakOn()) void speaker.speak(text, rate)
  }, [text]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
