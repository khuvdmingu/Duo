import type { HypeLine } from './hype'
import type { ToneKey } from './tones'

/*
 * 주접 채팅 픽셀 프로필 (12/22 사용자 「댓글에 프로필도 넣자, 캐릭터, 스타일은 픽셀로」 「바탕은 없어도 될 것 같아」).
 * 가만히 있는 사진이 아니라 방송 채팅의 이모트처럼: 바탕 없이 캐릭터만 있고, 자기가 친 말에 맞춰 표정이 바뀐다.
 * 한 칸 = 2px, 14×14 칸(28px, 채팅 한 줄 높이). 몸과 소품을 칠하면 바깥 테두리는 저절로 두른다. 그림 파일은 없다.
 */
export const CELLS = 14
export const FRAMES = 6

export const MOODS = ['idle', 'laugh', 'wow', 'love', 'cry', 'smug', 'cheer', 'cool', 'sleep', 'load'] as const
export type Mood = (typeof MOODS)[number]

type RGB = string
type Span = readonly [y: number, x0: number, x1: number]
interface Kind {
  /** [몸, 무늬, 포인트] 색 벌들 */
  pals: readonly (readonly [RGB, RGB, RGB])[]
  body: readonly Span[]
  mark?: readonly Span[]
  spot?: readonly Span[]
  /** 눈 줄, 입 줄 */
  eye?: number
  mouth?: number
  ink?: RGB
  beak?: boolean
}
/** 왼쪽 절반만 적으면 오른쪽은 거울로 (13 - x) */
const mir = (...xs: Span[]): Span[] => xs.flatMap(([y, a, b]) => [[y, a, b], [y, 13 - b, 13 - a]] as Span[])
const HEAD: Span[] = [[4, 3, 10], [5, 2, 11], [6, 1, 12], [7, 1, 12], [8, 1, 12], [9, 1, 12], [10, 2, 11], [11, 3, 10]]

