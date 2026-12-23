import { describe, expect, it } from 'vitest'
import { CLAWD_MOVES, CLAWD_MOVE_NAME, CLAWD_OUTFIT_NAME, CLAWD_POOLS, CLAWD_SEASON_MOVES, DEFAULT_CHARACTER, clawdCells, clawdMovePose, drawClawd, partyList, type ClawdMove, type ClawdOutfit, type PixelKind } from './clawd'
import { FRIEND_KINDS } from './clawdFriends'
import { CLAWD_SKINS, CLAWD_SKIN_NAME, shadeOf, tintOf, type ClawdSkin } from './clawdLooks'
import { CLAWD_MOVES2, CLAWD_MOVE_NAME2, CLAWD_MOVE_THEMES, type ClawdMove2 } from './clawdMoves'
import { back, ease, hop, seg } from './motionKit'
import { PLANT_ACT_NAME, PLANT_ACT_SEC, PLANT_H, PLANT_W, drawPlant, drawPlantAct, plantActPose, plantBloomCells, plantCells, plantTop, type PlantAct, type PlantHealth, type PlantStage } from './plant'
import { PLANT_DECO_NAME, PLANT_KIND_NAME, POT_GLAZE_NAME, POT_SHAPE_NAME, type PlantDeco, type PlantFace, type PlantKind, type PotGlaze, type PotShape } from './plantMore'
import { autoDeco, autoOutfit } from './looks'

/*
 * 12/12 캐릭터 변형 · 새 몸짓 · 입체 모습 시험.
 * 그림 코드는 fillRect 만 쓰므로, 칸을 받아 적는 가짜 캔버스로 「끝까지 그려지고 숫자가 멀쩡한지」를 본다.
 */
const KINDS: PixelKind[] = ['clawd', 'mushroom', 'hermit', 'bookworm', 'cactus', 'worm', ...FRIEND_KINDS]
const NEW = Object.keys(CLAWD_MOVES2) as ClawdMove2[]

function fakeCanvas() {
  const rects: [number, number, number, number, string][] = []
  const c = {
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number) {
      rects.push([x, y, w, h, this.fillStyle])
    },
  }
  return { c: c as unknown as CanvasRenderingContext2D, rects }
}

describe('픽셀 모션 도구', () => {
  it('박자 함수는 끝에서 제자리로 온다', () => {
    expect(ease(0)).toBe(0)
    expect(ease(1)).toBe(1)
    expect(back(1)).toBeCloseTo(1)
    // 지나쳤다 돌아오기: 가운데 어딘가에서 1 을 넘는다
    expect(Math.max(...Array.from({ length: 21 }, (_, i) => back(i / 20)))).toBeGreaterThan(1.05)
    expect(seg(0.2, 0.4, 0.6)).toBe(0)
    expect(seg(0.9, 0.4, 0.6)).toBe(1)
  })
  it('폴짝: 움츠림 → 뜸 → 착지 눌림 → 제자리', () => {
    expect(hop(0.1).sy).toBeLessThan(1)
    expect(hop(0.1).lift).toBe(0)
    expect(hop(0.45).lift).toBeGreaterThan(0.15)
    expect(hop(0.8).dust).toBeGreaterThan(0)
    expect(hop(0.8).sy).toBeLessThan(0.95)
    expect(hop(1).sy).toBeCloseTo(1)
    expect(hop(1).lift).toBe(0)
  })
})

