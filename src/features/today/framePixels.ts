/*
 * 「몇 년 전 오늘」 틀을 칸으로 그린다. 아래 픽셀 캐릭터(Clawd)와 어울리게 한 칸 3px, 37 x 29칸.
 * 글자 하나가 한 칸이고 빈칸은 사진이 보이는 구멍, 점은 아무것도 없는 곳
 */
export const COLS = 37
export const ROWS = 29

/** 텔레비전: # 테두리, h 밝은 나무, w 나무, s 어두운 나무, k 다이얼, o 다이얼 점과 스피커 */
const TV_INK: Record<string, string> = { '#': '#3b2418', h: '#c98253', w: '#a8643c', s: '#7f4727', k: '#f0d9a6', o: '#5a3522' }
/** 우표: p 종이, q 종이 그늘, r 안쪽 테두리 */
const STAMP_INK: Record<string, string> = { p: '#fbf8ef', q: '#ddd4bd', r: '#c9785a' }

const KNOB = ['kkk', 'kok', 'kkk']
/** 화면 오른쪽 조작판 한 줄(3칸): 다이얼 둘과 스피커 */
function panel(y: number): string {
  if (y >= 4 && y <= 6) return KNOB[y - 4]
  if (y >= 9 && y <= 11) return KNOB[y - 9]
  return y >= 15 && y <= 21 && y % 2 ? 'ooo' : 'www'
}
function tv(): string[] {
  const rows = [`..${'#'.repeat(33)}..`, `.#${'h'.repeat(33)}#.`, `#hw${'#'.repeat(27)}wwwwww#`]
  for (let y = 3; y <= 22; y++) {
    // 화면 네 귀퉁이는 한 칸씩 깎는다
    const hole = y === 3 || y === 22 ? `#${' '.repeat(25)}#` : ' '.repeat(27)
    rows.push(`#w#${hole}#w${panel(y)}w#`)
  }
  rows.push(`#ww${'#'.repeat(27)}wwwwww#`, `.#${'s'.repeat(33)}#.`, `..${'#'.repeat(33)}..`)
  const foot = (l: number, n: number) => `${'.'.repeat(l)}${'#'.repeat(n)}${'.'.repeat(COLS - 2 * (l + n))}${'#'.repeat(n)}${'.'.repeat(l)}`
  rows.push(foot(6, 4), foot(5, 3), foot(4, 3))
  return rows
}
function stamp(): string[] {
  const rows: string[] = []
  for (let y = 0; y < ROWS; y++) {
    // 가장자리는 네 칸마다 한 칸씩 뚫린 구멍 (네 귀퉁이도 뚫린다)
    const tooth = y % 4 ? 'p' : '.'
    if (y === 0 || y === ROWS - 1) rows.push(Array.from({ length: COLS }, (_, x) => (x % 4 ? 'p' : '.')).join(''))
    else if (y === ROWS - 2) rows.push(`${tooth}${'q'.repeat(35)}${tooth}`)
    else if (y === 1 || y === 2 || y === ROWS - 3) rows.push(`${tooth}${'p'.repeat(34)}q${tooth}`)
    else if (y === 3 || y === ROWS - 4) rows.push(`${tooth}pp${'r'.repeat(31)}pq${tooth}`)
    else rows.push(`${tooth}ppr${' '.repeat(29)}rpq${tooth}`)
  }
  return rows
}

/** 같은 색 칸을 가로로 이어 색마다 path 하나로 */
function paths(rows: string[], ink: Record<string, string>): { fill: string; d: string }[] {
  const d: Record<string, string> = {}
  rows.forEach((row, y) => {
    for (const m of row.matchAll(/([^. ])\1*/g)) d[m[1]] = (d[m[1]] ?? '') + `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`
  })
  return Object.entries(d).map(([k, v]) => ({ fill: ink[k], d: v }))
}
export const TV_ROWS = tv()
export const STAMP_ROWS = stamp()
export const TV_PATHS = paths(TV_ROWS, TV_INK)
export const STAMP_PATHS = paths(STAMP_ROWS, STAMP_INK)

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