const KINDS = {
  cat: { pals: [['#f2a154', '#c9742c', '#ffd9b0'], ['#8d93a6', '#666c80', '#d9dce6'], ['#fff1dc', '#e3b685', '#ff9bb3']], body: [...HEAD, ...mir([2, 2, 2], [3, 2, 3], [4, 2, 4])], mark: [[4, 6, 7], [5, 6, 7], ...mir([8, 1, 1])], spot: mir([3, 2, 2]) },
  bear: { pals: [['#a8744a', '#7d5130', '#ecc9a0'], ['#f4f1ea', '#cfc8bb', '#ffc2cf'], ['#5d4637', '#43312a', '#c9a27e']], body: [...HEAD, ...mir([2, 2, 2], [3, 1, 3], [4, 1, 3])], spot: [...mir([3, 2, 2]), [8, 5, 8], [9, 5, 8], [10, 5, 8]] },
  bunny: { pals: [['#fbf4f6', '#dccfd6', '#ff9fb8'], ['#c9b29a', '#a48a70', '#ffc3cf']], body: [...HEAD, ...mir([1, 3, 4], [2, 3, 4], [3, 3, 4])], spot: [...mir([2, 4, 4], [3, 4, 4]), ...mir([8, 2, 2])] },
  dog: { pals: [['#f0d2a0', '#a86f3c', '#fff3dc'], ['#f7f7f7', '#3d3a44', '#ffffff']], body: [...HEAD, ...mir([5, 0, 1], [6, 0, 1])], mark: mir([5, 0, 2], [6, 0, 1], [7, 0, 1], [8, 0, 1]), spot: [[8, 5, 8], [9, 5, 8], [10, 5, 8]] },
  frog: { pals: [['#7cc95a', '#55a038', '#c9f0a8']], body: [...HEAD, ...mir([2, 2, 4], [3, 2, 5])], spot: [[10, 4, 9], [11, 4, 9]], eye: 4, mouth: 8 },
  chick: { pals: [['#ffd84d', '#e8b12c', '#ff9a3c']], body: [...HEAD, [2, 7, 7], [3, 6, 7]], mark: mir([8, 1, 1], [9, 1, 1]), beak: true },
  penguin: { pals: [['#3f5377', '#2c3b58', '#ffb03c']], body: [...HEAD, [3, 5, 8]], spot: [], mark: [], beak: true },
  mushroom: { pals: [['#e8504f', '#fff4e3', '#fff4e3'], ['#9a7be0', '#fff4e3', '#fff4e3']], body: [[2, 4, 9], [3, 2, 11], [4, 1, 12], [5, 1, 12], [6, 1, 12], [7, 3, 10], [8, 3, 10], [9, 3, 10], [10, 3, 10], [11, 4, 9]], mark: [[7, 3, 10], [8, 3, 10], [9, 3, 10], [10, 3, 10], [11, 4, 9], [3, 5, 6], [4, 5, 6], [5, 2, 3], [4, 9, 10], [5, 9, 10]], eye: 8, mouth: 10 },
  ghost: { pals: [['#f3f0ff', '#cfc6f5', '#ffb7d2'], ['#cfe9ff', '#9ccaf0', '#ffb7d2']], body: [[2, 5, 8], [3, 3, 10], [4, 2, 11], [5, 2, 11], [6, 1, 12], [7, 1, 12], [8, 1, 12], [9, 1, 12], [10, 1, 12], [11, 1, 2], [11, 5, 6], [11, 9, 10]], spot: mir([8, 2, 2]) },
  rice: { pals: [['#fdfaf2', '#2f3b34', '#ffc2c2']], body: [[2, 6, 7], [3, 5, 8], [4, 4, 9], [5, 3, 10], [6, 3, 10], [7, 2, 11], [8, 2, 11], [9, 1, 12], [10, 1, 12], [11, 2, 11]], mark: [[10, 4, 9], [11, 4, 9]], spot: mir([8, 3, 3]), mouth: 8 },
  tofu: { pals: [['#fffaf0', '#e6dcc6', '#ffb9b3']], body: [3, 4, 5, 6, 7, 8, 9, 10, 11].map((y) => [y, 2, 11] as Span), mark: [[11, 2, 11], [3, 11, 11], [4, 11, 11]], spot: mir([8, 3, 3]) },
  toast: { pals: [['#b8763a', '#ffe2ac', '#ff9d84']], body: [[3, 2, 5], [3, 8, 11], [4, 1, 12], [5, 1, 12], [6, 1, 12], [7, 2, 11], [8, 2, 11], [9, 2, 11], [10, 2, 11], [11, 2, 11]], mark: [[4, 3, 10], [5, 2, 11], [6, 3, 10], [7, 3, 10], [8, 3, 10], [9, 3, 10], [10, 3, 10]], spot: mir([8, 3, 3]) },
  clawd: { pals: [['#d97757', '#b85c3e', '#ffb199']], body: [[3, 2, 11], [4, 2, 11], [5, 2, 11], [6, 0, 13], [7, 0, 13], [8, 2, 11], [9, 2, 11], [10, 3, 3], [10, 5, 5], [10, 8, 8], [10, 10, 10], [11, 3, 3], [11, 5, 5], [11, 8, 8], [11, 10, 10]], eye: 6, mouth: 8 },
  bob: { pals: [['#3b2a2f', '#ffdcc2', '#ff9d93'], ['#a3562f', '#ffe3cc', '#ff9d93'], ['#5b5f9e', '#ffdcc2', '#ff9d93']], body: [[2, 4, 9], [3, 2, 11], ...[4, 5, 6, 7, 8, 9, 10].map((y) => [y, 1, 12] as Span), [11, 4, 9]], mark: [[5, 4, 5], [5, 8, 9], ...[6, 7, 8, 9].map((y) => [y, 3, 10] as Span), [10, 4, 9], [11, 5, 8]], spot: mir([8, 3, 3]) },
  boy: { pals: [['#2f2b3a', '#ffd9bb', '#ff9d93'], ['#7a4a2b', '#f3c39b', '#f08a78'], ['#d9a441', '#ffe3cc', '#ff9d93']], body: [[2, 3, 8], [3, 2, 11], [4, 1, 12], [5, 1, 12], [6, 1, 12], [7, 1, 12], [8, 1, 12], [9, 2, 11], [10, 2, 11], [11, 4, 9]], mark: [[5, 3, 6], [5, 9, 10], [6, 2, 11], [7, 1, 12], [8, 1, 12], [9, 2, 11], [10, 3, 10], [11, 4, 9]], spot: mir([8, 3, 3]) },
  robot: { pals: [['#aebdd2', '#16243a', '#5ef0e0']], body: [[1, 6, 7], [2, 6, 7], [3, 3, 10], [4, 2, 11], [5, 1, 12], [6, 1, 12], [7, 0, 13], [8, 0, 13], [9, 1, 12], [10, 2, 11], [11, 3, 10]], mark: [[5, 3, 10], [6, 2, 11], [7, 2, 11], [8, 2, 11], [9, 3, 10]], spot: [[1, 6, 7]], ink: '#5ef0e0', mouth: 9 },
  tv: { pals: [['#d8527a', '#1d1a2b', '#ffe27a']], body: [...mir([1, 3, 3], [2, 4, 4]), ...[3, 4, 5, 6, 7, 8, 9, 10].map((y) => [y, 1, 12] as Span), [11, 3, 4], [11, 9, 10]], mark: [4, 5, 6, 7, 8, 9].map((y) => [y, 2, 11] as Span), spot: mir([1, 3, 3]), ink: '#ffe27a', mouth: 8 },
} satisfies Record<string, Kind>
export type KindKey = keyof typeof KINDS
export const KIND_KEYS = Object.keys(KINDS) as KindKey[]

