/*
 * 「몇 년 전 오늘」 틀을 칸으로 그린다. 규칙은 docs/handoff/on-this-day.md 「픽셀 틀 규칙」.
 * 글자 하나가 한 칸: 숫자는 색 계단(0 이 가장 어두움), 빈칸은 사진이 보이는 구멍, 점은 아무것도 없는 곳
 */

/** 한 칸의 크기. 아래 무대의 Clawd 한 칸(3.5px)과 같고, 폰 화면 점에 딱 맞게 맞춘다 (칸마다 굵기가 달라지지 않게) */
export const cellPx = (dpr: number) => Math.max(1, Math.round(3.5 * dpr)) / dpr

/** 나무: 어두울수록 보라 쪽, 밝을수록 노랑 쪽으로 색을 돌린 계단. 가장 어두운 색은 우표와 같이 쓴다 */
export const WOOD = ['#2a1a26', '#4e2a2e', '#7a4032', '#a5603a', '#cd8a4c', '#ecbd78', '#fbe6b4']
/** 종이: 0 글씨와 물결, 1 뒷그늘, 2 그늘, 3 종이, 4 안쪽 테두리 */
const PAPER = ['#4e2a2e', '#b3a497', '#dccfb6', '#fbf5e6', '#c26a4e']

/** 빛은 왼쪽 위에서 온다: 왼쪽과 위 모서리가 밝고 오른쪽과 아래가 어둡다. 화면은 안으로 들어가 있어 반대 */
export const TV_ROWS = [
  '.4455555544444444444444444444443.',
  '433333333333333333333333333333332',
  '433000000000000000000000000333332',
  '4300                      0133332',
  '430                        136662',
  '430                        136652',
  '430                        136552',
  '430                        131112',
  '430                        133332',
  '430                        135552',
  '430                        135542',
  '430                        135442',
  '430                        131112',
  '430                        133332',
  '430                        130002',
  '430                        133332',
  '430                        130002',
  '430                        133332',
  '430                        130002',
  '4300                      1133332',
  '433111111111111111111111111333332',
  '433322222223333333333222222233332',
  '.2222222222222222222222111111111.',
  '....3322.................2211....',
  '...222.....................111...',
]
export const TV_HOLE = { x: 3, y: 3, w: 24, h: 17 }

/** 우표: 가장자리는 네 칸마다 한 칸 구멍. 연도는 아래 종이 자리에 같은 칸으로 찍는다 */
const WAVE: Record<number, string> = { 22: '223322223322', 23: '322223322223', 25: '223322223322', 26: '322223322223' }
function stampRow(y: number): string {
  let mid = `3${WAVE[y] ?? '3'.repeat(12)}${'3'.repeat(17)}2`
  if (y === 2 || y === 20) mid = `3${'4'.repeat(29)}2`
  else if (y > 2 && y < 20) mid = `34${' '.repeat(27)}42`
  else if (y === 27) mid = '2'.repeat(31)
  return y % 4 ? `3${mid}1` : `.${mid}.`
}
export const STAMP_ROWS = ['.333.333.333.333.333.333.333.333.', ...Array.from({ length: 27 }, (_, i) => stampRow(i + 1)), '.111.111.111.111.111.111.111.111.']
export const STAMP_HOLE = { x: 3, y: 3, w: 27, h: 17 }
/** 연도 숫자의 오른쪽 끝과 윗줄 */
export const YEAR_AT = { right: 31, y: 22 }

/** 같은 색 칸을 가로로 이어 색마다 path 하나로 */
function paths(rows: string[], ramp: string[]): { fill: string; d: string }[] {
  const d: Record<string, string> = {}
  rows.forEach((row, y) => {
    for (const m of row.matchAll(/(\d)\1*/g)) d[m[1]] = (d[m[1]] ?? '') + `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`
  })
  return Object.entries(d).map(([k, v]) => ({ fill: ramp[+k], d: v }))
}
export const TV_PATHS = paths(TV_ROWS, WOOD)
export const STAMP_PATHS = paths(STAMP_ROWS, PAPER)
export const YEAR_INK = PAPER[0]

/** 3 x 5 칸 숫자 (우표의 연도) */
const GLYPH: Record<string, string[]> = {
  0: ['###', '# #', '# #', '# #', '###'],
  1: ['## ', ' # ', ' # ', ' # ', '###'],
  2: ['###', '  #', '###', '#  ', '###'],
  3: ['###', '  #', '###', '  #', '###'],
  4: ['# #', '# #', '###', '  #', '  #'],
  5: ['###', '#  ', '###', '  #', '###'],
  6: ['###', '#  ', '###', '# #', '###'],
  7: ['###', '  #', '  #', '  #', '  #'],
  8: ['###', '# #', '###', '# #', '###'],
  9: ['###', '# #', '###', '  #', '###'],
}
/** 연도를 칸 그림으로. w 는 칸 너비 */
export function yearPixels(y: number): { d: string; w: number } {
  const s = String(y)
  let d = ''
  ;[...s].forEach((c, i) => {
    GLYPH[c].forEach((row, r) => {
      for (const m of row.matchAll(/#+/g)) d += `M${i * 4 + m.index} ${r}h${m[0].length}v1h-${m[0].length}z`
    })
  })
  return { d, w: s.length * 4 - 1 }
}
