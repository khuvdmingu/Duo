import { describe, expect, it } from 'vitest'
import { CLAWD_MOVES, clawdMovePose, drawClawd, type ClawdMove, type PixelKind } from '../components/clawd'
import { RICH } from '../components/clawdRich'
import { FEEL_MOMENTS } from '../components/clawdFeel'
import { PLANT_ACT_SEC, plantActPose, type PlantAct } from '../components/plant'
import { frontArm } from './body'
import { fineLayer, finePlant } from './fine'

/*
 * 촘촘한 층 (12/25): 예전 판은 그대로이고, 촘촘한 판은 같은 몸짓에 사이 장면만 더하는지 본다.
 */
const MOVES = (Object.keys(CLAWD_MOVES) as ClawdMove[]).filter((m) => !RICH[m])
const FEEL = FEEL_MOMENTS.flatMap((g) => g.moves as ClawdMove[])
const KINDS: PixelKind[] = ['clawd', 'mushroom', 'hermit', 'cactus', 'worm']

function fakeCanvas() {
  let n = 0
  let bad = 0
  const c = {
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number) {
      n++
      if (!Number.isFinite(x + y + w + h) || w <= 0 || h <= 0) bad++
    },
  }
  return { c: c as unknown as CanvasRenderingContext2D, count: () => n, bad: () => bad }
}

