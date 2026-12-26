import { describe, expect, it } from 'vitest'
import { CHARACTERS, CLAWD_MOVES, CLAWD_MOVE_NAME, CLAWD_POOLS, clawdCells, clawdMovePose, drawClawd, moveSec, type ClawdMove, type PixelKind } from './clawd'
import { CLAWD_MOVES4, CLAWD_MOVE_NAME4, FEEL_MOMENTS, FIREWORK_AT, GOURD_THROW, TAPE_BACK, TAPE_RUN, type ClawdMove4 } from './clawdFeel'
import { awayDays, AWAY_DAYS, addDays, dayKey, type DayMap } from '@/srs/streak'
import { FX_MS, FX_NAME, FX_WHEN, emberCount, type FxKind } from './MomentFx'
import { FEEL_FINE, RICH, RICH_SEC } from './clawdRich'

const PIXELS = CHARACTERS.filter((k): k is PixelKind => k !== 'kiwi' && k !== 'plant' && k !== 'both')
const MOVES4 = Object.keys(CLAWD_MOVES4) as ClawdMove4[]

/** 그린 칸의 왼쪽 끝과 오른쪽 끝 (화면 점) */
function span(m: ClawdMove, t: number, face: 1 | -1, onlyBody = false) {
  let lo = Infinity
  let hi = -Infinity
  const c = { fillStyle: '', fillRect(x: number, _y: number, w: number) { lo = Math.min(lo, x); hi = Math.max(hi, x + w) } } as unknown as CanvasRenderingContext2D
  const { pose } = clawdMovePose(m, t, 0)
  drawClawd(c, 200, 100, 4, onlyBody ? { ...pose, extra: undefined } : pose, face, 'clawd')
  return { lo, hi, mid: (lo + hi) / 2 }
}

