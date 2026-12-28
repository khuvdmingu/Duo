import { announce } from './announce'
/*
 * 효과음 + 진동 (작은 성취감) — 소리 파일 없이 브라우저 오디오 합성(Web Audio)으로 만든다.
 * 학습 화면 위 「소리 끄기」를 켜면 효과음과 자동 발음이 모두 멈춘다 (발음 단추를 직접 누르면 들린다).
 * 「발음」 단추(카드 나올 때 발음 듣기, 12/11)는 소리가 켜져 있을 때 카드마다 발음을 같이 낼지 정한다 (components/AutoSpeak.tsx).
 */
let ctx: AudioContext | null = null
let muted = false
let autoSpeak = true
let sfxVolume = 1
let haptics = true
/** 효과음 크기 0~1 (설정) */
export function setSfxVolume(v: number) {
  sfxVolume = Math.max(0, Math.min(1, v))
}
/** 진동 켜기·끄기 (설정) */
export function setHaptics(on: boolean) {
  haptics = on
}
const listeners = new Set<(m: boolean) => void>()

export function isMuted() {
  return muted
}
export function setMuted(m: boolean) {
  muted = m
  listeners.forEach((f) => f(m))
}
/** 카드 나올 때 발음 듣기 설정값 (소리 끄기와 따로) */
export function autoSpeakSetting() {
  return autoSpeak
}
export function setAutoSpeak(on: boolean) {
  autoSpeak = on
}
/** 지금 카드에서 발음을 저절로 낼까: 「발음」 켬 + 소리 켬 */
export function autoSpeakOn() {
  return autoSpeak && !muted
}
export function onMuteChange(f: (m: boolean) => void) {
  listeners.add(f)
  return () => listeners.delete(f)
}

function ac(): AudioContext | null {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

/**
 * 곁소리 (12/23): 주접 채팅 효과음은 이 길로 나가고, 단어 발음이 나오는 동안 작아진다 (speech/tts.ts 가 hushAside 를 부른다).
 * 뜻 카드는 채점하자마자 다음 단어를 읽어서, 함성이나 징이 발음을 가릴 수 있다. 정답, 오답 소리는 그대로다.
 */
let side: GainNode | null = null
let onSide = false
let hushed = false
const HUSH = 0.2
/** 짤 효과음의 길 (12/28): 짤을 눌러 닫으면 남은 소리(길면 3초)를 여기서 끊는다. 다음 짤 소리가 시작되면 다시 연다 */
let memeBus: GainNode | null = null
let onMeme = false
function out(c: AudioContext): AudioNode {
  if (onMeme) {
    if (!memeBus) {
      memeBus = c.createGain()
      memeBus.connect(c.destination)
    }
    return memeBus
  }
  if (!onSide) return c.destination
  if (!side) {
    side = c.createGain()
    side.gain.value = hushed ? HUSH : 1
    side.connect(c.destination)
  }
  return side
}
/** 이 안에서 낸 소리는 곁소리가 된다 */
export function aside(f: () => void) {
  onSide = true
  try {
    f()
  } finally {
    onSide = false
  }
}
/** 곁소리를 줄이고 있는 쪽 (발음 'tts', 짤 'meme') */
const hushBy = new Set<string>()
/**
 * 발음이 시작되면 곁소리를 줄이고, 끝나면 되돌린다. 줄이는 쪽이 둘이라 누가 줄였는지 센다
 * (12/24 QA H2: 짤이 닫히며 발음 중에 소리를 되살리거나, 발음이 끝나며 짤 중에 되살렸다)
 */
export function hushAside(on: boolean, who: 'tts' | 'meme' = 'tts') {
  if (on) hushBy.add(who)
  else hushBy.delete(who)
  const h = hushBy.size > 0
  if (h === hushed) return
  hushed = h
  if (!ctx || !side) return
  side.gain.cancelScheduledValues(ctx.currentTime)
  side.gain.setTargetAtTime(h ? HUSH : 1, ctx.currentTime, h ? 0.03 : 0.15)
}

/** 음 하나: 부드럽게 올라갔다 사라지는 소리 */
function tone(freq: number, at: number, dur: number, type: OscillatorType = 'triangle', vol = 0.16) {
  const c = ac()
  if (!c) return
  const t = c.currentTime + at
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * sfxVolume), t + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(out(c))
  o.start(t)
  o.stop(t + dur + 0.02)
}