describe('Clawd 새 몸짓 48가지', () => {
  it('이름 · 길이 · 주제가 다 있다', () => {
    expect(NEW).toHaveLength(48)
    for (const m of NEW) {
      expect(CLAWD_MOVE_NAME2[m], m).toBeTruthy()
      expect(CLAWD_MOVES[m], m).toBeGreaterThan(0)
      expect(CLAWD_MOVE_NAME[m], m).toBe(CLAWD_MOVE_NAME2[m])
    }
    const themed = Object.values(CLAWD_MOVE_THEMES).flat()
    expect(new Set(themed).size).toBe(themed.length)
    expect([...themed].sort()).toEqual([...NEW].sort())
  })
  it('새 몸짓은 모두 어느 묶음에든 들어 있다 (계절 묶음 포함)', () => {
    const used = new Set<ClawdMove>([...Object.values(CLAWD_POOLS).flat(), ...Object.values(CLAWD_SEASON_MOVES).flat()])
    for (const m of NEW) expect(used.has(m), m).toBe(true)
    for (const list of Object.values(CLAWD_SEASON_MOVES)) for (const m of list) expect(CLAWD_MOVES[m], m).toBeGreaterThan(0)
  })
  // 친구와 몸짓을 모두 도는 시험이라 친구가 늘면 오래 걸린다. 제한 시간만 늘렸다 (12/23)
  it('몸짓 내내 모든 친구가 그려진다 (평면 · 입체, 양쪽 보기)', { timeout: 20_000 }, () => {
    for (const m of NEW)
      for (const kind of KINDS)
        for (let t = 0; t <= CLAWD_MOVES[m]; t += 0.25) {
          const { pose, lift } = clawdMovePose(m, t, 2)
          // 평면은 오른쪽 보기, 입체는 왼쪽 보기로 (네 가지를 다 돌면 너무 오래 걸린다)
          for (const [depth, face] of [[0, 1], [2, -1]] as const) {
            const { c, rects } = fakeCanvas()
            drawClawd(c, 100, 100, 4, { ...pose, depth }, face, kind)
            const bad = rects.filter((r) => !Number.isFinite(r[0] + r[1] + r[2] + r[3]) || r[2] <= 0 || r[3] <= 0)
            // 까꿍은 땅속에 다 숨는 순간이 있다
            const empty = rects.length === 0 && (pose.sink ?? 0) < 8
            if (bad.length || empty || !Number.isFinite(lift)) expect.fail(`${m} ${kind} ${t.toFixed(2)}초 깊이 ${depth}: 칸 ${rects.length}개, 잘못된 칸 ${bad.length}개`)
          }
        }
  })
  it('글자 소품은 왼쪽을 봐도 바른 글자 (칠판 A)', () => {
    const { pose } = clawdMovePose('teach', 1.2, 0)
    const letter = (face: 1 | -1) => {
      const cells = clawdCells(pose, face).filter((k) => k.color === '#fff8ea' && k.r <= -2 && k.r >= -7)
      const c0 = Math.min(...cells.map((k) => k.c))
      return new Set(cells.map((k) => `${k.c - c0},${k.r}`))
    }
    expect(letter(1)).toEqual(letter(-1))
    expect(letter(1).size).toBeGreaterThan(5)
  })
  it('까꿍: 땅 아래로 내려간 칸은 잘린다', () => {
    const cells = clawdCells({ sink: 5 })
    expect(Math.max(...cells.map((k) => k.r + k.h))).toBeLessThanOrEqual(10)
    expect(clawdCells({ sink: 10 })).toHaveLength(0)
  })
  it('재주넘기: 직각으로 돌려도 칸 넓이는 그대로', () => {
    const area = (rot: number) => {
      const { c, rects } = fakeCanvas()
      drawClawd(c, 100, 100, 4, { rot }, 1)
      return rects.reduce((a, r) => a + r[2] * r[3], 0)
    }
    expect(area(1)).toBe(area(0))
    expect(area(2)).toBe(area(0))
    expect(area(3)).toBe(area(0))
  })
})