describe('마음이 보이는 몸짓 (12/25)', () => {
  it('이름과 길이가 있고(1.5~4초), 어느 묶음에든 들어 있다', () => {
    const used = new Set<ClawdMove>(Object.values(CLAWD_POOLS).flat())
    for (const m of MOVES4) {
      expect(CLAWD_MOVES[m], m).toBeGreaterThanOrEqual(1.5)
      expect(CLAWD_MOVES[m], m).toBeLessThanOrEqual(4)
      expect(CLAWD_MOVE_NAME[m], m).toBe(CLAWD_MOVE_NAME4[m])
      expect(CLAWD_MOVE_NAME4[m]).not.toContain('·')
      expect(used.has(m), m).toBe(true)
      // 단순한 몸짓이라 촘촘하게 켜도 길이가 같다
      expect(moveSec(m, true)).toBe(CLAWD_MOVES[m])
    }
  })
  it('순간마다 몸짓이 셋씩 있고(겨우 맞힘은 하나, 평소는 하나), 그 순간의 묶음에서 나온다', () => {
    const seen = FEEL_MOMENTS.flatMap((x) => x.moves)
    expect([...seen].sort()).toEqual([...MOVES4].sort())
    for (const x of FEEL_MOMENTS) {
      expect(x.moves.length, x.key).toBe(x.key === 'relief' || x.key === 'any' ? 1 : 3)
      for (const m of x.moves) expect(CLAWD_POOLS[x.key], `${x.key} ${m}`).toContain(m)
    }
    for (const key of ['cheer', 'relief', 'sorry', 'combo', 'back', 'goal', 'wait']) expect(new Set(CLAWD_POOLS[key]).size, key).toBeGreaterThanOrEqual(3)
  })
  it('기다릴 때는 재촉하는 몸짓을 하지 않는다 (시계 보기, 하품)', () => {
    expect(CLAWD_POOLS.wait).not.toContain('watch')
    expect(CLAWD_POOLS.wait).not.toContain('yawn')
    expect(CLAWD_POOLS.any).toContain('watch')
  })
  it('친구 모두 끝까지 그려진다 (숫자가 멀쩡하고 색이 있다)', () => {
    const bad: string[] = []
    for (const m of MOVES4)
      for (const kind of PIXELS)
        for (let i = 0; i <= 24; i++) {
          const { pose, lift } = clawdMovePose(m, (CLAWD_MOVES[m] * i) / 24, 3)
          const cells = clawdCells(pose, i % 2 ? 1 : -1, kind)
          const ok = Number.isFinite(lift) && lift >= 0 && cells.length > 0 && cells.every((k) => Number.isFinite(k.c + k.r) && k.w > 0 && k.h > 0 && !!k.color)
          if (!ok) bad.push(`${m} ${kind} ${i}`)
        }
    expect(bad).toEqual([])
  })
  it('시작과 끝은 제자리에 선 자세다 (뜨지 않고, 앞으로 나가 있지 않고, 기울지 않는다)', () => {
    for (const m of MOVES4)
      for (const t of [0, CLAWD_MOVES[m]]) {
        const { pose, lift } = clawdMovePose(m, t, 0)
        expect(lift, `${m} ${t}`).toBeLessThan(0.001)
        expect(Math.abs(pose.fwd ?? 0), `${m} ${t} fwd`).toBeLessThan(0.01)
        expect(Math.abs(pose.lean ?? 0), `${m} ${t} lean`).toBeLessThan(0.05)
        expect(Math.abs((pose.sy ?? 1) - 1), `${m} ${t} sy`).toBeLessThan(0.08)
        expect(pose.lie || pose.sit, `${m} ${t}`).toBeFalsy()
      }
  })
  it('몸은 무대에서 두 칸 넘게 옆으로 밀려나지 않는다 (달려가는 둘만 네 칸까지)', () => {
    for (const m of MOVES4) {
      let far = 0
      for (let i = 0; i <= 40; i++) {
        const { pose } = clawdMovePose(m, (CLAWD_MOVES[m] * i) / 40, 0)
        far = Math.max(far, Math.abs(pose.fwd ?? 0) + Math.abs(pose.dx ?? 0))
      }
      expect(far, m).toBeLessThanOrEqual(m === 'finish' || m === 'runhug' ? 4.01 : 2)
    }
  })
  it('앞으로 나아가는 몸짓은 보는 쪽으로 간다 (왼쪽을 보면 왼쪽으로)', () => {
    const t = CLAWD_MOVES4.runhug * 0.6
    expect(clawdMovePose('runhug', t, 0).pose.fwd).toBeGreaterThan(1.5)
    const right = span('runhug', t, 1, true).mid - span('runhug', 0, 1, true).mid
    const left = span('runhug', t, -1, true).mid - span('runhug', 0, -1, true).mid
    expect(right).toBeGreaterThan(4)
    expect(left).toBeLessThan(-4)
  })
  it('결승 테이프: 테이프는 제자리에 있고 몸이 지나가며 끊는다', () => {
    const T = CLAWD_MOVES4.finish
    const at = (u: number) => clawdMovePose('finish', T * u, 0).pose
    expect(at(0.18).fwd).toBeCloseTo(-TAPE_BACK)
    expect(at(0.18).extraA ?? 0).toBe(0)
    expect(at(0.6).fwd).toBeCloseTo(TAPE_RUN)
    expect(at(0.6).extraA).toBe(1)
    // 기둥(가장 오른쪽 칸)은 몸이 움직여도 같은 자리
    expect(span('finish', T * 0.05, 1).hi).toBe(span('finish', T * 0.6, 1).hi)
  })
  it('박 터뜨리기와 폭죽: 터지는 때가 몸짓 안에 있고, 박은 두 번째에 열린다', () => {
    const [[r1, h1], [r2, h2]] = GOURD_THROW
    expect(r1).toBeLessThan(h1)
    expect(h1).toBeLessThan(r2)
    expect(r2).toBeLessThan(h2)
    expect(h2 + 1).toBeLessThan(CLAWD_MOVES4.gourd)
    expect(clawdMovePose('gourd', h1 + 0.05, 0).pose.eyes).toBe('wide')
    expect(clawdMovePose('gourd', h2 + 0.6, 0).pose.armF).toBe(2)
    for (const [at] of FIREWORK_AT) expect(at + 0.8).toBeLessThanOrEqual(CLAWD_MOVES4.firework)
    expect(FIREWORK_AT.map((x) => x[0])).toEqual([...FIREWORK_AT.map((x) => x[0])].sort((a, b) => a - b))
  })
})

