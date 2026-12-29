import { Capacitor } from '@capacitor/core'
import { TextToSpeech } from '@capacitor-community/text-to-speech'
import { naturalKoUrls, naturalUrls, playNatural, stopNatural } from './natural'
import { spokenText } from './voiceFix'
import { bgmDuck } from '@/lib/bgm'
import { hushAside } from '@/lib/sfx'

/** 읽는 동안 배경음악과 주접 채팅 효과음을 줄인다 */
const duck = (on: boolean) => {
  bgmDuck(on)
  hushAside(on)
}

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
  /** 표제어는 voiceText(word) 를 넘긴다: 품사에 맞는 소리를 고른다 (voiceFix.ts) */
  speak(text: string, rate?: number): Promise<void>
  /** 한국어로 읽기 (듣기 모드에서 뜻 읽어 주기) */
  speakKo(text: string, rate?: number): Promise<void>
  stop(): void
  voices(): Promise<VoiceInfo[]>
  /** 이름이 없으면 가장 자연스러운 음성 */
  setVoice(name?: string): void
  /** 자동으로 고를 때 억양(미국식·영국식)과 음성 크기 */
  configure(o: { accent?: Accent; volume?: number }): void
}

export type Accent = 'us' | 'gb' | 'any'
let accent: Accent = 'us'
let volume = 1
/** 발음 음량 (귀 훈련이 미리 만든 음성을 같은 음량으로 틀 때, 12/13) */
export const speechVolume = () => volume
/** 고른 억양이면 점수를 크게 올린다 */
const accentBonus = (lang: string) => {
  const l = lang.toLowerCase().replace('_', '-')
  if (accent === 'us') return l === 'en-us' ? 3 : 0
  if (accent === 'gb') return l === 'en-gb' ? 3 : 0
  return 0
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
    this.voice = (this.wanted && voices.find((v) => v.name === this.wanted)) || [...voices].sort((a, b) => voiceScore(b) + accentBonus(b.lang) - voiceScore(a) - accentBonus(a.lang))[0] || null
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
      u.volume = volume
      u.onend = () => resolve()
      u.onerror = () => resolve()
      speechSynthesis.speak(u)
    })
  }

  configure(o: { accent?: Accent; volume?: number }) {
    if (o.accent) accent = o.accent
    if (o.volume !== undefined) volume = o.volume
    if (this.available()) this.pickVoice()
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
      u.volume = volume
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
      const list = voices.map((v, index) => ({ name: v.name, lang: v.lang, index, score: voiceScore(v) })).filter((v) => isEnglish(v.lang))
      // 빈 목록은 쥐지 않는다: 음성 엔진이 켜지는 중이면 비어 있다가 채워진다 (12/28 Duet Q4)
      if (list.length) this.cache = list
      return list
    } catch {
      return []
    }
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
      const v = (this.wanted && list.find((x) => x.name === this.wanted)) || [...list].sort((a, b) => b.score + accentBonus(b.lang) - a.score - accentBonus(a.lang))[0]
      await TextToSpeech.stop()
      await TextToSpeech.speak({ text, lang: v?.lang.replace('_', '-') ?? (accent === 'gb' ? 'en-GB' : 'en-US'), rate, pitch: 1, volume, ...(v ? { voice: v.index } : {}) })
    } catch {
      // TTS 엔진이 없거나 영어 음성이 없으면 조용히 넘어간다
    }
  }

  async speakKo(text: string, rate = 1) {
    try {
      await TextToSpeech.stop()
      await TextToSpeech.speak({ text, lang: 'ko-KR', rate, pitch: 1, volume })
    } catch {
      // 한국어 음성이 없으면 건너뛴다
    }
  }

  configure(o: { accent?: Accent; volume?: number }) {
    if (o.accent) accent = o.accent
    if (o.volume !== undefined) volume = o.volume
  }

  stop() {
    void TextToSpeech.stop().catch(() => {})
  }
}

const base: Speaker = Capacitor.isNativePlatform() ? new NativeSpeaker() : new WebSpeaker()

/** 자연스러운 발음(Kokoro 로 미리 만든 음성)을 쓸지. 설정 「자연스러운 발음」 (영국식을 고르면 폰 음성) */
let natural = true
export function setNatural(on: boolean) {
  natural = on
}

/**
 * 지금 읽는 발음의 번호 (12/14 S4): 발음 A 도중에 B 를 틀면 A 가 끝나며 배경음악을 다시 키워, B 를 읽는 중에 음악이 커졌다
 * → 가장 마지막에 시작한 발음만 배경음악을 되돌린다
 */
let speakGen = 0

/** 미리 만든 음성이 있으면 그걸, 없으면 폰 음성으로 */
export const speaker: Speaker = {
  available: () => true,
  async speak(text: string, rate = 0.9) {
    const me = ++speakGen
    // Q2: await 사이에 stop() 이나 다른 발음이 오면 나는 더 소리를 내지 않는다
    const live = () => me === speakGen
    duck(true)
    try {
      // 앞에서 틀던 미리 만든 음성을 멈춘다 (목록에 없는 글을 폰 음성으로 읽을 때 겹쳤다)
      stopNatural()
      if (natural && accent !== 'gb') {
        base.stop()
        // 받아 둔 파일 → 인터넷(Pages) 순으로, 다 안 되면 폰 음성
        const urls = await naturalUrls(text)
        for (const url of urls) {
          if (!live()) return
          if (await playNatural(url, rate, volume)) return
        }
      }
      if (!live()) return
      return await base.speak(spokenText(text), rate)
    } finally {
      if (live()) duck(false)
    }
  },
  // 12/9: 한국어 뜻도 미리 만든 AI 음성(Supertonic F3) 먼저, 없으면 폰 음성. rate 1 = 보통 (playNatural 은 0.9 가 보통)
  async speakKo(text: string, rate = 1) {
    const me = ++speakGen
    const live = () => me === speakGen // Q2: speak 와 같은 세대 확인
    duck(true)
    try {
      stopNatural()
      if (natural) {
        base.stop()
        const urls = await naturalKoUrls(text)
        for (const url of urls) {
          if (!live()) return
          if (await playNatural(url, rate * 0.9, volume)) return
        }
      }
      if (!live()) return
      return await base.speakKo(text, rate)
    } finally {
      if (live()) duck(false)
    }
  },
  stop() {
    speakGen++
    stopNatural()
    base.stop()
    duck(false)
  },
  voices: () => base.voices(),
  setVoice: (name) => base.setVoice(name),
  configure: (o) => base.configure(o),
}