type Px = readonly [x: number, y: number, c: RGB]
const px = (c: RGB, ...xs: Span[]): Px[] => xs.flatMap(([y, a, b]) => Array.from({ length: b - a + 1 }, (_, i) => [a + i, y, c] as Px))
/** 머리 위 소품. 뒤엣것이 앞엣것을 덮는다 */
const HATS = {
  glasses: [...px('#2b2440', [5, 3, 5], [5, 8, 10], [6, 6, 7])],
  bulb: [...px('#8b93a8', [3, 6, 7]), ...px('#ffe45e', [0, 6, 7], [1, 5, 8], [2, 6, 7])],
  crown: [...px('#ffcf3f', [1, 3, 3], [1, 6, 7], [1, 10, 10], [2, 3, 10], [3, 3, 10]), ...px('#ff5d73', [2, 6, 7])],
  horns: [...px('#e2375b', [1, 2, 2], [2, 2, 3], [3, 3, 4], [1, 11, 11], [2, 10, 11], [3, 9, 10])],
  moon: px('#ffe48a', [0, 10, 11], [1, 9, 10], [2, 9, 10], [3, 10, 12]),
  flower: [...px('#ff8fc0', [1, 10, 10], [2, 9, 9], [2, 11, 11], [3, 10, 10]), ...px('#ffe45e', [2, 10, 10])],
  star: px('#ffd93b', [0, 10, 10], [1, 10, 10], [2, 8, 12], [3, 9, 11], [4, 9, 9], [4, 11, 11]),
  party: [...px('#5cc8ff', [1, 6, 7], [3, 5, 8]), ...px('#ff7ab8', [2, 6, 7], [0, 6, 6])],
  tie: px('#e0455b', [11, 6, 7], [12, 6, 7], [13, 6, 6]),
  ribbon: [...px('#ff6f91', [1, 8, 8], [1, 11, 11], [2, 8, 11], [3, 8, 8], [3, 11, 11]), ...px('#c93a62', [2, 9, 10])],
  cap: [...px('#3f7fe0', [2, 4, 9], [3, 2, 10]), ...px('#2a5cb0', [4, 2, 13])],
  mod: [...px('#23b27a', [2, 4, 9], [3, 2, 11]), ...px('#17855a', [4, 1, 12]), ...px('#fff6c9', [2, 6, 7], [3, 6, 7])],
  heart: px('#ff5d7e', [0, 9, 9], [0, 11, 11], [1, 8, 12], [2, 9, 11], [3, 10, 10]),
  goggles: [...px('#4a3b34', [4, 1, 12]), ...px('#7fe3ff', [3, 3, 5], [4, 3, 5], [3, 8, 10], [4, 8, 10])],
  beret: [...px('#c0405a', [1, 6, 6], [2, 3, 9], [3, 2, 11])],
  shades: [...px('#7a2f8f', [3, 2, 11], [4, 3, 5], [4, 8, 10]), ...px('#8fb8ff', [3, 3, 3], [3, 8, 8])],
  mic: [...px('#ffd93b', [1, 9, 11], [2, 9, 11]), ...px('#6a5acd', [3, 9, 9], [4, 8, 8])],
  headset: [...px('#dfe4f0', [2, 4, 9], [3, 2, 3], [3, 10, 11], [6, 0, 1], [7, 0, 1], [8, 0, 1], [6, 12, 13], [7, 12, 13], [8, 12, 13], [9, 1, 1], [10, 2, 3]), ...px('#ff5252', [10, 4, 4])],
  scarf: [...px('#e23b4e', [11, 1, 12], [12, 9, 10], [13, 9, 10]), ...px('#ffffff', [11, 3, 4], [11, 7, 8], [11, 11, 11], [12, 9, 9])],
  samo: [...px('#4b4570', [0, 5, 8], [1, 4, 9], [2, 4, 9], [3, 2, 11]), ...px('#6a629a', [2, 0, 1], [2, 12, 13], [3, 0, 1], [3, 12, 13]), ...px('#ffcf3f', [2, 6, 7])],
  gat: [...px('#5a5478', [0, 5, 8], [1, 5, 8], [2, 5, 8], [3, 0, 13]), ...px('#d8574f', [2, 5, 8])],
  pin: [...px('#e8455c', [1, 10, 10], [2, 9, 11], [3, 10, 11], [4, 12, 12], [5, 13, 13])],
  band: [...px('#ffffff', [4, 1, 12]), ...px('#ff5d7e', [4, 6, 7], [3, 5, 5], [3, 8, 8], [5, 6, 7])],
  bow: [...px('#ff5d7e', [11, 4, 5], [12, 4, 4], [11, 8, 9], [12, 9, 9], [12, 5, 5], [12, 8, 8]), ...px('#ffe27a', [11, 6, 7], [12, 6, 7])],
} satisfies Record<string, readonly Px[]>
export type HatKey = keyof typeof HATS
export const HAT_KEYS = Object.keys(HATS) as HatKey[]

