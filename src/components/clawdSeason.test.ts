import { describe, expect, it } from 'vitest'
import { CHARACTERS, CHARACTER_NAME, CLAWD_MONTH_MOVES, CLAWD_MOVES, CLAWD_MOVE_NAME, CLAWD_POOLS, CLAWD_SEASON_MOVES, clawdCells, clawdMovePose, drawClawd, moveSec, partyList, seasonMoves, type ClawdMove, type PixelKind } from './clawd'
import { FRIEND_BODY, FRIEND_NAME, FRIEND_SPOTS, type FriendKind } from './clawdFriends'
import { CLAWD_MOVES3, CLAWD_MOVE_NAME3, PAIR_ONLY, SNOW_HIT, SNOW_THROW, TREE_ONLY, type ClawdMove3 } from './clawdSeason'
import { BAUBLES, TREE_H, TREE_START, TREE_W, TRIM_LAND, TRIM_THROW, drawTree, newTree, yearTree } from './stageTree'
import { plantCells, type PlantStage } from './plant'
import { ACT_TALK, type TalkKey } from './actTalk'
import { RICH, RICH_SEC } from './clawdRich'

const PIXELS = CHARACTERS.filter((k): k is PixelKind => k !== 'kiwi' && k !== 'plant' && k !== 'both')
const MOVES3 = Object.keys(CLAWD_MOVES3) as ClawdMove3[]
const EYE = '#1b1310'

/** 상대 밝기 (WCAG) */
function lum(hex: string) {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]
}

describe('새 친구 (12/22)', () => {
  it('이름, 몸, 소품 자리표가 다 있고 홈 친구로 고를 수 있다', () => {
    for (const k of Object.keys(FRIEND_NAME) as FriendKind[]) {
      expect(FRIEND_BODY[k], k).toBeTypeOf('function')
      expect(FRIEND_SPOTS[k], k).toBeTruthy()
      expect(CHARACTER_NAME[k]).toBe(FRIEND_NAME[k])
      expect(partyList({ party: [{ kind: k, n: 2 }] })).toEqual([k, k])
    }
    expect(CHARACTER_NAME.hermit).toBe('꽃게')
  })
  it('눈은 늘 밝은 몸 위에 있다 (소라게처럼 허공에 검은 눈만 뜨지 않게)', () => {
    for (const kind of PIXELS)
      for (const look of [0, 1, -1]) {
        const cells = clawdCells({ look }, 1, kind)
        const eyes = cells.filter((k) => k.color === EYE && k.z === 1 && k.h === 2)
        expect(eyes.length, kind).toBeGreaterThan(0)
        for (const e of eyes)
          for (let r = e.r; r < e.r + e.h; r++) {
            const under = cells.filter((k) => k !== e && k.color !== EYE && (k.z ?? 0) >= 0 && k.c <= e.c && e.c < k.c + k.w && k.r <= r && r < k.r + k.h)
            expect(under.length, `${kind} ${look} (${e.c},${r})`).toBeGreaterThan(0)
            const top = under[under.length - 1]
            expect((lum(top.color) + 0.05) / (lum(EYE) + 0.05), `${kind} ${top.color}`).toBeGreaterThan(3)
          }
      }
  })
})

