import { Capacitor } from '@capacitor/core'
import { TextToSpeech } from '@capacitor-community/text-to-speech'

/**
 * 발음 읽어 주기.
 * - 웹(PWA): 브라우저 음성 합성(Web Speech API)
 * - 안드로이드 앱: 폰의 TTS 엔진(플러그인)
 * 같은 폰 안에도 음성이 여럿이라, 자연스러운 음성(뉴럴·네트워크·구글 음성)을 먼저 고른다.
 * 설정 「발음 음성」에서 직접 골라 미리 들을 수 있다 (Settings.voiceName).
 */
export interface VoiceInfo {
  name: string
  lang: string
  /** 자연스러움 점수 (높을수록 자연스러움 — 이름으로 짐작) */
  score: number
}

export interface Speaker {
  available(): boolean
  speak(text: string, rate?: number): Promise<void>
  /** 한국어로 읽기 (듣기 모드에서 뜻 읽어 주기) */
  speakKo(text: string, rate?: number): Promise<void>
  stop(): void
  voices(): Promise<VoiceInfo[]>
  /** 이름이 없으면 가장 자연스러운 음성 */
  setVoice(name?: string): void
}

/** 이름으로 짐작하는 자연스러움: 뉴럴·네트워크·구글 음성이 기계음보다 훨씬 자연스럽다 */
export function voiceScore(v: { name: string; lang: string; localService?: boolean }): number {
  const n = v.name.toLowerCase()
  const lang = v.lang.toLowerCase().replace('_', '-')
  let s = 0
  if (/natural|neural|wavenet|studio|premium|enhanced|online/.test(n)) s += 4
  if (/network/.test(n)) s += 3
  if (/google/.test(n)) s += 2
  if (lang === 'en-us') s += 1.5
  else if (/^en-(gb|au|ca|ie|nz)/.test(lang)) s += 1
  if (v.localService === false) s += 1
  if (/compact|espeak|robot|novelty/.test(n)) s -= 3
  return s
}

const isEnglish = (lang: string) => lang.toLowerCase().replace('_', '-').startsWith('en')

class WebSpeaker implements Speaker {
  private voice: SpeechSynthesisVoice | null = null
  private wanted?: string

  constructor() {
    if (this.available()) {
      this.pickVoice()
      speechSynthesis.addEventListener?.('voiceschanged', () => this.pickVoice())
    }
  }

  available() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window
  }

  private list() {
    return speechSynthesis.getVoices().filter((v) => isEnglish(v.lang))
  }

  private pickVoice() {
    const voices = this.list()
    this.voice = (this.wanted && voices.find((v) => v.name === this.wanted)) || [...voices].sort((a, b) => voiceScore(b) - voiceScore(a))[0] || null
  }

  setVoice(name?: string) {
    this.wanted = name
    if (this.available()) this.pickVoice()
  }

  async voices() {
    if (!this.available()) return []
    // 처음엔 목록이 비어 있다가 늦게 채워지는 브라우저가 있다
    if (!speechSynthesis.getVoices().length) await new Promise((r) => setTimeout(r, 400))
    return this.list()
      .map((v) => ({ name: v.name, lang: v.lang, score: voiceScore(v) }))
      .sort((a, b) => b.score - a.score)
  }

  speak(text: string, rate = 0.9) {
    return new Promise<void>((resolve) => {
      if (!this.available()) return resolve()
      speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(text)
      u.lang = this.voice?.lang ?? 'en-US'
      if (this.voice) u.voice = this.voice
      u.rate = rate
      u.onend = () => resolve()
      u.onerror = () => resolve()
      speechSynthesis.speak(u)
    })
  }

  speakKo(text: string, rate = 1) {
    return new Promise<void>((resolve) => {
      if (!this.available()) return resolve()
      speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(text)
      u.lang = 'ko-KR'
      const ko = speechSynthesis
        .getVoices()
        .filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('ko'))
        .sort((a, b) => voiceScore(b) - voiceScore(a))[0]
      if (ko) u.voice = ko
      u.rate = rate
      u.onend = () => resolve()
      u.onerror = () => resolve()
      speechSynthesis.speak(u)
    })
  }

  stop() {
    if (this.available()) speechSynthesis.cancel()
  }
}

class NativeSpeaker implements Speaker {
  private wanted?: string
  private cache: { name: string; lang: string; index: number; score: number }[] | null = null

  available() {
    return true
  }

  private async all() {
    if (this.cache) return this.cache
    try {
      const { voices } = await TextToSpeech.getSupportedVoices()
      this.cache = voices
        .map((v, index) => ({ name: v.name, lang: v.lang, index, score: voiceScore(v) }))
        .filter((v) => isEnglish(v.lang))
    } catch {
      this.cache = []
    }
    return this.cache
  }

  setVoice(name?: string) {
    this.wanted = name
  }

  async voices() {
    return [...(await this.all())].sort((a, b) => b.score - a.score).map(({ name, lang, score }) => ({ name, lang, score }))
  }

  async speak(text: string, rate = 0.9) {
    try {
      const list = await this.all()
      const v = (this.wanted && list.find((x) => x.name === this.wanted)) || [...list].sort((a, b) => b.score - a.score)[0]
      await TextToSpeech.stop()
      await TextToSpeech.speak({ text, lang: v?.lang.replace('_', '-') ?? 'en-US', rate, pitch: 1, volume: 1, ...(v ? { voice: v.index } : {}) })
    } catch {
      // TTS 엔진이 없거나 영어 음성이 없으면 조용히 넘어간다
    }
  }

  async speakKo(text: string, rate = 1) {
    try {
      await TextToSpeech.stop()
      await TextToSpeech.speak({ text, lang: 'ko-KR', rate, pitch: 1, volume: 1 })
    } catch {
      // 한국어 음성이 없으면 건너뛴다
    }
  }

  stop() {
    void TextToSpeech.stop().catch(() => {})
  }
}

export const speaker: Speaker = Capacitor.isNativePlatform() ? new NativeSpeaker() : new WebSpeaker()
