import { announce } from './announce'
import { buzz, isMuted, synth, type Synth } from './sfx'

/*
 * 순간 효과음 (12/25): 평소 학습 흐름에서 소리가 비어 있던 순간을 채운다. 전부 코드로 만든 소리라 파일도 저작권도 없다.
 * 지키는 것은 주접 채팅 효과음(src/fun/hypeSfx.ts)과 같다
 * - 유명한 효과음이나 알림음을 베끼지 않는다. 직접 지은 가락과 숨소리만.
 * - 1.6초를 안 넘긴다. 폰 스피커에서 들리게 300Hz 위 소리를 섞는다.
 * - 혼내지 않는다. 재촉하지 않는다 (그래서 기다리는 순간에는 소리를 넣지 않았다).
 * 여기에 하나 더: 공부를 끊지 않게 작고 짧게. 카드마다 나는 소리(넘김)는 들릴 듯 말 듯하게.
 * 「소리 끄기」를 켜면 모두 멈춘다. 화면 읽기 문장(say)과 진동(buzz)은 소리를 꺼도 남는다 (sfx.ts 의 정답, 오답과 같게).
 */
export interface FeelSound {
  name: string
  /** 언제 나는지 (고르기 화면, 문서) */
  when: string
  /** 소리가 끝나는 때(초) */
  len: number
  play: (s: Synth) => void
  /** 소리를 꺼도 화면 읽기에 읽히는 말 */
  say?: string
  /** 같이 가는 진동 */
  buzz?: number | number[]
}

const N = { C5: 523.25, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.51, G6: 1567.98 }
/** 맑은 종 (배음 셋) */
const chime = (s: Synth, f: number, at: number, dur: number, vol: number) => s.bell(f, at, dur, vol, [1, 2, 3.01])

