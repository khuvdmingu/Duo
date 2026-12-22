import { aside, buzz, isMuted, synth, type Synth } from '@/lib/sfx'
import type { ToneKey } from './tones'

/*
 * 주접 채팅 효과음 (12/23 사용자 「효과음 좀 더 넣자」). 전부 코드로 만든 소리라 파일도 저작권도 없다.
 * 전에는 말투가 무엇이든, 맞히든 틀리든 큰 순간엔 같은 뿔피리였다 → 말투마다 맞힌 소리, 틀린 소리, 채팅 뜨는 소리를 나눈다.
 *
 * 지키는 것
 * - 유명한 효과음이나 메신저 알림음을 베끼지 않는다. 직접 지은 가락과 두드림만.
 * - 1.6초를 안 넘긴다. 단어 발음이 나오는 동안에는 작아진다 (sfx.ts 의 aside).
 * - 폰 스피커는 300Hz 아래를 거의 못 낸다 → 북, 징처럼 낮은 소리에는 위쪽 소리를 꼭 섞는다.
 * - 틀린 소리는 혼내지 않는다. 시끄러운 부저 대신 웃긴 소리.
 */
export interface HypeSound {
  name: string
  /** 언제 나는지 (들어보기 화면, 문서) */
  when: string
  /** 소리가 끝나는 때(초) */
  len: number
  play: (s: Synth) => void
}

const N = { C5: 523.25, E5: 659.25, G5: 783.99, C6: 1046.5, E6: 1318.51, G6: 1567.98 }

/** 북 한 번: 낮은 몸통 + 폰에서도 들리는 위쪽 울림 + 가죽 치는 소리 */
const drum = (s: Synth, at: number, vol = 1) => {
  s.sweep(170, 62, at, 0.24, 'sine', 0.2 * vol)
  s.sweep(520, 330, at, 0.12, 'triangle', 0.09 * vol)
  s.noise(at, 0.04, 0.05 * vol, 700)
}
const shutter = (s: Synth, at: number, vol = 1) => {
  s.noise(at, 0.018, 0.08 * vol, 3200)
  s.noise(at + 0.04, 0.026, 0.055 * vol, 1700)
}
const pop = (s: Synth, at: number, f: number, vol = 0.1) => s.sweep(f, f * 2.1, at, 0.07, 'sine', vol)
const coin = (s: Synth, at: number, f: number, vol = 0.035) => s.bell(f, at, 0.16, vol, [1, 1.51, 2.3])

/** 맞힌 큰 순간 (인방은 원래 뿔피리 sfx.airhorn 을 그대로 쓴다) */
export const BIG: Record<Exclude<ToneKey, 'live'>, HypeSound> = {
  mbti: {
    name: '단톡방 폭주',
    when: 'MBTI, 맞힌 큰 순간',
    len: 0.95,
    play: (s) => {
      ;[430, 520, 390, 610, 480, 700].forEach((f, i) => pop(s, i * 0.075, f, 0.06))
      s.tone(N.G5, 0.5, 0.14, 'sine', 0.075)
      s.tone(N.C6, 0.6, 0.32, 'sine', 0.075)
    },
  },
  fan: {
    name: '셔터 세례와 환호',
    when: '주접 팬, 맞힌 큰 순간',
    len: 1.3,
    play: (s) => {
      ;[0, 0.09, 0.16, 0.27, 0.33, 0.45, 0.52, 0.66].forEach((at, i) => shutter(s, at, i % 3 ? 1 : 1.4))
      s.swell(0.05, 1.2, 0.12, 1100, 1900, 0.9, 0.35)
      s.swell(0.12, 1.0, 0.06, 2400, 3100, 1.5, 0.3)
    },
  },
  soccer: {
    name: '관중 함성과 휘슬',
    when: '축구 중계, 맞힌 큰 순간',
    len: 1.55,
    play: (s) => {
      // 여럿의 「와아」: 사람 목소리가 모이는 세 높이를 겹친다
      s.swell(0, 1.5, 0.15, 560, 820, 1.4, 0.2)
      s.swell(0.03, 1.4, 0.13, 1000, 1250, 1.8, 0.28)
      s.swell(0.06, 1.3, 0.07, 2300, 2600, 1.8, 0.35)
      ;[0.12, 0.27, 0.45].forEach((at, i) => s.sweep(2150, 2200, at, i === 2 ? 0.42 : 0.1, 'square', 0.02, 70))
    },
  },
  court: {
    name: '징과 북',
    when: '사극, 맞힌 큰 순간',
    len: 1.6,
    play: (s) => {
      drum(s, 0, 0.45)
      drum(s, 0.16, 0.45)
      drum(s, 0.34, 0.6)
      // 징: 배음이 어긋난 쇠 울림. 치고 나서 살짝 부푼다
      s.bell(196, 0.34, 1.25, 0.055, [1, 1.52, 2.02, 2.71, 3.44, 4.6])
      s.swell(0.34, 1.0, 0.02, 900, 500, 2, 0.15)
    },
  },
  shopping: {
    name: '주문 전화 폭주',
    when: '홈쇼핑, 맞힌 큰 순간',
    len: 1.35,
    play: (s) => {
      // 따르르릉: 두 음이 빠르게 번갈아
      for (let i = 0; i < 12; i++) s.tone(i % 2 ? 1180 : 940, i * 0.042, 0.05, 'triangle', 0.075)
      ;[N.C6, N.E6, N.G6].forEach((f, i) => s.bell(f, 0.62 + i * 0.12, 0.45, 0.06, [1, 2, 3.01]))
    },
  },
}

