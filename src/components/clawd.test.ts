import { describe, expect, it } from 'vitest'
import { CLAWD_MOVES, CLAWD_MOVE_NAME, CLAWD_OUTFIT_NAME, CLAWD_POOLS, clawdCells, hatRows, clawdMovePose, type ClawdMove, type ClawdOutfit, type ClawdPose, type PixelKind } from './clawd'
import { FRIEND_KINDS } from './clawdFriends'

/*
 * Clawd 몸짓 시험 (12/11 귀여운 몸짓 8가지): 묶음·이름이 맞는지, 머리 위 소품(물음표·전구)이 모자와 닿지 않는지,
 * 왼쪽을 봐도 물음표가 거울 글자가 되지 않는지.
 */
const NEW_1211: ClawdMove[] = ['blush', 'tilt', 'greet', 'sparkle', 'confetti', 'sniff', 'idea', 'snack']
const KINDS: PixelKind[] = ['clawd', 'mushroom', 'hermit', 'bookworm', 'cactus', 'worm', ...FRIEND_KINDS]
type Cell = ReturnType<typeof clawdCells>[number]
const key = (k: Cell) => `${k.c},${k.r},${k.w},${k.h},${k.color}`

/** a 에서 b 에 있는 칸을 하나씩 뺀 나머지 (같은 칸이 여러 번이면 그 수만큼) */
function minus(a: Cell[], b: Cell[]): Cell[] {
  const left = new Map<string, number>()
  for (const k of b) left.set(key(k), (left.get(key(k)) ?? 0) + 1)
  return a.filter((k) => {
    const n = left.get(key(k)) ?? 0
    if (n > 0) {
      left.set(key(k), n - 1)
      return false
    }
    return true
  })
}

describe('12/11 몸짓 표', () => {
  it('묶음에 든 몸짓은 모두 길이가 있다', () => {
    for (const [pool, moves] of Object.entries(CLAWD_POOLS)) for (const m of moves) expect(CLAWD_MOVES[m], `${pool}:${m}`).toBeGreaterThan(0)
  })

  it('새 몸짓 8가지는 이름이 있고, 정해진 묶음에 들어 있다', () => {
    for (const m of NEW_1211) expect(CLAWD_MOVE_NAME[m]).toBeTruthy()
    const want: Record<string, ClawdMove[]> = {
      tap: ['blush'],
      hello: ['blush', 'greet'],
      study: ['tilt', 'idea'],
      sorry: ['tilt', 'sniff'],
      cheer: ['sparkle'],
      gladhop: ['sparkle'],
      combo: ['confetti'],
      doze: ['snack'],
    }
    for (const [pool, moves] of Object.entries(want)) for (const m of moves) expect(CLAWD_POOLS[pool], `${pool}:${m}`).toContain(m)
  })

  it('훌쩍은 틀림 묶음에 한 번만 (드물게)', () => {
    expect(CLAWD_POOLS.sorry.filter((m) => m === 'sniff')).toHaveLength(1)
    for (const [pool, moves] of Object.entries(CLAWD_POOLS)) if (pool !== 'sorry') expect(moves, pool).not.toContain('sniff')
  })

  // 친구와 몸짓을 모두 도는 시험이라 친구가 늘면 오래 걸린다. 제한 시간만 늘렸다 (12/23)
  it('몸짓 내내 모든 친구가 그려진다 (칸이 숫자로)', { timeout: 20_000 }, () => {
    for (const m of NEW_1211)
      for (const kind of KINDS)
        for (let t = 0; t <= CLAWD_MOVES[m]; t += 0.1) {
          const cells = clawdCells(clawdMovePose(m, t, 3).pose, 1, kind)
          expect(cells.length).toBeGreaterThan(0)
          // expect 는 칸마다 부르면 느리다 (친구가 서른이 넘은 뒤 5초를 넘김): 어긋난 칸을 찾아 한 번만 본다
          const bad = cells.find((k) => !Number.isFinite(k.c + k.r + k.w + k.h))
          if (bad) expect.fail(`${m} ${kind} ${t}: ${JSON.stringify(bad)}`)
        }
  })
})

describe('머리 위 소품 × 꾸미기', () => {
  const OUTFITS = Object.keys(CLAWD_OUTFIT_NAME) as ClawdOutfit[]
  // 물음표(갸우뚱 1.2초), 생각 점(번뜩 0.62초), 전구 + 빛살(번뜩 1.6초 · 1.5초)
  const SCENES: [ClawdMove, number][] = [
    ['tilt', 1.2],
    ['idea', 0.62],
    ['idea', 1.6],
    ['idea', 1.5],
  ]

  for (const [m, at] of SCENES)
    for (const face of [1, -1] as const)
      it(`${CLAWD_MOVE_NAME[m]} ${at}초 · ${face === 1 ? '오른쪽' : '왼쪽'} 보기: 모자와 한 칸 넘게 떨어진다`, () => {
        const { pose } = clawdMovePose(m, at, 0)
        const bare: ClawdPose = { ...pose, extra: undefined }
        for (const o of OUTFITS) {
          const prop = minus(clawdCells({ ...pose, outfit: o }, face), clawdCells({ ...bare, outfit: o }, face))
          const hat = minus(clawdCells({ ...bare, outfit: o }, face), clawdCells(bare, face)).filter((k) => k.r < 0)
          expect(prop.length, o).toBeGreaterThan(0)
          for (const p of prop)
            for (const h of hat) {
              // 두 네모 사이 칸 거리 (겹치면 0, 맞닿으면 1) — 가로든 세로든 2 이상이면 빈칸이 하나 넘게 있다
              const dx = Math.max(h.c - (p.c + p.w - 1), p.c - (h.c + h.w - 1), 0)
              const dy = Math.max(h.r - (p.r + p.h - 1), p.r - (h.r + h.h - 1), 0)
              expect(Math.max(dx, dy), `${o}: 소품 ${p.c},${p.r} 모자 ${h.c},${h.r}`).toBeGreaterThanOrEqual(2)
            }
        }
      })

  it('왼쪽을 봐도 물음표는 바른 글자', () => {
    const QUESTION = new Set(['1,0', '2,0', '0,1', '3,1', '3,2', '2,3', '2,5'])
    const { pose } = clawdMovePose('tilt', 1.2, 0)
    for (const o of [undefined, ...OUTFITS])
      for (const face of [1, -1] as const) {
        const q = minus(clawdCells({ ...pose, outfit: o }, face), clawdCells({ ...pose, outfit: o, extra: undefined }, face))
        const c0 = Math.min(...q.map((k) => k.c))
        const r0 = Math.min(...q.map((k) => k.r))
        expect(new Set(q.map((k) => `${k.c - c0},${k.r - r0}`)), `${o} ${face}`).toEqual(QUESTION)
      }
  })
})

it('머리 위로 솟은 칸 수: 모자는 높이만큼, 안경과 목도리는 0 (12/28)', () => {
  expect(hatRows(undefined)).toBe(0)
  expect(hatRows('glasses')).toBe(0)
  expect(hatRows('santa')).toBeGreaterThanOrEqual(3)
  for (const o of Object.keys(CLAWD_OUTFIT_NAME) as (keyof typeof CLAWD_OUTFIT_NAME)[]) expect(hatRows(o), o).toBeLessThanOrEqual(9)
})