describe('마음이 보이는 몸짓의 촘촘한 판 (12/25)', () => {
  const FINE = FEEL_FINE as readonly ClawdMove4[]
  it('촘촘한 판이 있는 몸짓은 단순한 판과 길이가 같다 (학습 화면의 박자가 밀리지 않는다)', () => {
    expect(FINE.length).toBeGreaterThanOrEqual(12)
    // 공부하는 중에 나오는 다섯 순간(맞힘, 겨우 맞힘, 틀림, 연속 정답, 기다림)과 목표 달성에는 촘촘한 판이 하나씩은 있다
    for (const key of ['cheer', 'relief', 'sorry', 'combo', 'wait', 'goal']) expect(FEEL_MOMENTS.find((x) => x.key === key)!.moves.some((m) => FINE.includes(m)), key).toBe(true)
    for (const m of FINE) {
      expect(MOVES4, m).toContain(m)
      expect(RICH[m], m).toBeDefined()
      expect(RICH_SEC[m], m).toBeUndefined()
      expect(moveSec(m, true), m).toBe(CLAWD_MOVES[m])
      expect(clawdMovePose(m, 0.5, 0).pose.rich, m).toBeUndefined()
      expect(clawdMovePose(m, 0.5, 0, true).pose.rich, m).toBeDefined()
    }
  })
  it('시작과 끝은 제자리에 선 자세다 (뜨지 않고, 나가 있지 않고, 기울거나 눌리지 않는다)', () => {
    for (const m of FINE)
      for (const t of [0, CLAWD_MOVES[m]]) {
        const s = RICH[m]!(t, 0, 'clawd')
        expect(Math.abs(s.dx ?? 0), `${m} ${t} dx`).toBeLessThan(0.05)
        expect(Math.abs(s.up ?? 0), `${m} ${t} up`).toBeLessThan(0.05)
        expect(Math.abs(s.tilt ?? 0), `${m} ${t} tilt`).toBeLessThan(0.02)
        expect(Math.abs((s.sy ?? 1) - 1), `${m} ${t} sy`).toBeLessThan(0.03)
        expect(Math.abs((s.sx ?? 1) - 1), `${m} ${t} sx`).toBeLessThan(0.03)
      }
  })
  it('움직이는 동안 숫자가 멀쩡하고, 땅 밑으로 꺼지지 않고, 옆으로는 달려가는 결승 테이프만 멀리 간다', () => {
    for (const m of FINE)
      for (let i = 0; i <= 60; i++) {
        const t = (CLAWD_MOVES[m] * i) / 60
        const s = RICH[m]!(t, 0, 'clawd')
        for (const v of [s.dx ?? 0, s.up ?? 0, s.tilt ?? 0, s.sx ?? 1, s.sy ?? 1, s.turn ?? 0]) expect(Number.isFinite(v), `${m} ${t}`).toBe(true)
        expect(s.up ?? 0, `${m} ${t} up`).toBeGreaterThanOrEqual(-0.01)
        expect(s.sy ?? 1, `${m} ${t} sy`).toBeGreaterThan(0.6)
        expect(Math.abs(s.dx ?? 0), `${m} ${t} dx`).toBeLessThanOrEqual(m === 'finish' ? 12 : 2)
      }
  })
})

describe('오래 쉬다 돌아옴 (12/25)', () => {
  const now = new Date(2026, 11, 25, 9)
  const day = (ago: number, cards = 5): DayMap => ({ [dayKey(addDays(now, -ago))]: { cards, done: true } }) as DayMap
  it('마지막 공부가 며칠 전인지 센다. 오늘 했거나 기록이 없으면 0', () => {
    expect(awayDays({}, now)).toBe(0)
    expect(awayDays(day(0), now)).toBe(0)
    expect(awayDays(day(1), now)).toBe(1)
    expect(awayDays({ ...day(9), ...day(4) }, now)).toBe(4)
    expect(awayDays(day(200), now)).toBe(99)
  })
  it('사흘을 통째로 쉬어야 반긴다 (어제나 그제 쉰 것은 아니다)', () => {
    expect(awayDays(day(3), now)).toBeLessThan(AWAY_DAYS)
    expect(awayDays(day(4), now)).toBeGreaterThanOrEqual(AWAY_DAYS)
  })
  it('새 단어만 본 날도 공부한 날로 세고, 0만 남은 날은 세지 않는다 (12/27)', () => {
    const rec = (ago: number, cards: number, newWords: number): DayMap => ({ [dayKey(addDays(now, -ago))]: { cards, correct: 0, newWords, done: false } })
    // 첫날 새 단어만 보고 홈으로 왔다: 반기지 않는다
    expect(awayDays(rec(0, 0, 5), now)).toBe(0)
    // 첫날 저장하지 않고 나가 0만 남았다: 쉰 적이 없으니 반기지 않는다
    expect(awayDays(rec(0, 0, 0), now)).toBe(0)
    // 닷새 전에 새 단어만 봤다
    expect(awayDays(rec(5, 0, 3), now)).toBe(5)
    // 오늘은 0만 남았고 엿새 전에 카드를 풀었다
    expect(awayDays({ ...rec(0, 0, 0), ...rec(6, 4, 0) }, now)).toBe(6)
  })
})

describe('순간 효과 (12/25)', () => {
  it('효과마다 이름과 때가 있고 1.5초 안에 끝난다', () => {
    for (const k of Object.keys(FX_MS) as FxKind[]) {
      expect(FX_NAME[k], k).toBeTruthy()
      expect(FX_WHEN[k], k).toBeTruthy()
      expect(FX_NAME[k] + FX_WHEN[k]).not.toContain('·')
      expect(FX_MS[k], k).toBeLessThanOrEqual(1500)
    }
    // 카드마다 뜨는 윤기는 특히 짧게
    expect(FX_MS.turn).toBeLessThanOrEqual(600)
  })
  it('연속 정답 불씨는 이어질수록 늘지만 끝없이 늘지는 않는다', () => {
    expect(emberCount(3)).toBe(8)
    expect(emberCount(10)).toBeGreaterThan(emberCount(3))
    expect(emberCount(500)).toBe(18)
  })
})
