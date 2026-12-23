/*
 * 보스 「족쇄」 그림 (12/23): 발목에 채우는 쇠공. 앱 이름이 「발목 잡히지마!」라서.
 * 26×24 칸에 코드로 그린다. 체력이 깎일수록 금이 가고, 쓰러지면 반으로 갈라진다.
 */
export const BOSS_W = 26
export const BOSS_H = 24
export type BossMood = 'idle' | 'hit' | 'down'
type Grid = (string | null)[][]

const IRON = ['#2a2740', '#443f63', '#5f5987', '#7f79ab', '#aaa5d1', '#dcd9f3']
const EDGE = '#17152a'
const CRACK = '#f5a35c'
/** 금: 체력 2 에서 첫 줄, 1 에서 둘째 줄까지 */
const CRACKS: readonly (readonly (readonly [number, number])[])[] = [
  [[19, 4], [18, 5], [18, 6], [19, 7], [20, 8], [20, 9], [21, 10]],
  [[9, 18], [10, 17], [11, 18], [12, 19], [12, 20], [13, 21]],
]
const CX = 16
const CY = 12
const R = 9.4

export function bossCells(hp: number, mood: BossMood = 'idle'): Grid {
  const g: Grid = Array.from({ length: BOSS_H }, () => Array<string | null>(BOSS_W).fill(null))
  const put = (x: number, y: number, c: string) => {
    if (x >= 0 && y >= 0 && x < BOSS_W && y < BOSS_H) g[y][x] = c
  }
  // 쇠고랑과 사슬 (왼쪽 아래)
  for (const [x, y] of [[0, 18], [0, 19], [0, 20], [1, 17], [1, 21], [2, 16], [2, 22], [3, 17], [3, 21], [4, 18], [4, 20]] as const) put(x, y, IRON[3])
  put(1, 17, IRON[5])
  put(0, 18, IRON[4])
  for (const [x, y, c] of [[5, 19, 4], [6, 18, 2], [6, 20, 2], [7, 19, 4]] as const) put(x, y, IRON[c])
  // 쇠공: 왼쪽 위에서 빛이 온다
  for (let y = 0; y < BOSS_H; y++)
    for (let x = 0; x < BOSS_W; x++) {
      const dx = x + 0.5 - CX
      const dy = y + 0.5 - CY
      const d = Math.hypot(dx, dy)
      if (d > R + 1) continue
      if (d > R) {
        put(x, y, EDGE)
        continue
      }
      const light = (-dx * 0.62 - dy * 0.78) / R
      const k = light > 0.72 ? 4 : light > 0.36 ? 3 : light > -0.18 ? 2 : light > -0.62 ? 1 : 0
      put(x, y, IRON[k])
    }
  for (const [x, y] of [[11, 5], [12, 5], [11, 6]] as const) put(x, y, IRON[5])
  // 얼굴
  const eye = '#fff4d6'
  if (mood === 'idle') {
    for (const x0 of [12, 18]) for (let y = 10; y < 13; y++) for (let x = x0; x < x0 + 3; x++) put(x, y, eye)
    for (const x0 of [13, 18]) for (let y = 11; y < 13; y++) for (let x = x0; x < x0 + 2; x++) put(x, y, EDGE)
    // 화난 눈썹
    for (const [x, y] of [[11, 8], [12, 8], [13, 9], [14, 9], [18, 9], [19, 9], [20, 8], [21, 8]] as const) put(x, y, EDGE)
  } else {
    // 질끈 감은 눈 (> <)
    for (const [x, y] of [[12, 10], [13, 11], [12, 12], [20, 10], [19, 11], [20, 12], [14, 11], [18, 11]] as const) put(x, y, EDGE)
  }
  // 이빨
  for (let x = 13; x < 20; x++) put(x, 16, EDGE)
  for (let x = 13; x < 20; x++) put(x, 15, mood === 'idle' ? (x % 2 ? eye : EDGE) : EDGE)
  // 금
  const lines = mood === 'down' ? CRACKS.length : Math.max(0, 3 - hp)
  for (const line of CRACKS.slice(0, lines)) for (const [x, y] of line) put(x, y, CRACK)
  if (mood !== 'down') return g
  // 반으로 갈라짐: 오른쪽 조각을 두 칸 내리고 틈을 낸다
  const out: Grid = g.map((row) => [...row])
  for (let y = 0; y < BOSS_H; y++)
    for (let x = CX - 1; x < BOSS_W; x++) {
      const from = y >= 2 && x - 1 >= CX - 1 ? g[y - 2][x - 1] : null
      out[y][x] = x === CX - 1 ? null : from
    }
  return out
}
