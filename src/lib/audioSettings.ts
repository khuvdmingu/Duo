import type { Settings } from '@/data/types'
import { setNatural, speaker } from '@/speech/tts'
import { bgmConfigure } from '@/lib/bgm'
import { setVoiceGender } from '@/speech/natural'
import { setAutoSpeak, setHaptics, setMuted, setSfxVolume } from '@/lib/sfx'

/** 소리·발음·진동 설정을 한 번에 적용 (앱 시작 · 설정 저장 때) */
export function applyAudioSettings(s: Settings) {
  speaker.configure({ accent: s.accent ?? 'us', volume: s.voiceVolume ?? 1 })
  speaker.setVoice(s.voiceName)
  setNatural(s.naturalVoice !== false)
  setVoiceGender(s.voiceGender ?? 'mix')
  bgmConfigure({ mode: s.bgm ?? 'auto', volume: s.bgmVolume ?? 0.3, muted: !!s.muted, skip: s.bgmSkip ?? [], pick: s.bgmPick ?? [], steady: !!s.bgmSteady })
  setMuted(!!s.muted)
  setAutoSpeak(s.autoSpeak !== false)
  setSfxVolume(s.sfxVolume ?? 1)
  setHaptics(s.haptics !== false)
}