describe('계절 몸짓 (12/22)', () => {
  it('이름과 길이가 있고, 짝이나 트리가 있어야 하는 것 말고는 어느 묶음에든 들어 있다', () => {
    const used = new Set<ClawdMove>([...Object.values(CLAWD_POOLS), ...Object.values(CLAWD_SEASON_MOVES), ...Object.values(CLAWD_MONTH_MOVES)].flatMap((l) => l ?? []))
    for (const m of MOVES3) {
      expect(CLAWD_MOVES[m], m).toBeGreaterThan(0)
      expect(CLAWD_MOVE_NAME[m], m).toBe(CLAWD_MOVE_NAME3[m])
      expect(used.has(m), m).toBe(!PAIR_ONLY.includes(m) && !TREE_ONLY.includes(m))
    }
  })
  it('친구 모두 끝까지 그려진다 (숫자가 멀쩡하고 색이 있다)', () => {
    // 칸마다 expect 를 부르면 수십만 번이라 느리다. 잘못된 칸만 모아 한 번에 본다
    const bad: string[] = []
    for (const m of MOVES3)
      for (const kind of PIXELS)
        for (let i = 0; i <= 24; i++) {
          const { pose, lift } = clawdMovePose(m, (CLAWD_MOVES[m] * i) / 24, 3)
          const cells = clawdCells(pose, 1, kind)
          const ok = Number.isFinite(lift) && cells.length > 0 && cells.every((k) => Number.isFinite(k.c + k.r) && k.w > 0 && k.h > 0 && !!k.color)
          if (!ok) bad.push(`${m} ${kind} ${i}`)
        }
    expect(bad).toEqual([])
  })
  it('12월엔 선물과 종, 10월엔 호박등, 1월엔 해돋이가 섞인다', () => {
    expect(seasonMoves('winter', 12)).toEqual(expect.arrayContaining(['snowfight', 'gift', 'carol']))
    expect(seasonMoves('autumn', 10)).toContain('lantern')
    expect(seasonMoves('winter', 1)).toContain('sunrise')
    expect(seasonMoves('winter', 2)).not.toContain('gift')
    expect(seasonMoves('summer', 7)).toContain('watermelon')
  })
  it('눈싸움: 둘의 길이가 같고, 맞은 뒤에 받아 던진다', () => {
    expect(CLAWD_MOVES3.snowfight).toBe(CLAWD_MOVES3.snowback)
    for (const i of [0, 1]) expect(SNOW_HIT[i]).toBeGreaterThan(SNOW_THROW[i])
    expect(SNOW_THROW[1]).toBeGreaterThan(SNOW_HIT[0] + 0.62)
    expect(SNOW_HIT[1] + 1.05).toBeLessThan(CLAWD_MOVES3.snowfight)
  })
  it('눈싸움: 던진 눈덩이가 짝의 얼굴까지 날아가고, 그때 짝이 눈을 감는다', () => {
    const gap = 40
    const at = (t: number) => {
      const p = clawdMovePose('snowfight', t, 0).pose
      return clawdCells({ ...p, gap }, 1, 'clawd').filter((k) => k.w === 2 && k.h === 2 && k.color === '#F4F8FF')[0]
    }
    expect(at(SNOW_THROW[0] + 0.02).c).toBeLessThan(20)
    const end = at(SNOW_HIT[0] - 0.02).c
    // 짝은 이쪽을 보고 있어, 얼굴 앞쪽(짝 가운데에서 8칸 안)에 닿는다
    expect(9 + gap - end).toBeLessThanOrEqual(8)
    expect(clawdMovePose('snowback', SNOW_HIT[0] + 0.05, 0).pose.eyes).toBe('closed')
  })
})

describe('촘촘한 장면 (12/23)', () => {
  const KINDS = PIXELS.filter((k) => k !== 'worm')
  // 친구와 몸짓을 모두 도는 시험이라 친구가 늘면 오래 걸린다. 제한 시간만 늘렸다 (12/23)
  it('어느 친구로 해도 끝까지 그려지고, 숫자가 멀쩡하고, 시작과 끝은 땅에 서 있다', { timeout: 20_000 }, () => {
    const bad: string[] = []
    for (const m of Object.keys(RICH) as ClawdMove[])
      for (const kind of KINDS)
        for (let i = 0; i <= 12; i++) {
          // 길이는 moveSec 로 잰다: 12/25 에 더한 넷은 RICH_SEC 에 없고 단순한 판의 길이를 쓴다
          const t = (moveSec(m, true) * i) / 12
          let n = 0
          let low = 999
          const c = { fillStyle: '', fillRect(x: number, y: number, w: number, h: number) { n++; low = Math.min(low, 100 - (y + h)); if (!Number.isFinite(x + y + w + h) || w <= 0 || h <= 0) bad.push(`${m} ${kind} ${t} 숫자`) } } as unknown as CanvasRenderingContext2D
          drawClawd(c, 100, 100, 4, clawdMovePose(m, t, 0, true).pose, i % 2 ? 1 : -1, kind)
          if (n < 20) bad.push(`${m} ${kind} ${t} 빈 그림`)
          if ((i === 0 || i === 12) && low > 4) bad.push(`${m} ${kind} ${t} 떠 있음`)
        }
    expect(bad).toEqual([])
  })
  it('단순하게 고르면 원래 그림과 길이로 돌아간다', () => {
    expect(clawdMovePose('skate', 1, 0).pose.rich).toBeUndefined()
    expect(clawdMovePose('skate', 1, 0, true).pose.rich).toBeDefined()
    expect(moveSec('skate')).toBe(CLAWD_MOVES.skate)
    expect(moveSec('skate', true)).toBe(RICH_SEC.skate)
  })
})