export const FEEL = {
  turn: {
    name: '종이 스윽',
    when: '카드를 넘길 때 (밀거나 단추로 넘김)',
    len: 0.13,
    play: (s) => {
      // 종이가 스치는 소리: 띠가 위로 올라가는 잡음 한 줄기와 끝의 작은 톡
      s.swell(0, 0.11, 0.032, 1500, 3900, 1.2, 0.35)
      s.noise(0.095, 0.02, 0.016, 5200)
    },
  },
  relief: {
    name: '휴, 통과',
    when: '겨우 맞혔을 때 (철자는 틀렸지만 뜻은 알았거나, 한참 걸려 맞힘)',
    len: 0.66,
    say: '겨우 맞음',
    buzz: 10,
    play: (s) => {
      // 후 하고 내쉬는 숨(내려가는 바람) 뒤에, 정답보다 낮고 둥근 두 음
      s.swell(0, 0.34, 0.05, 1500, 620, 0.8, 0.2)
      s.tone(N.E5, 0.26, 0.14, 'sine', 0.11)
      s.tone(N.G5, 0.37, 0.28, 'sine', 0.1)
    },
  },
  regain: {
    name: '되찾은 한 음',
    when: '판 끝 「한 번 더」에서 아까 틀린 것을 맞혔을 때',
    len: 0.56,
    buzz: 10,
    play: (s) => {
      // 짧은 꾸밈음 둘이 올라가 맑은 종 하나에 닿는다
      s.tone(N.E5, 0, 0.07, 'triangle', 0.1)
      s.tone(N.A5, 0.06, 0.09, 'triangle', 0.1)
      chime(s, N.E6, 0.14, 0.42, 0.04)
    },
  },
  goal: {
    name: '오늘 몫 끝',
    when: '오늘 첫 판을 끝냈을 때 (한 판 끝 팡파르 대신)',
    // 끝 화면이 1.1초 뒤부터 점수를 세며 똑딱거린다 (ScoreReveal compact). 그 전에 끝낸다
    len: 1.08,
    say: '한 판 끝, 오늘 몫을 채웠어요',
    buzz: [20, 40, 20, 40, 60],
    play: (s) => {
      // 솔 도 미로 올라가 화음에 앉고, 위에서 반짝임이 흩어진다
      s.tone(N.G5, 0, 0.1, 'triangle', 0.13)
      s.tone(N.C6, 0.09, 0.1, 'triangle', 0.13)
      s.tone(N.E6, 0.18, 0.16, 'triangle', 0.13)
      ;[N.C6, N.E6, N.G6].forEach((f) => chime(s, f, 0.34, 0.72, 0.04))
      s.tone(N.C5, 0.34, 0.45, 'sine', 0.08)
      ;[2093, 2637, 3136, 3520, 4186].forEach((f, i) => s.tone(f, 0.5 + i * 0.07, 0.1, 'sine', 0.03))
    },
  },
  back: {
    name: '다녀왔어요',
    when: '나흘 넘게 쉬다 홈을 열었을 때 한 번',
    len: 1.0,
    // 진동은 없다: 화면을 누르기 전이라 브라우저가 막고, 앱을 열자마자 울리는 것도 어색하다
    play: (s) => {
      // 문 여는 종 두 번과, 반기며 올라가는 대답
      chime(s, N.E6, 0, 0.5, 0.04)
      chime(s, N.C6, 0.2, 0.6, 0.04)
      s.tone(N.G5, 0.52, 0.12, 'sine', 0.075)
      s.tone(N.C6, 0.63, 0.34, 'sine', 0.075)
    },
  },
  poke: {
    name: '콕',
    when: '홈에서 친구를 손가락으로 눌렀을 때',
    len: 0.1,
    play: (s) => {
      // 물방울 같은 뽁 하나. 누를 때마다 높이가 조금씩 다르다
      const f = 620 * (0.92 + Math.random() * 0.2)
      s.sweep(f, f * 1.9, 0, 0.08, 'sine', 0.07)
    },
  },
  wrap: {
    name: '한숨 돌리기',
    when: '채점 없는 연습 한 판이 끝났는데 많이 틀렸을 때',
    len: 0.62,
    say: '연습 끝',
    buzz: 15,
    play: (s) => {
      // 나무라지 않게: 낮은 두 음이 올라가 부드럽게 앉는다
      s.tone(N.G5 / 2, 0, 0.16, 'sine', 0.09)
      s.tone(N.C5, 0.13, 0.2, 'sine', 0.09)
      s.tone(N.E5, 0.26, 0.34, 'sine', 0.07)
    },
  },
  letter: {
    name: '편지 열기',
    when: '못 본 업데이트 소식을 처음 열 때 (봉투 뚜껑이 넘어가고 편지가 올라옴)',
    len: 1.1,
    play: (s) => {
      // 뚜껑이 넘어가는 종이 소리(0.3초), 편지가 스치며 올라오는 소리(0.62초), 끝에 맑은 한 음
      s.swell(0.3, 0.16, 0.035, 1300, 3200, 1.1, 0.4)
      s.swell(0.62, 0.2, 0.03, 1800, 4200, 1.1, 0.5)
      chime(s, N.E6, 0.78, 0.3, 0.03)
    },
  },
  land: {
    name: '불씨 도착',
    when: '오늘 몫을 채우고 홈에 돌아와, 고리에서 나온 불씨가 연속 기록에 닿을 때',
    len: 0.42,
    buzz: 10,
    play: (s) => {
      chime(s, N.C6, 0, 0.3, 0.035)
      chime(s, N.G6, 0.08, 0.32, 0.03)
    },
  },
} satisfies Record<string, FeelSound>
export type FeelCue = keyof typeof FEEL

export const feelSfx = {
  cue(k: FeelCue) {
    const x: FeelSound = FEEL[k]
    if (x.say) announce(x.say)
    if (x.buzz) buzz(x.buzz)
    if (!isMuted()) x.play(synth)
  },
}
