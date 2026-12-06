import { Capacitor } from '@capacitor/core'
import { TextToSpeech } from '@capacitor-community/text-to-speech'

/**
 * 발음 읽어 주기.
 * - 웹(PWA): 브라우저 음성 합성(Web Speech API)
 * - 안드로이드 앱: WebView 에는 음성 합성이 없을 수 있어 폰의 TTS 엔진(플러그인)을 쓴다
 */
export interface Speaker {
  available(): boolean
  speak(text: string, rate?: number): Promise<void>
  stop(): void
}

class WebSpeaker implements Speaker {
  private voice: SpeechSynthesisVoice | null = null

  constructor() {
    if (this.available()) {
      this.pickVoice()
      speechSynthesis.addEventListener?.('voiceschanged', () => this.pickVoice())
    }
  }

  available() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window
  }

  private pickVoice() {
    const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'))
    const prefer = ['en-us', 'en-gb']
    this.voice =
      voices.find((v) => /google/i.test(v.name) && v.lang.toLowerCase() === 'en-us') ??
      voices.find((v) => prefer.includes(v.lang.toLowerCase())) ??
      voices[0] ??
      null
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

  stop() {
    if (this.available()) speechSynthesis.cancel()
  }
}

class NativeSpeaker implements Speaker {
  available() {
    return true
  }

  async speak(text: string, rate = 0.9) {
    try {
      await TextToSpeech.stop()
      await TextToSpeech.speak({ text, lang: 'en-US', rate, pitch: 1, volume: 1 })
    } catch {
      // TTS 엔진이 없거나 영어 음성이 없으면 조용히 넘어간다
    }
  }

  stop() {
    void TextToSpeech.stop().catch(() => {})
  }
}

export const speaker: Speaker = Capacitor.isNativePlatform() ? new NativeSpeaker() : new WebSpeaker()
