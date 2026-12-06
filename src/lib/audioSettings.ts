import type { Settings } from '@/data/types'
import { speaker } from '@/speech/tts'
import { setHaptics, setMuted, setSfxVolume } from '@/lib/sfx'

/** 소리·발음·진동 설정을 한 번에 적용 (앱 시작 · 설정 저장 때) */
export function applyAudioSettings(s: Settings) {
  speaker.configure({ accent: s.accent ?? 'us', volume: s.voiceVolume ?? 1 })
  speaker.setVoice(s.voiceName)
  setMuted(!!s.muted)
  setSfxVolume(s.sfxVolume ?? 1)
  setHaptics(s.haptics !== false)
}