/** 틀린 큰 순간 */
export const BAD: Record<ToneKey, HypeSound> = {
  live: {
    name: '뿅망치',
    when: '인방, 틀린 큰 순간',
    len: 0.55,
    play: (s) => {
      ;[0, 0.24].forEach((at, i) => {
        s.noise(at, 0.03, 0.06, 900)
        s.sweep(1250, 420, at, 0.08, 'square', 0.025)
        s.sweep(480, i ? 1500 : 1150, at + 0.08, 0.13, 'triangle', 0.065)
      })
    },
  },
  mbti: {
    name: '갑분싸 귀뚜라미',
    when: 'MBTI, 틀린 큰 순간',
    len: 1.3,
    play: (s) => {
      for (let c = 0; c < 3; c++) for (let p = 0; p < 4; p++) s.tone(4100 + p * 40, 0.05 + c * 0.42 + p * 0.045, 0.034, 'sine', 0.075)
    },
  },
  fan: {
    name: '심장 쿵쿵',
    when: '주접 팬, 틀린 큰 순간',
    len: 1.05,
    play: (s) => {
      ;[0, 0.17, 0.62, 0.79].forEach((at, i) => drum(s, at, i % 2 ? 0.45 : 0.7))
    },
  },
  soccer: {
    name: '골대 맞고 아아',
    when: '축구 중계, 틀린 큰 순간',
    len: 1.4,
    play: (s) => {
      s.bell(640, 0, 0.7, 0.06, [1, 2.76, 5.4])
      s.noise(0, 0.03, 0.07, 1500)
      // 아아: 함성이 아래로 가라앉는다
      s.swell(0.12, 1.25, 0.14, 1150, 480, 1.6, 0.2)
      s.swell(0.12, 1.1, 0.06, 2100, 1100, 1.6, 0.2)
    },
  },
  court: {
    name: '가야금 줄 풀림',
    when: '사극, 틀린 큰 순간',
    len: 1.2,
    play: (s) => {
      ;[[784, 0], [587, 0.15], [440, 0.3]].forEach(([f, at]) => s.pluck(f, at, 0.5, 0.08))
      s.sweep(440, 330, 0.52, 0.6, 'triangle', 0.06, 14)
    },
  },
  shopping: {
    name: '매진 안내 차임',
    when: '홈쇼핑, 틀린 큰 순간',
    len: 1.3,
    play: (s) => {
      ;[N.G5, N.E5, N.C5].forEach((f, i) => s.bell(f, i * 0.2, i === 2 ? 0.85 : 0.5, 0.055, [1, 2, 3.01]))
    },
  },
}

