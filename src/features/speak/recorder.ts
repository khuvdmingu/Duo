/*
 * 마이크 녹음과 받아쓰기 (12/24). 녹음은 메모리에만 두고 저장하지 않는다.
 * 받아쓰기는 브라우저의 Web Speech 를 쓴다. 크롬은 목소리를 구글 서버로 보내므로 켠 사람만 쓴다.
 * 안드로이드 WebView 에는 대개 없다 → recognizeSupported() 가 false 면 녹음과 견주어 듣기만 한다.
 */
export type MicError = 'denied' | 'none' | 'unsupported' | 'busy'

interface Rec {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
const recCtor = (): (new () => Rec) | undefined => {
  const w = globalThis as unknown as Record<string, new () => Rec>
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}
export const recognizeSupported = () => !!recCtor()

export interface Take {
  url: string
  /** 받아쓴 글. null = 안 켰거나 못 받아씀 */
  heard: string | null
}
export interface Recording {
  stop(): Promise<Take>
  /** 버리고 마이크를 놓는다 */
  cancel(): void
}

export async function startRecording(o: { recognize: boolean }): Promise<Recording> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw 'unsupported' satisfies MicError
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  } catch (e) {
    const name = (e as DOMException)?.name
    throw (name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' ? 'none' : 'busy') satisfies MicError
  }
  const release = () => stream.getTracks().forEach((t) => t.stop())
  let mr: MediaRecorder
  const parts: Blob[] = []
  try {
    mr = new MediaRecorder(stream)
    mr.ondataavailable = (e) => e.data.size && parts.push(e.data)
    mr.start()
  } catch {
    release()
    throw 'unsupported' satisfies MicError
  }

  let text = ''
  let failed = false
  let rec: Rec | null = null
  let ended: Promise<void> = Promise.resolve()
  const Ctor = o.recognize ? recCtor() : undefined
  if (Ctor) {
    try {
      const r = new Ctor()
      r.lang = 'en-US'
      r.continuous = true
      r.interimResults = true
      r.onresult = (e) => {
        text = Array.from(e.results, (x) => x[0].transcript).join(' ')
      }
      ended = new Promise((done) => {
        r.onerror = () => {
          failed = true
          done()
        }
        r.onend = () => done()
      })
      r.start()
      rec = r
    } catch {
      rec = null
    }
  }

  return {
    async stop() {
      const blob = new Promise<Blob>((done) => {
        const make = () => done(new Blob(parts, { type: mr.mimeType || 'audio/webm' }))
        if (mr.state === 'inactive') return make()
        mr.onstop = make
        mr.stop()
      })
      const b = await blob
      release()
      if (rec) {
        try {
          rec.stop()
        } catch {
          /* 이미 끝남 */
        }
        // 마지막 낱말이 늦게 온다. 서버가 답이 없으면 3초만 기다린다
        await Promise.race([ended, new Promise((r) => setTimeout(r, 3000))])
      }
      return { url: URL.createObjectURL(b), heard: rec && !(failed && !text) && text.trim() ? text.trim() : null }
    },
    cancel() {
      if (mr.state !== 'inactive') mr.stop()
      release()
      try {
        rec?.abort()
      } catch {
        /* 이미 끝남 */
      }
    },
  }
}