describe('Clawd 색 · 옷 · 입체', () => {
  it('색과 무늬 19가지: 이름이 있고 몸 12×8 칸을 빈틈없이 칠한다', () => {
    const skins = Object.keys(CLAWD_SKINS) as ClawdSkin[]
    expect(skins).toHaveLength(19)
    for (const s of skins) {
      expect(CLAWD_SKIN_NAME[s]).toBeTruthy()
      for (const t of [0, 0.5, 1.3]) {
        const body = clawdCells({ skin: s, skinT: t }).filter((k) => !k.z && k.r >= 0 && k.r < 8 && k.c >= 3 && k.c + k.w <= 15)
        expect(body.reduce((a, k) => a + k.w * k.h, 0), s).toBe(96)
      }
    }
  })
  it('새 옷 21가지 포함 29가지가 모두 칸을 더한다', () => {
    const outfits = Object.keys(CLAWD_OUTFIT_NAME) as ClawdOutfit[]
    expect(outfits).toHaveLength(29)
    const bare = clawdCells({}).length
    for (const o of outfits) expect(clawdCells({ outfit: o }).length, o).toBeGreaterThan(bare)
  })
  it('입체: 옆면은 보는 쪽 반대편으로만 늘어난다', () => {
    const span = (depth: number, face: 1 | -1) => {
      const { c, rects } = fakeCanvas()
      drawClawd(c, 100, 100, 4, { depth }, face)
      return [Math.min(...rects.map((r) => r[0])), Math.max(...rects.map((r) => r[0] + r[2]))]
    }
    const flat = span(0, 1)
    // 오른쪽을 보면 왼쪽(뒤)으로만 — 평면의 뒤팔 자리 안에서
    expect(span(2, 1)[1]).toBe(flat[1])
    expect(span(2, 1)[0]).toBeLessThanOrEqual(flat[0])
    expect(span(2, -1)[0]).toBe(200 - flat[1])
  })
  it('그늘 색 · 밝힌 색', () => {
    expect(shadeOf('#D77757')).not.toBe('#D77757')
    expect(shadeOf('rgba(240,244,255,0.78)')).toMatch(/^rgba\(/)
    expect(tintOf('#000000', 0.5)).toBe('#808080')
  })
  it('떨어질 땐 모자가 한 칸 늦게 따라온다', () => {
    // 폴짝(jump): 내려오는 동안 hatDy = 1
    let lag = 0
    for (let t = 0; t < 1.4; t += 0.02) if (clawdMovePose('jump', t, 0).pose.hatDy === 1) lag++
    expect(lag).toBeGreaterThan(5)
    const up = clawdCells({ outfit: 'santa', hatDy: 1 }).filter((k) => k.r < 0)
    const still = clawdCells({ outfit: 'santa' }).filter((k) => k.r < 0)
    expect(Math.min(...up.map((k) => k.r))).toBe(Math.min(...still.map((k) => k.r)) - 1)
  })
  it('자동 꾸미기: 달마다 (예전 규칙은 그대로)', () => {
    const base = { streak: 0, goal: 30, doneToday: false }
    expect(autoOutfit({ ...base, month: 12 }).outfit).toBe('santa')
    expect(autoOutfit({ ...base, month: 1 }).outfit).toBe('beanie')
    expect(autoOutfit({ ...base, month: 4 }).outfit).toBe('sprout')
    expect(autoOutfit({ ...base, month: 5 }).outfit).toBe('flowers')
    expect(autoOutfit({ ...base, month: 7 }).outfit).toBe('straw')
    expect(autoOutfit({ ...base, month: 9 }).outfit).toBeUndefined()
    expect(autoOutfit({ ...base, month: 10 }).outfit).toBe('wizard')
    expect(autoOutfit({ ...base, month: 11 }).outfit).toBe('scarf')
    expect(autoOutfit({ ...base, month: 7, doneToday: true }).outfit).toBe('grad')
    for (let m = 1; m <= 12; m++) for (const d of autoDeco(m)) expect(PLANT_DECO_NAME[d]).toBeTruthy()
  })
})

describe('화분이 변형', () => {
  const kinds = Object.keys(PLANT_KIND_NAME) as PlantKind[]
  const inGrid = (cells: { x: number; y: number }[]) => cells.every((p) => p.x >= 0 && p.x < PLANT_W && p.y >= 0 && p.y < PLANT_H)
  const FACE = '#3a2420'
  it('나무 11종 × 단계 × 건강: 칸 안에서 그려지고, 단계가 오르면 나무가 커진다', () => {
    expect(kinds).toHaveLength(12)
    for (const kind of kinds)
      for (const health of ['ok', 'thirsty', 'wilting'] as PlantHealth[]) {
        let prevTop = PLANT_H
        for (let st = 0; st <= 7; st++) {
          const cells = plantCells(st as PlantStage, health, 'smile', false, { kind })
          expect(cells.length, `${kind} ${st}`).toBeGreaterThan(40)
          expect(inGrid(cells), `${kind} ${st}`).toBe(true)
          const top = plantTop(cells)
          if (health === 'ok' && st >= 1 && st <= 6) expect(top, `${kind} ${st} 키`).toBeLessThanOrEqual(prevTop)
          prevTop = top
        }
      }
  })
  it('화분 모양 8 × 유약 5: 눈 두 칸이 그대로 보인다', () => {
    for (const shape of Object.keys(POT_SHAPE_NAME) as PotShape[])
      for (const glaze of Object.keys(POT_GLAZE_NAME) as PotGlaze[]) {
        const cells = plantCells(5, 'ok', 'smile', false, { shape, glaze })
        for (const [x, y] of [[8, 25], [8, 26], [15, 25], [15, 26]]) expect(cells.find((p) => p.x === x && p.y === y)?.c, `${shape} ${glaze}`).toBe(FACE)
        // 눈 둘레는 화분 몸 (빈칸이 아니다)
        for (const [x, y] of [[9, 26], [14, 26], [11, 27]]) expect(cells.some((p) => p.x === x && p.y === y), `${shape} ${glaze} 몸`).toBe(true)
      }
  })
  it('장식 10 · 표정 8 · 입체: 칸 안에서 모습이 달라진다', () => {
    const plain = plantCells(6, 'ok', 'smile', false, {})
    const key = (cells: { x: number; y: number; c: string }[]) => cells.map((p) => `${p.x},${p.y},${p.c}`).sort().join('|')
    for (const d of Object.keys(PLANT_DECO_NAME) as PlantDeco[]) {
      const cells = plantCells(6, 'ok', 'smile', false, { deco: [d] })
      expect(inGrid(cells), d).toBe(true)
      expect(key(cells), d).not.toBe(key(plain))
    }
    for (const f of ['wink', 'heart', 'wide', 'dizzy', 'star', 'left', 'right', 'shy'] as PlantFace[]) expect(key(plantCells(6, 'ok', 'smile', false, { face: f })), f).not.toBe(key(plain))
    const deep = plantCells(6, 'ok', 'smile', false, { depth: true })
    expect(deep.length).toBeGreaterThan(plain.length)
    expect(inGrid(deep)).toBe(true)
    // 새싹에는 나무 위 장식을 얹지 않는다
    expect(key(plantCells(1, 'ok', 'smile', false, { deco: ['star', 'lights'] }))).toBe(key(plantCells(1, 'ok', 'smile', false, {})))
  })
  it('꽃이 퐁퐁: 종류마다 꽃(열매) 수만 바뀐다', () => {
    for (const kind of kinds) {
      const full = plantCells(7, 'ok', 'smile', false, { kind })
      const none = plantBloomCells(full, 0)
      const all = plantBloomCells(full, 9)
      expect(all.length, kind).toBe(full.length)
      expect(inGrid(none), kind).toBe(true)
      if (kind !== 'monstera') expect(none.map((p) => p.c).join(), kind).not.toBe(full.map((p) => p.c).join())
    }
  })
  it('몸짓 33가지: 이름 · 길이가 있고 내내 숫자가 멀쩡하다', () => {
    const acts = Object.keys(PLANT_ACT_NAME) as PlantAct[]
    expect(acts).toHaveLength(33)
    for (const a of acts) {
      expect(PLANT_ACT_SEC[a], a).toBeGreaterThan(0)
      for (let t = 0; t <= PLANT_ACT_SEC[a]; t += 0.1) {
        const p = plantActPose(a, t)
        expect(Number.isFinite(p.sway + p.lift + p.sy + (p.dx ?? 0) + (p.sx ?? 1)), `${a} ${t}`).toBe(true)
        const cells = plantCells(7, 'ok', p.mood, p.blink, { face: p.face })
        const { c, rects } = fakeCanvas()
        drawPlant(c, cells, 100, 200, 4, { sway: p.sway, lift: p.lift, sy: p.sy, dx: p.dx, sx: p.sx, t })
        drawPlantAct(c, a, t, 100, 200, 4, plantTop(cells))
        const bad = rects.filter((r) => !Number.isFinite(r[0] + r[1] + r[2] + r[3]) || r[2] <= 0 || r[3] <= 0)
        if (bad.length || rects.length < 40) expect.fail(`${a} ${t.toFixed(1)}초: 칸 ${rects.length}개, 잘못된 칸 ${bad.length}개`)
      }
    }
  })
})

describe('홈 캐릭터 기본 (12/19)', () => {
  it('아무것도 고르지 않으면 Clawd 셋', () => {
    expect(DEFAULT_CHARACTER).toBe('clawd')
    expect(partyList({})).toEqual(['clawd', 'clawd', 'clawd'])
  })
  it('예전에 고른 캐릭터와 친구 목록은 그대로', () => {
    expect(partyList({ character: 'kiwi' })).toEqual(['kiwi', 'kiwi', 'kiwi'])
    expect(partyList({ party: [{ kind: 'kiwi', n: 2 }] })).toEqual(['kiwi', 'kiwi'])
  })
})