export interface Face {
  kind: KindKey
  pal?: number
  hat?: HatKey
}

const LINE = '#20162a'
const WHITE = '#ffffff'

/** 한 컷: 14×14 칸 색 (null = 비어 있음). fine 을 주면 몸은 제자리에 두고(부르는 쪽이 반 칸씩 옮긴다) 소품만 fine.hat 칸 옮긴다 */
export function faceCells({ kind, pal = 0, hat }: Face, mood: Mood, frame = 0, fine?: { hat: number }): (RGB | null)[][] {
  const K: Kind = KINDS[kind]
  const [body, mark, spot] = K.pals[pal % K.pals.length]
  const g: (RGB | null)[][] = Array.from({ length: CELLS }, () => Array<RGB | null>(CELLS).fill(null))
  const fast = mood === 'laugh' || mood === 'cheer'
  const bob = fine || mood === 'wow' ? 0 : fast ? frame % 2 : frame >= 3 ? 1 : 0
  const put = (x: number, y: number, c: RGB) => {
    if (g[y + bob]?.[x] !== undefined) g[y + bob][x] = c
  }
  const span = (c: RGB, xs: readonly Span[] = []) => xs.forEach(([y, a, b]) => { for (let x = a; x <= b; x++) put(x, y, c) })
  span(body, K.body)
  span(mark, K.mark)
  span(spot, K.spot)
  if (kind === 'penguin') span('#ffffff', [[6, 3, 5], [6, 8, 10], [7, 2, 11], [8, 2, 11], [9, 2, 11], [10, 3, 10], [11, 4, 9]])
  const hats: readonly Px[] = hat ? HATS[hat] : []
  hats.forEach(([x, y, c]) => put(x, y + (fine?.hat ?? 0), c))
  // 바깥 테두리
  const solid = g.map((r) => r.map((c) => c !== null))
  for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) if (!solid[y][x] && (solid[y - 1]?.[x] || solid[y + 1]?.[x] || solid[y][x - 1] || solid[y][x + 1])) g[y][x] = LINE

  const ink = K.ink ?? LINE
  const ey = K.eye ?? 7
  const my = K.mouth ?? 9
  const E = [4, 9]
  const mouth = (...xs: Span[]) => span(ink, xs)
  const tongue = '#ff6b7d'
  switch (mood) {
    case 'laugh':
      for (const x of E) (put(x - 1, ey, ink), put(x, ey - 1, ink), put(x + 1, ey, ink))
      mouth([my, 5, 8])
      if (frame % 2) (mouth([my + 1, 6, 7]), put(6, my + 1, tongue), put(7, my + 1, tongue))
      break
    case 'wow':
      for (const x of E) {
        const l = x === 4 ? x - 1 : x
        for (const [i, j] of (K.eye ? [[0, 1], [1, 1], [0, 2], [1, 2]] : [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]])) put(l + i, ey - 2 + j, ink)
        put(l + (frame % 2), K.eye ? ey - 1 : ey - 2, WHITE)
      }
      mouth([my, 6, 7], [my + 1, 6, 7])
      break
    case 'love':
      for (const x of E) (put(x - 1, ey - 1, '#ff3d68'), put(x + 1, ey - 1, '#ff3d68'), span('#ff3d68', [[ey, x - 1, x + 1], [ey + 1, x, x]]))
      mouth([my, 6, 7])
      if (frame % 2) (put(5, my - 1, ink), put(8, my - 1, ink))
      break
    case 'cry':
      for (const x of E) {
        span(ink, [[ey, x - 1, x + 1]])
        for (let y = ey + 1; y < 12; y++) put(x, y, (y + frame) % 3 ? '#63c7ff' : '#d8f4ff')
      }
      mouth([my, 6, 7])
      break
    case 'smug':
      for (const x of E) (span(ink, [[ey - 1, x - 1, x + 1]]), put(x + 1, ey, ink))
      mouth([my, 6, 7])
      put(8, my - 1, ink)
      break
    case 'cheer':
      for (const x of E) (put(x, ey - 1, ink), put(x, ey, ink))
      mouth([my, 5, 8], [my + 1, 6, 7])
      put(6, my + 1, tongue)
      put(7, my + 1, tongue)
      put(frame % 2 ? 0 : 1, 1, '#ffe45e')
      put(frame % 2 ? 13 : 12, 2, '#ffe45e')
      break
    case 'cool':
      span(K.ink ? '#ff5d7e' : '#14101c', [[ey - 1, 2, 11], [ey, 3, 5], [ey, 8, 10]])
      put(3 + (frame % 3), ey - 1, '#a9c8ff')
      put(8 + (frame % 3), ey - 1, '#a9c8ff')
      mouth([my, 6, 7])
      put(8, my - 1, ink)
      break
    case 'sleep':
      for (const x of E) span(ink, [[ey, x - 1, x + 1]])
      mouth([my, 6, 7])
      if (frame > 1) (span('#bcd6ff', [[0, 11, 13], [2, 11, 13]]), put(12, 1, '#bcd6ff'))
      break
    case 'load':
      for (const [i, x] of [4, 6, 9].entries()) put(i === 1 ? 6 + 0 : x, ey, ink)
      span(K.pals[0][1], [[ey, 3, 10]])
      ;[4, 6, 8].forEach((x, i) => put(x, ey - (Math.floor(frame / 2) === i ? 1 : 0), ink))
      break
    default: {
      const shut = frame === 5
      for (const x of E) {
        if (shut) span(ink, [[ey, x - (x === 4 ? 1 : 0), x + (x === 4 ? 0 : 1)]])
        else (put(x, ey - 1, ink), put(x, ey, ink))
      }
      mouth([my, 6, 7])
    }
  }
  if (K.beak && mood !== 'cool') {
    const c = K.pals[0][2]
    span(c, [[my - 1, 6, 7], [my, 6, 7]])
    if (mood === 'laugh' || mood === 'cheer' || mood === 'wow') span(LINE, [[my, 6, 7]]), span(c, [[my + 1, 6, 7]])
  }
  return g
}