describe('촘촘한 층', () => {
  it('예전 판(단순하게)은 달라지지 않는다: 촘촘한 층의 흔적이 없다', () => {
    for (const m of MOVES) for (const t of [0, 0.4, 1.1]) expect(clawdMovePose(m, t, 0).pose.auto, m).toBeUndefined()
  })
  it('같은 몸짓, 같은 시각이면 늘 같은 모습', () => {
    for (const m of FEEL) expect(clawdMovePose(m, 0.73, 2, true)).toEqual(clawdMovePose(m, 0.73, 2, true))
  })
  it('뜬 높이와 길이는 그대로다 (무대의 자리와 박자가 안 바뀐다)', () => {
    for (const m of MOVES)
      for (let t = 0; t <= CLAWD_MOVES[m]; t += 0.21) {
        const a = clawdMovePose(m, t, 1)
        const b = clawdMovePose(m, t, 1, true)
        expect(b.lift, `${m} ${t}`).toBe(a.lift)
        expect(b.pose.u).toBe(a.pose.u)
      }
  })
  it('팔은 반 칸 사이 장면을 지난다 (주먹 불끈을 층으로 볼 때)', () => {
    // 주먹 불끈은 새로 그린 장면이 따로 생겨서(12/25 저녁에 합침) 앱에서는 그 장면이 나온다. 층은 'layer' 로 본다
    const seen = new Set<number>()
    for (let t = 0; t < CLAWD_MOVES.fist; t += 1 / 60) seen.add(frontArm(clawdMovePose('fist', t, 0, 'layer').pose))
    expect([...seen].some((v) => v % 1 !== 0)).toBe(true)
  })
  it("장면을 새로 그린 몸짓: 촘촘하게면 그 장면으로, 'layer' 면 사이 장면 층으로 (견주기 화면)", () => {
    const both = FEEL.filter((m) => RICH[m])
    expect(both.length).toBeGreaterThan(0)
    for (const m of both)
      for (let t = 0; t <= CLAWD_MOVES[m]; t += 0.37) {
        expect(clawdMovePose(m, t, 3, true).pose.rich, m).toBeDefined()
        const { pose, lift } = clawdMovePose(m, t, 3, 'layer')
        expect(pose.rich, m).toBeUndefined()
        expect(lift, `${m} ${t}`).toBe(clawdMovePose(m, t, 3).lift)
        for (const kind of KINDS) {
          const f = fakeCanvas()
          drawClawd(f.c, 100, 100 - lift * 60, 4, pose, 1, kind)
          if (f.bad() || (f.count() === 0 && (pose.sink ?? 0) < 8)) expect.fail(`${m} ${kind} ${t.toFixed(2)}초: 칸 ${f.count()}개, 잘못된 칸 ${f.bad()}개`)
        }
      }
  })
  it('뛰기 전에 움츠리고, 닿으면 눌리고 먼지 진행이 생긴다 (깜짝)', () => {
    // 깜짝(surprise)은 처음 0.36초 동안 폴짝 뛴다
    const T = CLAWD_MOVES.surprise
    const at = (x: number) => clawdMovePose('surprise', x, 0)
    let crouch = false
    let land = false
    for (let t = 0; t < T; t += 1 / 120) {
      const r = fineLayer((x) => ({ pose: at(x).pose, lift: at(x).lift }), t, T)
      if (!r.pose.auto?.air && r.pose.auto?.off !== undefined && (r.pose.sy ?? 1) < 0.99) crouch = true
      if (r.pose.auto?.land !== undefined) land = true
    }
    expect(land).toBe(true)
    // 처음부터 떠오르는 몸짓이라 예비 구간이 없을 수 있다: 있으면 눌려 있어야 한다
    expect(crouch || at(0.01).lift > 0).toBe(true)
  })
  it('모든 몸짓이 모든 친구로 끝까지 그려진다 (촘촘하게, 양쪽 보기)', () => {
    for (const m of MOVES)
      for (const kind of KINDS)
        for (let t = 0; t <= CLAWD_MOVES[m]; t += 0.37) {
          const { pose, lift } = clawdMovePose(m, t, 3, true)
          const f = fakeCanvas()
          drawClawd(f.c, 100, 100 - lift * 60, 4, pose, t % 0.74 < 0.37 ? 1 : -1, kind)
          if (f.bad() || !Number.isFinite(lift) || (f.count() === 0 && (pose.sink ?? 0) < 8)) expect.fail(`${m} ${kind} ${t.toFixed(2)}초: 칸 ${f.count()}개, 잘못된 칸 ${f.bad()}개`)
        }
  })
  it('뛰는 높이는 예전 판과 같다 (바닥을 두 번 올리지 않는다)', () => {
    // 그린 칸의 맨 위를 잰다. 부르는 쪽이 하듯 뜬 높이만큼 바닥을 올려서 준다
    const top = (m: ClawdMove, t: number, fine: boolean) => {
      const { pose, lift } = clawdMovePose(m, t, 0, fine)
      let min = Infinity
      const c = { fillStyle: '', fillRect: (_x: number, y: number) => void (min = Math.min(min, y)) } as unknown as CanvasRenderingContext2D
      drawClawd(c, 200, 400 - (lift * 4) / 0.075, 4, pose, 1, 'clawd')
      return { min, lift }
    }
    let seen = 0
    for (const m of MOVES)
      for (let t = 0.05; t <= CLAWD_MOVES[m]; t += 0.11) {
        const old = top(m, t, false)
        // 꽤 높이 뜬 장면만 (네 칸 넘게): 두 번 올리면 여기서 크게 벌어진다
        if (old.lift < 0.3) continue
        const fine = top(m, t, true)
        if (fine.lift < 0.3) continue
        seen++
        // 기울기와 늘어남, 예비 동작의 시간 차만큼은 달라도 된다 (네 칸 = 16px)
        expect(Math.abs(fine.min - old.min - (old.lift - fine.lift) * 4 / 0.075), `${m} ${t.toFixed(2)}초`).toBeLessThanOrEqual(16)
      }
    expect(seen).toBeGreaterThan(5)
  })
  it('화분이: 흔들림과 눌림만 바뀌고 나머지는 그대로', () => {
    for (const a of Object.keys(PLANT_ACT_SEC) as PlantAct[])
      for (let t = 0; t <= PLANT_ACT_SEC[a]; t += 0.23) {
        const base = plantActPose(a, t)
        const fine = finePlant((x) => plantActPose(a, x), t, PLANT_ACT_SEC[a])
        expect(Number.isFinite(fine.sway + fine.sy), `${a} ${t}`).toBe(true)
        expect(fine.lift).toBe(base.lift)
        expect(fine.mood).toBe(base.mood)
        expect(Math.abs(fine.sy - base.sy), `${a} ${t} 눌림`).toBeLessThan(0.12)
      }
  })
})