describe('몸짓 대사 (12/23)', () => {
  it('몸짓이 끝나기 전에 말을 시작하고, 한 줄에 들어가게 짧다', () => {
    const len = (k: TalkKey) => (k === 'treefull' ? CLAWD_MOVES.trim - TRIM_LAND : k === 'newyear' ? Math.min(CLAWD_MOVES.treegaze, CLAWD_MOVES.carol, CLAWD_MOVES.sunrise) : k === 'poke' ? 1 : (RICH_SEC[k] ?? CLAWD_MOVES[k]))
    for (const [k, cues] of Object.entries(ACT_TALK) as [TalkKey, NonNullable<(typeof ACT_TALK)[TalkKey]>][])
      for (const [sec, , list] of cues) {
        expect(sec, k).toBeLessThan(len(k))
        for (const line of list) {
          expect([...line].length, line).toBeLessThanOrEqual(18)
          expect(line).not.toContain('·')
        }
      }
  })
})

describe('크리스마스 화분이 (12/22)', () => {
  it('첫 가지부터 트리가 되고, 자라면 꼭대기에 별이 하나만 뜬다', () => {
    for (const stage of [3, 4, 5, 6, 7] as PlantStage[]) {
      const tree = plantCells(stage, 'ok', 'smile', false, { kind: 'xmas' })
      const round = plantCells(stage, 'ok', 'smile', false, {})
      expect(tree).not.toEqual(round)
    }
    const own = plantCells(7, 'ok', 'smile', false, { kind: 'xmas' })
    const star = plantCells(7, 'ok', 'smile', false, { kind: 'xmas', deco: ['star'] })
    expect([...own]).toEqual([...star])
  })
})

describe('연말 트리 (12/23)', () => {
  it('12월 1일부터 1월 7일까지만 선다', () => {
    const at = (y: number, m: number, d: number) => yearTree(new Date(y, m - 1, d, 12))
    expect(at(2026, 11, 30)).toBeNull()
    expect(at(2026, 12, 1)).toBe('xmas')
    expect(at(2026, 12, 31)).toBe('xmas')
    expect(at(2027, 1, 1)).toBe('newyear')
    expect(at(2027, 1, 7)).toBe('newyear')
    expect(at(2027, 1, 8)).toBeNull()
  })
  it('방울 자리는 겹치지 않고, 처음엔 친구가 달 자리가 남아 있다', () => {
    expect(TREE_START).toBeLessThan(BAUBLES.length)
    for (const [i, [c, r]] of BAUBLES.entries()) for (const [c2, r2] of BAUBLES.slice(i + 1)) expect(Math.abs(c - c2) >= 2 || Math.abs(r - r2) >= 2, `${c},${r} ${c2},${r2}`).toBe(true)
  })
  it('트리는 제 칸 안에 그려지고(빛 번짐만 밖으로), 숫자판은 해마다 바뀐다', () => {
    const seen: [number, number, number, number, string][] = []
    const c = { fillStyle: '', fillRect(this: { fillStyle: string }, x: number, y: number, w: number, h: number) { seen.push([x, y, w, h, this.fillStyle]) } } as unknown as CanvasRenderingContext2D
    const shot = (year?: number) => {
      seen.length = 0
      drawTree(c, 100, 100, 2, { ...newTree(), hung: BAUBLES.length }, 0, year)
      return seen.filter((k) => k[4][0] === '#')
    }
    for (const [x, y, w, h] of shot()) {
      expect(x).toBeGreaterThanOrEqual(100 - TREE_W)
      expect(x + w).toBeLessThanOrEqual(100 + TREE_W)
      expect(y).toBeGreaterThanOrEqual(100 - TREE_H * 2)
      expect(y + h).toBeLessThanOrEqual(100)
    }
    expect(shot(2027)).not.toEqual(shot(2028))
  })
  it('던진 방울은 몸짓이 끝나기 전에 걸린다', () => {
    expect(TRIM_THROW).toBeLessThan(TRIM_LAND)
    expect(TRIM_LAND + 0.8).toBeLessThan(CLAWD_MOVES3.trim)
  })
})