/** 친 말에 맞는 표정 */
export function moodOf(text: string, bot = false): Mood {
  if (bot && /\.\.\.|생각하는 중|다시 생성|업데이트/.test(text)) return 'load'
  if (/ㅋ{2,}|푸하|헤헤|웃/.test(text)) return 'laugh'
  if (/ㅠ|ㅜ|엉엉|눈물|울었|울 것|울 뻔|나 울|우울|아깝|아까비|아까워|아쉽|망극|상처|아아\.|속상|아이고/.test(text)) return 'cry'
  if (/사랑|귀여|예쁘|이쁘|행복|최고|곱사|💜|❤/.test(text)) return 'love'
  if (/나이스|가자|가즈아|ㄱㄱ|파이팅|화이팅|축하|ㅊㅊ|감축|박수|👏|만세|골!|골인|와아|춤|파티|꺄|주문 (완료|성공)|방장!|한 골 더|응원/.test(text)) return 'cheer'
  if (/\?\?|ㄷㄷ|헐|소름|이왜진|실화|뭐야|!!|어케|미쳤|깜짝|대박|심장|두구/.test(text)) return 'wow'
  // 잠깐·잠시·졸업은 자는 얼굴이 아니다 (12/24 QA H9)
  if (/졸려|졸린|졸음|새벽|잠(?!깐|시)|누워|누울|눕|이불|침대|침소|담요/.test(text)) return 'sleep'
  if (/인정|ㅇㅈ|폼|GOAT|갓|근거|깔끔|쉽|예상한|역시|합격|기본|여유|패스/.test(text)) return 'cool'
  if (/\?$|찍었|음\.\.\.|비켜|ㄹㅇ/.test(text)) return 'smug'
  return 'idle'
}