/** 채팅 한 줄이 뜰 때: 아주 작게 (인방은 원래 「톡」 sfx.chat) */
export const TICK: Record<Exclude<ToneKey, 'live'>, HypeSound> = {
  mbti: { name: '말풍선 뽁', when: 'MBTI, 채팅 한 줄', len: 0.1, play: (s) => pop(s, 0, 520 + Math.random() * 160, 0.016) },
  fan: { name: '셔터 찰칵', when: '주접 팬, 채팅 한 줄', len: 0.1, play: (s) => shutter(s, 0, 0.65) },
  soccer: { name: '손뼉 짝', when: '축구 중계, 채팅 한 줄', len: 0.08, play: (s) => { s.noise(0, 0.05, 0.045, 1100); s.noise(0.012, 0.03, 0.03, 2200) } },
  court: { name: '목탁 또각', when: '사극, 채팅 한 줄', len: 0.1, play: (s) => { s.sweep(980, 760, 0, 0.06, 'triangle', 0.02); s.noise(0, 0.012, 0.02, 1500) } },
  shopping: { name: '전화기 버튼', when: '홈쇼핑, 채팅 한 줄', len: 0.08, play: (s) => { const lo = [697, 770, 852][Math.floor(Math.random() * 3)]; s.tone(lo, 0, 0.06, 'sine', 0.03); s.tone(1336, 0, 0.06, 'sine', 0.025) } },
}

/** 말투와 상관없이 순간마다 */
export const CUE = {
  fast: { name: '슝', when: '3초 안에 맞힘 (셋에 하나)', len: 0.3, play: (s) => s.swell(0, 0.3, 0.13, 700, 4600, 1.6, 0.6) },
  comeback: {
    name: '칼 챙',
    when: '아까 틀린 단어를 맞힘 (복수 성공)',
    len: 0.75,
    play: (s) => {
      s.swell(0, 0.14, 0.07, 2500, 5200, 2, 0.8)
      s.bell(1760, 0.12, 0.6, 0.05, [1, 1.34, 1.87, 2.62])
      s.noise(0.12, 0.05, 0.06, 4000)
    },
  },
  betWin: {
    name: '동전 쏟아짐',
    when: '확신 걸고 맞힘',
    len: 0.95,
    play: (s) => [0, 0.06, 0.1, 0.17, 0.21, 0.29, 0.34, 0.43, 0.5, 0.6, 0.72].forEach((at, i) => coin(s, at, 1900 + ((i * 577) % 1300), 0.045)),
  },
  betLose: {
    name: '동전 또르르',
    when: '확신 걸고 틀림',
    len: 1.15,
    play: (s) => {
      // 떨어진 동전이 돌다가 눕는다: 간격이 점점 짧아진다
      let at = 0
      for (let i = 0, gap = 0.2; i < 12; i++, gap *= 0.8) {
        coin(s, at, 2300 - i * 45, 0.05 * (1 - i * 0.05))
        at += gap
      }
    },
  },
  stamp: { name: '도장 쿵', when: '도장 글씨가 찍힐 때', len: 0.2, play: (s) => { s.sweep(480, 200, 0, 0.14, 'triangle', 0.11); s.noise(0, 0.05, 0.06, 500) } },
  bot: { name: '로봇 삐빅', when: '🤖 가 말할 때', len: 0.18, play: (s) => { s.tone(1245, 0, 0.05, 'square', 0.022); s.tone(1661, 0.075, 0.08, 'square', 0.022) } },
  notice: { name: '알림 띵', when: '구독, 입장 알림 줄', len: 0.36, play: (s) => { s.bell(N.E6, 0, 0.34, 0.025, [1, 2, 3.01]) } },
} satisfies Record<string, HypeSound>
export type Cue = keyof typeof CUE

const run = (x: HypeSound) => {
  if (!isMuted()) aside(() => x.play(synth))
}
export const hypeSfx = {
  /** 큰 순간. 인방의 맞힘은 HypeChat 이 뿔피리를 낸다. 소리를 꺼도 진동은 남는다 */
  big(k: Exclude<ToneKey, 'live'>) {
    buzz([30, 40, 30, 40, 90])
    run(BIG[k])
  },
  bad(k: ToneKey) {
    buzz([24, 60, 40])
    run(BAD[k])
  },
  tick: (k: Exclude<ToneKey, 'live'>) => run(TICK[k]),
  cue: (k: Cue) => run(CUE[k]),
}