/** 주파수가 미끄러지는 음 (밈 효과음: 슬픈 트롬본·로켓·베이스 드롭) */
function sweep(f0: number, f1: number, at: number, dur: number, type: OscillatorType = 'sawtooth', vol = 0.08, wobble = 0) {
  const c = ac()
  if (!c) return
  const t = c.currentTime + at
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(f0, t)
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur)
  if (wobble) {
    // 떨림 (트롬본 비브라토)
    const lfo = c.createOscillator()
    const lg = c.createGain()
    lfo.frequency.value = 6
    lg.gain.value = wobble
    lfo.connect(lg).connect(o.frequency)
    lfo.start(t)
    lfo.stop(t + dur + 0.02)
  }
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * sfxVolume), t + 0.02)
  g.gain.setValueAtTime(Math.max(0.0002, vol * sfxVolume), t + dur * 0.75)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(out(c))
  o.start(t)
  o.stop(t + dur + 0.02)
}

/** 잡음 한 토막 (북·심벌): 높은음만 남겨 사라지게 */
let noiseBuf: AudioBuffer | null = null
function noiseBuffer(c: AudioContext): AudioBuffer {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  return noiseBuf
}
function noise(at: number, dur: number, vol = 0.05, hp = 2000) {
  const c = ac()
  if (!c) return
  const t = c.currentTime + at
  const src = c.createBufferSource()
  src.buffer = noiseBuffer(c)
  const f = c.createBiquadFilter()
  f.type = 'highpass'
  f.frequency.value = hp
  const g = c.createGain()
  g.gain.setValueAtTime(Math.max(0.0002, vol * sfxVolume), t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(f).connect(g).connect(out(c))
  src.start(t)
  src.stop(t + Math.min(1, dur) + 0.02)
}

/** 띠를 지나는 잡음: 부풀었다 가라앉는다 (함성, 바람 소리). 띠가 f0 에서 f1 로 움직이고, peak 는 가장 커지는 때(0~1) */
function swell(at: number, dur: number, vol: number, f0: number, f1 = f0, q = 1, peak = 0.3) {
  const c = ac()
  const buf = c && noiseBuffer(c)
  if (!c || !buf) return
  const t = c.currentTime + at
  const src = c.createBufferSource()
  src.buffer = buf
  src.loop = true
  const f = c.createBiquadFilter()
  f.type = 'bandpass'
  f.Q.value = q
  f.frequency.setValueAtTime(f0, t)
  f.frequency.exponentialRampToValueAtTime(f1, t + dur)
  const g = c.createGain()
  // 곧게 커져서 한동안 버티다 빠진다 (지수로만 줄이면 함성이 금방 꺼진다)
  const v = Math.max(0.0002, vol * sfxVolume)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(v, t + dur * peak)
  g.gain.linearRampToValueAtTime(v * 0.55, t + dur * (peak + (1 - peak) * 0.5))
  g.gain.linearRampToValueAtTime(0.0001, t + dur)
  src.connect(f).connect(g).connect(out(c))
  src.start(t, Math.random() * 0.5)
  src.stop(t + dur + 0.02)
}

/** 쇠 울림: 배음 비율(parts)마다 음 하나, 높은 배음일수록 작고 빨리 사라진다 (징, 종, 동전) */
function bell(freq: number, at: number, dur: number, vol: number, parts: readonly number[]) {
  parts.forEach((r, i) => tone(freq * r, at, dur / (1 + i * 0.35), 'sine', vol / (1 + i * 0.6)))
}

/** 줄 튕김: 배음이 빠르게 사라지는 소리 (가야금) */
function pluck(freq: number, at: number, dur: number, vol: number) {
  ;[1, 2, 3, 4, 5].forEach((r) => tone(freq * r, at, dur / r, r === 1 ? 'triangle' : 'sine', vol / (r * 1.5)))
}

/** 소리 재료: 주접 채팅 효과음(src/fun/hypeSfx.ts)이 쓴다. 소리 끄기는 부르는 쪽이 본다 */
export const synth = { tone, sweep, noise, swell, bell, pluck }
export type Synth = typeof synth

const vibrate = (p: number | number[]) => {
  if (!haptics) return
  try {
    navigator.vibrate?.(p)
  } catch {
    /* 진동이 없는 기기 */
  }
}
/** 소리 없이 짧게 떨기 (카드 넘김 · 확인 단추). 화면에서 navigator.vibrate 를 바로 부르면 설정 「진동」을 꺼도 떨린다 → 이 함수로 */
export const buzz = vibrate

// 음 이름 → 주파수
const N = { C5: 523.25, E5: 659.25, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98, G4: 392, E4: 329.63, C4: 261.63 }

export const sfx = {
  /** 설정에서 효과음 크기 들어 보기: 맞음 소리만 (소리 끄기·화면 읽기·진동과 상관없이, 12/24 QA T1) */
  preview() {
    tone(N.A5, 0, 0.12)
    tone(N.E6, 0.07, 0.18)
  },
  /** 맞음: 짧게 두 음 올라감 */
  correct() {
    // 화면 읽기에도 (12/19 접근성 A1): 소리를 꺼도 읽힌다
    announce('정답')
    vibrate(12)
    if (muted) return
    tone(N.A5, 0, 0.12)
    tone(N.E6, 0.07, 0.18)
  },
  /** 겨우 떠올림: 한 음 */
  hard() {
    // 화면 읽기에도 (12/19 접근성 A1): 소리를 꺼도 읽힌다
    announce('겨우 맞음')
    vibrate(10)
    if (muted) return
    tone(N.E5, 0, 0.16)
  },
  /** 틀림: 낮고 부드럽게 내려감 (혼내는 소리 말고) */
  wrong() {
    // 화면 읽기에도 (12/19 접근성 A1): 소리를 꺼도 읽힌다
    announce('오답')
    vibrate([24, 40, 24])
    if (muted) return
    tone(N.E4, 0, 0.16, 'sine', 0.14)
    tone(N.C4, 0.1, 0.22, 'sine', 0.12)
  },
  /** 연속 정답: 이어질수록 한 음씩 높게 */
  combo(n: number) {
    // 화면 읽기에도 (12/19 접근성 A1): 소리를 꺼도 읽힌다
    announce(`정답, ${n}연속`)
    vibrate([10, 30, 14])
    if (muted) return
    const scale = [N.C5, N.E5, N.G5, N.C6, N.E6, N.G6]
    const base = Math.min(scale.length - 3, Math.floor(n / 5))
    tone(scale[base], 0, 0.1)
    tone(scale[base + 1], 0.06, 0.1)
    tone(scale[base + 2], 0.12, 0.22)
  },
  /** 진행 막대 마디 (실험실 「진행 막대 미리 칠하기」, 5장마다): 맑은 두 음 */
  milestone() {
    vibrate(8)
    if (muted) return
    tone(N.C6, 0, 0.09, 'sine', 0.11)
    tone(N.G6, 0.07, 0.2, 'sine', 0.09)
  },
  /** 카드 뒤집기·팩 찢기 (실험실 「하루 팩 열기」) */
  flip(shiny = false) {
    vibrate(shiny ? [10, 30, 10] : 6)
    if (muted) return
    tone(N.E5, 0, 0.06, 'triangle', 0.08)
    tone(N.B5, 0.04, 0.1, 'triangle', 0.08)
    if (shiny) [N.E6, N.G6, N.C6 * 2].forEach((f, i) => tone(f, 0.12 + i * 0.07, 0.24, 'sine', 0.07))
  },
  tear() {
    vibrate([8, 20, 8, 20, 14])
    if (muted) return
    ;[N.G4, N.C5, N.E5, N.G5].forEach((f, i) => tone(f, i * 0.035, 0.08, 'sawtooth', 0.035))
  },
  /** 단계 시작 (새 바퀴·떠올리기) */
  stage() {
    if (muted) return
    tone(N.G5, 0, 0.1, 'sine', 0.1)
    tone(N.C6, 0.08, 0.16, 'sine', 0.1)
  },
  /** 한 판 끝: 짧은 팡파르 */
  done() {
    // 화면 읽기에도 (12/19 접근성 A1): 소리를 꺼도 읽힌다
    announce('한 판 끝')
    vibrate([20, 40, 20, 40, 60])
    if (muted) return
    ;[N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone(f, i * 0.09, 0.22))
    tone(N.E6, 0.38, 0.4)
  },
  /** 점수 세는 동안 똑딱 (12/9 결과 연출): 오를 땐 한 칸씩 높게, 내릴 땐 낮게. 아주 작게 */
  tick(i: number, up = true) {
    if (muted) return
    const scale = [N.C5, N.E5, N.G5, N.A5, N.C6, N.E6, N.G6]
    const k = Math.min(scale.length - 1, i)
    tone(up ? scale[k] : scale[scale.length - 1 - k] / 2, 0, 0.05, 'triangle', 0.045)
  },
  /** 점수가 올랐을 때: 빠른 올림 화음 + 반짝 (big 이면 한 번 더) */
  scoreUp(big = false) {
    vibrate(big ? [16, 40, 16, 40, 40] : [12, 30, 20])
    if (muted) return
    ;[N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone(f, i * 0.06, 0.18))
    tone(N.E6, 0.26, 0.3, 'sine', 0.1)
    if (big) [N.G6, N.C6 * 2].forEach((f, i) => tone(f, 0.38 + i * 0.07, 0.3, 'sine', 0.07))
  },
  /** 그대로: 같은 음 두 번 (다져지는 느낌) */
  steady() {
    vibrate(10)
    if (muted) return
    tone(N.G5, 0, 0.12, 'sine', 0.11)
    tone(N.G5, 0.14, 0.2, 'sine', 0.09)
  },
  /** 점수가 내렸을 때: 살짝 내려갔다가 다시 올라가는 소리 (괜찮아요, 혼내는 소리 말고) */
  scoreDown() {
    vibrate([18, 50, 12])
    if (muted) return
    tone(N.E5, 0, 0.16, 'sine', 0.11)
    tone(N.C5, 0.12, 0.2, 'sine', 0.1)
    tone(N.E5, 0.4, 0.14, 'sine', 0.08)
    tone(N.G5, 0.5, 0.26, 'sine', 0.08)
  },
  /** 주접 채팅 한 줄 (도파민 모드 「주접 채팅」, 12/13): 아주 작은 톡 */
  chat() {
    if (muted) return
    tone(N.E6 * (0.94 + Math.random() * 0.12), 0, 0.04, 'sine', 0.035)
  },
  /** 주접 채팅 큰 폭발: 뿔피리 빠-빠-빠아 (톱니파 두 겹) */
  airhorn() {
    vibrate([30, 40, 30, 40, 90])
    if (muted) return
    ;[0, 0.15, 0.3].forEach((at, i) => {
      const dur = i === 2 ? 0.45 : 0.11
      tone(466.16, at, dur, 'sawtooth', 0.045)
      tone(470.5, at, dur, 'sawtooth', 0.035)
      tone(233.08, at, dur, 'square', 0.02)
    })
  },
  /**
   * 후원 알림 짧은 곡 (12/13, 직접 지은 가락): 띠링 → 올림 아르페지오 → (클수록) 화음·반짝·북 굴림·심벌.
   * tier 1 = 소액(~1초), 2 = 중간(~1.6초), 3 = 큰 후원(~2.4초)
   */
  donate(tier: 1 | 2 | 3 = 1) {
    vibrate(tier === 3 ? [20, 40, 20, 40, 20, 40, 120] : tier === 2 ? [16, 40, 16, 40, 60] : [12, 30, 30])
    if (muted) return
    // 띠링
    tone(N.B5, 0, 0.07, 'square', 0.045)
    tone(N.E6, 0.07, 0.34, 'square', 0.045)
    // 올림 아르페지오 (도미솔도)
    ;[N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone(f, 0.22 + i * 0.07, 0.14, 'triangle', 0.12))
    if (tier === 1) {
      tone(N.E6, 0.52, 0.4, 'sine', 0.08)
      return
    }
    // 화음 한 방 + 반짝반짝
    ;[N.C6, N.E6, N.G6].forEach((f) => tone(f, 0.52, 0.55, 'triangle', 0.07))
    tone(N.C4, 0.52, 0.3, 'square', 0.04)
    ;[2093, 2637, 3136, 2349, 2794, 3520].forEach((f, i) => tone(f, 0.6 + i * 0.06, 0.12, 'sine', 0.035))
    if (tier === 2) return
    // 큰 후원: 베이스 걷기 + 북 굴림 → 심벌 + 마무리 화음
    ;[[N.C4 / 2, 0], [N.G4 / 2, 0.26], [N.C4 / 2, 0.52]].forEach(([f, at]) => tone(f, at, 0.2, 'square', 0.045))
    for (let i = 0; i < 12; i++) noise(0.95 + i * 0.05, 0.05, 0.02 + i * 0.004, 1200)
    noise(1.58, 0.7, 0.07, 5000)
    ;[N.C5, N.E5, N.G5, N.C6].forEach((f) => tone(f, 1.58, 0.8, 'sawtooth', 0.025))
    ;[N.C5, N.E5, N.G5, N.C6].forEach((f) => tone(f, 1.58, 0.85, 'triangle', 0.06))
    tone(N.C4 / 2, 1.58, 0.6, 'square', 0.05)
  },
  /**
   * 밈 짤 모드 효과음 (12/13, 직접 지은 소리 — 유명 효과음을 베끼지 않는다)
   * dun 두둥 · drop 베이스 드롭 · clap 박수갈채 · trombone 슬픈 트롬본 · whistle 로켓 휘파람 · disco 디스코 한 마디
   */
  /** 나던 짤 효과음을 끊는다 (짤을 닫을 때만) */
  memeStop() {
    if (!ctx || !memeBus) return
    memeBus.gain.cancelScheduledValues(ctx.currentTime)
    memeBus.gain.setTargetAtTime(0, ctx.currentTime, 0.03)
  },
  meme(kind: 'dun' | 'drop' | 'clap' | 'trombone' | 'whistle' | 'disco' | 'charge' | 'goal' | 'fanfare' | 'slip') {
    // 터지는 때는 그림(src/fun/memeScenes.ts)과 맞춘다
    vibrate(kind === 'dun' ? [40, 60, 80] : kind === 'trombone' ? [20, 80, 20, 80, 60] : kind === 'charge' ? [12, 60, 12, 60, 12, 540, 120] : kind === 'slip' ? [16, 900, 90] : [16, 40, 16])
    if (muted) return
    // 이 함수 안에서 잡는 소리는 모두 짤의 길로 나간다 (소리는 이 호출 안에서 다 예약된다)
    onMeme = true
    queueMicrotask(() => (onMeme = false))
    if (ctx && memeBus) {
      memeBus.gain.cancelScheduledValues(ctx.currentTime)
      memeBus.gain.setValueAtTime(1, ctx.currentTime)
    }
    if (kind === 'dun') {
      // 낮은 두 번 찍기 + 쿵
      ;[0, 0.32].forEach((at, i) => {
        tone(i ? 87.31 : 98, at, i ? 0.9 : 0.26, 'sawtooth', 0.07)
        tone(i ? 174.61 : 196, at, i ? 0.9 : 0.26, 'square', 0.03)
        noise(at, 0.25, 0.06, 150)
      })
    } else if (kind === 'drop') {
      sweep(220, 45, 0, 0.7, 'sine', 0.22)
      for (let i = 0; i < 6; i++) noise(0.7 + i * 0.12, 0.05, 0.035, 6000)
      tone(55, 0.7, 0.5, 'square', 0.05)
    } else if (kind === 'clap') {
      // 박수: 잡음 조각을 흩뿌린다
      for (let i = 0; i < 26; i++) noise(i * 0.045 + Math.random() * 0.03, 0.04 + Math.random() * 0.03, 0.03 + Math.random() * 0.03, 900 + Math.random() * 800)
      ;[N.C5, N.E5, N.G5].forEach((f, i) => tone(f, 0.1 + i * 0.08, 0.2, 'triangle', 0.06))
      // 폭죽 두 번째 (1.45초)와 다시 커지는 박수
      noise(1.45, 0.3, 0.07, 400)
      for (let i = 0; i < 24; i++) noise(1.5 + i * 0.05 + Math.random() * 0.03, 0.05, 0.03 + Math.random() * 0.025, 900 + Math.random() * 800)
    } else if (kind === 'trombone') {
      // 네 음이 내려가며 마지막은 길게 떨림 (직접 지은 가락)
      ;[[311.13, 0], [293.66, 0.42], [277.18, 0.84]].forEach(([f, at]) => sweep(f, f * 0.97, at, 0.38, 'sawtooth', 0.06))
      sweep(261.63, 246.94, 1.26, 1.1, 'sawtooth', 0.06, 7)
    } else if (kind === 'whistle') {
      sweep(400, 2400, 0, 0.9, 'sine', 0.08)
      ;[2637, 3136, 3520].forEach((f, i) => tone(f, 0.9 + i * 0.07, 0.15, 'sine', 0.04))
      noise(0, 0.9, 0.02, 3000)
    } else if (kind === 'charge') {
      // 기 모으기: 낮게 떨다 솟구침 → 0.72초 폭발 → 전기 소리
      sweep(60, 420, 0, 0.72, 'sawtooth', 0.07, 14)
      noise(0.1, 0.62, 0.03, 800)
      sweep(320, 32, 0.72, 0.9, 'sine', 0.24)
      noise(0.72, 0.7, 0.09, 200)
      ;[N.C5, N.G5, N.C6].forEach((f) => tone(f, 0.76, 0.9, 'square', 0.025))
      for (let i = 0; i < 5; i++) noise(1.3 + i * 0.24, 0.06, 0.035, 5000)
    } else if (kind === 'goal') {
      // 달려오는 발소리 → 0.52초 뻥 → 0.88초 그물과 함성, 휘슬
      for (let i = 0; i < 5; i++) noise(0.05 + i * 0.09, 0.03, 0.025, 500)
      sweep(190, 50, 0.52, 0.16, 'sine', 0.26)
      noise(0.52, 0.06, 0.07, 1500)
      noise(0.88, 0.16, 0.05, 3500)
      for (let i = 0; i < 9; i++) noise(0.92 + i * 0.17, 0.45, 0.045 - i * 0.003, 500 + (i % 3) * 200)
      ;[0, 0.16, 0.34].forEach((at, i) => sweep(2100, 2150, 1.1 + at, i === 2 ? 0.5 : 0.11, 'square', 0.018, 60))
    } else if (kind === 'fanfare') {
      // 나팔 (직접 지은 가락): 걸어오는 동안 짧게 셋, 0.95초 왕관이 앉을 때 화음
      ;[[N.G4, 0.12, 0.12], [N.G4, 0.3, 0.12], [N.C5, 0.48, 0.34]].forEach(([f, at, d]) => {
        tone(f, at, d, 'sawtooth', 0.045)
        tone(f * 1.5, at, d, 'square', 0.02)
      })
      ;[N.C5, N.E5, N.G5, N.C6].forEach((f) => tone(f, 0.95, 1.1, 'sawtooth', 0.03))
      noise(0.95, 0.7, 0.05, 5000)
      ;[N.C6, N.E6, N.G6].forEach((f, i) => tone(f, 1.3 + i * 0.1, 0.4, 'triangle', 0.05))
    } else if (kind === 'slip') {
      // 콧노래 두 음 → 0.34초 삐끗, 위로 쭉 → 0.95초 철퍼덕 → 새소리 → 2초 뿅
      tone(N.E5, 0.02, 0.12, 'sine', 0.05)
      tone(N.G5, 0.17, 0.12, 'sine', 0.05)
      sweep(500, 1900, 0.34, 0.3, 'triangle', 0.09)
      sweep(1900, 260, 0.64, 0.31, 'triangle', 0.09)
      sweep(140, 40, 0.95, 0.3, 'sine', 0.26)
      noise(0.95, 0.25, 0.09, 300)
      for (let i = 0; i < 5; i++) sweep(2300, 2900, 1.15 + i * 0.16, 0.08, 'sine', 0.025)
      sweep(300, 900, 2.0, 0.14, 'sine', 0.1)
    } else {
      // 디스코 두 마디 반: 쿵·칫·베이스 (장면이 0.3초 박자로 3초 동안 춤춘다)
      for (let b = 0; b < 9; b++) {
        sweep(150, 50, b * 0.3, 0.14, 'sine', 0.2)
        noise(b * 0.3 + 0.15, 0.05, 0.03, 7000)
        tone([N.C4 / 2, N.C4 / 2, N.G4 / 2, N.C4 / 2][b % 4], b * 0.3 + 0.15, 0.12, 'square', 0.04)
      }
      ;[N.C6, N.E6, N.G6].forEach((f, i) => tone(f, 1.5 + i * 0.05, 0.3, 'triangle', 0.05))
      tone(N.E6, 2.7, 0.3, 'triangle', 0.06)
    }
  },
  /** 승급·목표 달성 */
  levelUp() {
    // 화면 읽기에도 (12/19 접근성 A1): 소리를 꺼도 읽힌다
    announce('목표 달성')
    vibrate([30, 50, 30, 50, 120])
    if (muted) return
    ;[N.G4, N.C5, N.E5, N.G5, N.C6, N.E6].forEach((f, i) => tone(f, i * 0.08, 0.26))
    tone(N.G6, 0.5, 0.5)
  },
}