const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 100003, 7)
const CROWD: readonly KindKey[] = ['cat', 'bob', 'bear', 'ghost', 'boy', 'bunny', 'dog', 'mushroom', 'frog', 'toast', 'chick', 'rice', 'penguin', 'tofu', 'clawd']
/** 닉네임에 어울리는 캐릭터가 있으면 그걸로 */
const BY_NAME: [RegExp, KindKey][] = [
  [/고양이/, 'cat'], [/곰|hamster/, 'bear'], [/두부|dubu/, 'tofu'], [/새벽|눈팅|유입/, 'ghost'], [/치킨/, 'chick'], [/밥|라면|떡볶이|학식/, 'rice'], [/붕어빵|커피|카페/, 'toast'], [/이불|양말/, 'bunny'],
]
/** MBTI 는 유형마다 정해진 캐릭터와 소품 (이름을 안 읽어도 누군지 알게) */
const MBTI_FACE: Record<string, Face> = {
  INTJ: { kind: 'cat', pal: 1, hat: 'glasses' }, INTP: { kind: 'ghost', hat: 'bulb' }, ENTJ: { kind: 'bear', hat: 'crown' }, ENTP: { kind: 'frog', hat: 'horns' },
  INFJ: { kind: 'bunny', hat: 'moon' }, INFP: { kind: 'mushroom', pal: 1, hat: 'flower' }, ENFJ: { kind: 'dog', hat: 'star' }, ENFP: { kind: 'chick', hat: 'party' },
  ISTJ: { kind: 'penguin', hat: 'tie' }, ISFJ: { kind: 'rice', hat: 'ribbon' }, ESTJ: { kind: 'boy', hat: 'cap' }, ESFJ: { kind: 'bob', pal: 1, hat: 'heart' },
  ISTP: { kind: 'tofu', hat: 'goggles' }, ISFP: { kind: 'toast', hat: 'beret' }, ESTP: { kind: 'clawd', hat: 'shades' }, ESFP: { kind: 'cat', pal: 0, hat: 'mic' },
}

/** 누구의 얼굴인지: 같은 닉네임은 늘 같은 얼굴 */
export function faceFor(tone: ToneKey, line: Pick<HypeLine, 'nick' | 'tag' | 'bot'>): Face {
  if (line.bot) return { kind: 'robot' }
  if (line.nick === '화면자막') return { kind: 'tv' }
  if (tone === 'mbti' && line.tag && MBTI_FACE[line.tag.text]) return MBTI_FACE[line.tag.text]
  const h = hash(line.nick)
  const kind = BY_NAME.find(([re]) => re.test(line.nick))?.[1] ?? CROWD[h % CROWD.length]
  const base: Face = { kind, pal: Math.floor(h / 17) % 3 }
  const people = (hat: HatKey): Face => ({ kind: h % 2 ? 'boy' : 'bob', pal: 0, hat })
  switch (tone) {
    case 'live':
      return line.tag?.text === '매니저' ? { ...base, hat: 'mod' } : base
    case 'fan':
      return { ...base, hat: h % 3 ? 'band' : 'heart' }
    case 'soccer':
      return /캐스터|해설|리포터/.test(line.nick) ? { kind: line.nick === '캐스터' ? 'boy' : 'bear', pal: 0, hat: 'headset' } : { ...base, hat: 'scarf' }
    case 'court':
      return /나인|주모/.test(line.nick) ? { kind: 'bob', pal: 0, hat: 'pin' } : /유생|장돌|서방|총각/.test(line.nick) ? people('gat') : { ...base, hat: 'samo' }
    case 'shopping':
      return line.nick === '쇼호스트' ? { kind: 'bob', pal: 1, hat: 'bow' } : line.nick === '게스트' ? { kind: 'cat', pal: 0, hat: 'ribbon' } : base
    default:
      return base
  }
}
