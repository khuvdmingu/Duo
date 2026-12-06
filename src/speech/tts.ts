/**
 * 발음 읽어 주기. 지금은 브라우저 음성 합성(Web Speech API)을 쓴다.
 * 안드로이드 앱(Capacitor)으로 감쌀 때는 WebView 에 speechSynthesis 가 없을 수 있으니
 * 이 인터페이스에 맞춰 네이티브 TTS 플러그인 구현으로 바꿔 끼운다.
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

export const speaker: Speaker = new WebSpeaker()
