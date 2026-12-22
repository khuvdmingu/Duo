// 캐릭터 시안 판 (12/12): 앱 그림 코드(src/components/clawd*.ts · plant*.ts)를 그대로 돌려 장면을 뽑는다.
//   node scripts/char-sheet.mjs <나올 폴더> [판 이름…]     (node 22.6 이상 — .ts 를 바로 읽는다)
//   → <판>.rgba (장면을 이어 붙인 RGBA) + <판>.json (크기·글자 자리). python scripts/char-sheet.py 가 PNG·움직이는 WebP 로 만든다
// 그림 코드는 fillRect 만 쓰므로 진짜 캔버스 없이 칸을 칠하는 가짜 캔버스로 충분하다.
import { registerHooks } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

// 확장자 없는 상대 import 를 .ts 로 (앱은 vite 가 해 주는 일)
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('.') && !/\.[a-z]+$/.test(spec) && ctx.parentURL) {
      const u = new URL(spec + '.ts', ctx.parentURL)
      if (existsSync(fileURLToPath(u))) return { url: u.href, shortCircuit: true }
    }
    return next(spec, ctx)
  },
})
const C = await import('../src/components/clawd.ts')
const { FRIEND_KINDS } = await import('../src/components/clawdFriends.ts')
const L = await import('../src/components/clawdLooks.ts')
const M = await import('../src/components/clawdMoves.ts')
const S = await import('../src/components/clawdSeason.ts')
const Y = await import('../src/components/stageTree.ts')
const P = await import('../src/components/plant.ts')
const PM = existsSync(new URL('../src/components/plantMore.ts', import.meta.url)) ? await import('../src/components/plantMore.ts') : {}

/* ---------- 가짜 캔버스 ---------- */
function parse(v) {
  if (v[0] === '#') {
    const h = v.length === 4 ? v.slice(1).replace(/./g, '$&$&') : v.slice(1)
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1]
  }
  const m = /rgba?\(([^)]+)\)/.exec(v)
  const a = m[1].split(',').map(Number)
  return [a[0], a[1], a[2], a[3] ?? 1]
}
class Ctx {
  constructor(w, h) {
    this.w = w
    this.h = h
    this.buf = new Uint8ClampedArray(w * h * 4)
    this.col = [0, 0, 0, 1]
    this.ox = 0
    this.oy = 0
    this.clip = [0, 0, w, h]
  }
  set fillStyle(v) {
    this.col = parse(v)
  }
  fillRect(x, y, w, h) {
    const [r, g, b, a] = this.col
    const x0 = Math.max(this.clip[0], Math.round(x + this.ox))
    const y0 = Math.max(this.clip[1], Math.round(y + this.oy))
    const x1 = Math.min(this.clip[2], Math.round(x + this.ox + w))
    const y1 = Math.min(this.clip[3], Math.round(y + this.oy + h))
    for (let yy = y0; yy < y1; yy++)
      for (let xx = x0; xx < x1; xx++) {
        const i = (yy * this.w + xx) * 4
        this.buf[i] = this.buf[i] * (1 - a) + r * a
        this.buf[i + 1] = this.buf[i + 1] * (1 - a) + g * a
        this.buf[i + 2] = this.buf[i + 2] * (1 - a) + b * a
        this.buf[i + 3] = 255
      }
  }
  // 앱 무대가 쓰는 것 중 그림 코드가 부를 수 있는 나머지 (아무 일도 안 함)
  beginPath() {}
  ellipse() {}
  fill() {}
}

/* ---------- 판 짜기 ---------- */
const BG = '#171a2b'
const TILE_BG = '#1f2338'
const GROUND = '#2b3150'
const FPS = 12
const LOOP = 6

/** 판 하나: 칸(tile)마다 draw(c, t, w, h) — (0,0) 이 칸 왼쪽 위 */
function sheet(id, title, cols, tw, th, tiles, still = false) {
  const gap = 8
  const label = 30
  const head = 44
  const rows = Math.ceil(tiles.length / cols)
  const W = gap + cols * (tw + gap)
  const H = head + rows * (th + label + gap) + gap
  const labels = [{ x: gap, y: 10, text: title, size: 20, bold: true }]
  const at = tiles.map((_, i) => ({ x: gap + (i % cols) * (tw + gap), y: head + Math.floor(i / cols) * (th + label + gap) }))
  tiles.forEach((tl, i) => labels.push({ x: at[i].x + 2, y: at[i].y + th + 5, text: tl.name, size: 13, code: tl.code }))
  const render = (timeOf) => {
    const c = new Ctx(W, H)
    c.fillStyle = BG
    c.fillRect(0, 0, W, H)
    tiles.forEach((tl, i) => {
      c.ox = at[i].x
      c.oy = at[i].y
      c.clip = [at[i].x, at[i].y, at[i].x + tw, at[i].y + th]
      c.fillStyle = TILE_BG
      c.fillRect(0, 0, tw, th)
      c.fillStyle = GROUND
      c.fillRect(0, th - 20, tw, 20)
      tl.draw(c, timeOf(tl), tw, th)
    })
    return c.buf
  }
  const frames = []
  for (let f = 0; f < (still ? 0 : FPS * LOOP); f++) {
    const tt = f / FPS
    frames.push(render((tl) => (tl.T ? Math.min(tt % (tl.T + 0.6), tl.T) : tt)))
  }
  const key = render((tl) => tl.key ?? (tl.T ? tl.T * 0.55 : 0.5))
  return { id, W, H, labels, frames, key }
}

/* ---------- Clawd ---------- */
const cIdle = (t) => {
  const m = ['look', 'wave', 'nod', 'jelly'][Math.floor(t / 2.4) % 4]
  return C.clawdMovePose(m, t % 2.4)
}
/** 칸 가운데 아래에 Clawd 하나. opt = { x, p, face, kind, pose 덮어쓰기 } */
const clawd = (c, w, h, r, opt = {}) => {
  const p = opt.p ?? 5
  C.drawClawd(c, opt.x ?? w * 0.42, h - 20 - r.lift * p * (1 / 0.075), p, { ...r.pose, ...opt.pose }, opt.face ?? 1, opt.kind ?? 'clawd')
}
const moveTile = (m, i, extra = {}) => ({
  code: extra.code ?? `M${i + 1}`,
  name: C.CLAWD_MOVE_NAME[m] ?? m,
  T: C.CLAWD_MOVES[m],
  key: extra.key,
  draw: (c, t, w, h) => clawd(c, w, h, C.clawdMovePose(m, t, 0), extra),
})

const SHEETS = {
  // 입체 모습: 평면과 나란히, 옷·친구·몸짓까지
  c3d: () => {
    const D = { depth: 2 }
    const tiles = [
      { code: '평면', name: '지금 모습', draw: (c, t, w, h) => clawd(c, w, h, cIdle(t), { x: w / 2 }) },
      { code: '입체', name: '옆면이 보이는 3/4 보기', draw: (c, t, w, h) => clawd(c, w, h, cIdle(t), { x: w / 2, pose: D }) },
      { code: '입체', name: '왼쪽 보기', draw: (c, t, w, h) => clawd(c, w, h, cIdle(t), { x: w / 2, pose: D, face: -1 }) },
      { code: '입체', name: '걷기', draw: (c, t, w, h) => clawd(c, w, h, { pose: { legs: Math.floor(t * 5) % 2 ? [1, 0, 1, 0] : [0, 1, 0, 1], depth: 2 }, lift: 0 }, { x: w / 2 }) },
      { code: '입체', name: '크게 (칸 8px)', draw: (c, t, w, h) => clawd(c, w, h, cIdle(t), { x: w / 2, p: 8, pose: D }) },
    ]
    for (const o of ['santa', 'grad', 'crown', 'wizard', 'straw', 'bunny', 'cape', 'backpack', 'scarf', 'astro'])
      tiles.push({ code: '입체+옷', name: C.CLAWD_OUTFIT_NAME[o], draw: (c, t, w, h) => clawd(c, w, h, cIdle(t), { x: w / 2, pose: { ...D, outfit: o } }) })
    for (const s of ['mint', 'rainbow', 'cow', 'melon', 'gold'])
      tiles.push({ code: '입체+색', name: L.CLAWD_SKIN_NAME[s], draw: (c, t, w, h) => clawd(c, w, h, cIdle(t), { x: w / 2, pose: { ...D, skin: s, skinT: t } }) })
    for (const [kind, name] of [['mushroom', '버섯이'], ['hermit', '꽃게'], ['bookworm', '책벌레'], ['cactus', '선인장'], ['worm', '자벌레']])
      tiles.push({ code: '입체 친구', name, draw: (c, t, w, h) => clawd(c, w, h, cIdle(t), { x: w / 2, pose: D, kind }) })
    for (const m of ['jump', 'dance', 'spin', 'sleep', 'read', 'tumble', 'write', 'lift', 'rocket', 'peek']) tiles.push(moveTile(m, 0, { code: '입체 몸짓', pose: D }))
    return sheet('c3d', 'Clawd 입체 모습 (옆면이 보이는 3/4 보기)', 5, 176, 170, tiles)
  },
  outfits: () => {
    const all = Object.keys(C.CLAWD_OUTFIT_NAME)
    const tiles = all.map((o, i) => ({ code: `옷${i + 1}`, name: C.CLAWD_OUTFIT_NAME[o], draw: (c, t, w, h) => clawd(c, w, h, cIdle(t), { x: w / 2, pose: { outfit: o } }) }))
    return sheet('outfits', `Clawd 옷·소품 ${all.length}가지 (앞 8가지는 원래 있던 것)`, 6, 144, 150, tiles)
  },
  outfits3d: () => {
    const all = Object.keys(C.CLAWD_OUTFIT_NAME)
    const tiles = all.map((o, i) => ({ code: `옷${i + 1}`, name: C.CLAWD_OUTFIT_NAME[o], draw: (c, t, w, h) => clawd(c, w, h, cIdle(t), { x: w / 2, pose: { outfit: o, depth: 2 } }) }))
    return sheet('outfits3d', `Clawd 옷·소품 ${all.length}가지 — 입체 모습`, 6, 144, 150, tiles)
  },
  skins: () => {
    const all = Object.keys(L.CLAWD_SKIN_NAME)
    const tiles = all.map((s, i) => ({ code: `색${i + 1}`, name: L.CLAWD_SKIN_NAME[s], draw: (c, t, w, h) => clawd(c, w, h, cIdle(t), { x: w / 2, pose: { skin: s, skinT: t } }) }))
    return sheet('skins', `Clawd 색과 무늬 ${all.length}가지`, 6, 144, 130, tiles)
  },
  eyes: () => {
    const all = [['open', '평소'], ['closed', '감음'], ['happy', '웃음'], ['wide', '놀람'], ['wink', '윙크 (새)'], ['heart', '하트 (새)'], ['star', '반짝 (새)'], ['dizzy', '뱅글 (새)'], ['sleepy', '졸림 (새)']]
    const tiles = all.map(([e, name], i) => ({ code: `눈${i + 1}`, name, draw: (c, t, w, h) => clawd(c, w, h, { pose: { eyes: e, sy: 1 + Math.sin(t * 2.2) * 0.012 }, lift: 0 }, { x: w / 2, p: 6 }) }))
    for (const [e, name] of all.slice(4)) tiles.push({ code: '친구', name: `버섯이 · ${name}`, draw: (c, t, w, h) => clawd(c, w, h, { pose: { eyes: e }, lift: 0 }, { x: w / 2, p: 6, kind: 'mushroom' }) })
    return sheet('eyes', 'Clawd 눈 표정 (새로 다섯)', 6, 144, 120, tiles)
  },
  movesA: () => {
    const all = Object.keys(M.CLAWD_MOVES2)
    return sheet('movesA', `Clawd 새 몸짓 ${all.length}가지 — 1/2`, 5, 176, 176, all.slice(0, 25).map((m, i) => moveTile(m, i)))
  },
  movesB: () => {
    const all = Object.keys(M.CLAWD_MOVES2)
    return sheet('movesB', `Clawd 새 몸짓 ${all.length}가지 — 2/2`, 5, 176, 176, all.slice(25).map((m, i) => moveTile(m, i + 25)))
  },
}

/* ---------- 화분이 ---------- */
const CELL = 5
/** 칸 가운데 아래에 화분이 하나 */
const plant = (c, w, h, cells, m = {}, cell = CELL) => P.drawPlant(c, cells, w / 2, h - 20, cell, m)
const pIdle = (c, t, w, h, stage, look, mood = 'smile') => {
  const cells = P.plantCells(stage, 'ok', mood, t % 3.2 < 0.12, { ...look, tick: Math.floor(t * 2) % 2 })
  plant(c, w, h, cells, { ...P.plantMotion(mood, t), t })
}
const kindSheet = (id, kinds) => () => {
  const tiles = []
  for (const k of kinds)
    for (const st of [3, 4, 5, 6, 7])
      tiles.push({ code: st === 3 ? PM.PLANT_KIND_NAME[k] : '', name: P.PLANT_STAGE_NAME[st], draw: (c, t, w, h) => pIdle(c, t, w, h, st, { kind: k }, st >= 6 ? 'grin' : 'smile') })
  return sheet(id, `화분이 나무 종류 — ${kinds.map((k) => PM.PLANT_KIND_NAME[k]).join(' · ')}`, 5, 132, 176, tiles)
}
const ALL_KINDS = Object.keys(PM.PLANT_KIND_NAME ?? {})
Object.assign(SHEETS, {
  pkindsA: kindSheet('pkindsA', ALL_KINDS.slice(0, 4)),
  pkindsB: kindSheet('pkindsB', ALL_KINDS.slice(4, 8)),
  pkindsC: kindSheet('pkindsC', ALL_KINDS.slice(8)),
  ppots: () => {
    const tiles = []
    for (const sh of Object.keys(PM.POT_SHAPE_NAME)) tiles.push({ code: '모양', name: PM.POT_SHAPE_NAME[sh], draw: (c, t, w, h) => pIdle(c, t, w, h, 5, { shape: sh }) })
    for (const p of Object.keys(P.PLANT_POT_NAME)) tiles.push({ code: '색', name: P.PLANT_POT_NAME[p], draw: (c, t, w, h) => pIdle(c, t, w, h, 5, { pot: p }) })
    for (const gz of Object.keys(PM.POT_GLAZE_NAME)) tiles.push({ code: '무늬', name: PM.POT_GLAZE_NAME[gz], draw: (c, t, w, h) => pIdle(c, t, w, h, 5, { glaze: gz, pot: gz === 'drip' ? 'navy' : gz === 'check' ? 'sky' : 'terra' }) })
    for (const [sh, p, gz] of [['round', 'navy', 'drip'], ['mug', 'lemon', 'band'], ['cup', 'rose', 'dotrim'], ['basket', 'terra', 'plain'], ['can', 'mint', 'plain'], ['box', 'lavender', 'plain']])
      tiles.push({ code: '섞기', name: `${PM.POT_SHAPE_NAME[sh]} · ${P.PLANT_POT_NAME[p]}`, draw: (c, t, w, h) => pIdle(c, t, w, h, 5, { shape: sh, pot: p, glaze: gz }) })
    for (const f of Object.keys(P.PLANT_FLOWER_NAME).slice(4)) tiles.push({ code: '꽃', name: P.PLANT_FLOWER_NAME[f], draw: (c, t, w, h) => pIdle(c, t, w, h, 7, { flower: f }) })
    return sheet('ppots', '화분 모양 8 · 색 8 · 유약 무늬 5 · 새 꽃 색 3', 6, 132, 176, tiles)
  },
  pdeco: () => {
    const tiles = []
    for (const d of Object.keys(PM.PLANT_DECO_NAME)) tiles.push({ code: '장식', name: PM.PLANT_DECO_NAME[d], draw: (c, t, w, h) => pIdle(c, t, w, h, 6, { deco: [d] }) })
    tiles.push({ code: '섞기', name: '전나무 + 전구 + 별 (12월)', draw: (c, t, w, h) => pIdle(c, t, w, h, 6, { kind: 'pine', deco: ['lights', 'star'], season: 'winter' }) })
    tiles.push({ code: '섞기', name: '분재 + 이름표 + 안경', draw: (c, t, w, h) => pIdle(c, t, w, h, 6, { kind: 'bonsai', deco: ['tag', 'glasses'], shape: 'stone' }) })
    for (const f of ['wink', 'heart', 'wide', 'dizzy', 'star', 'left', 'right', 'shy']) tiles.push({ code: '표정', name: f, draw: (c, t, w, h) => pIdle(c, t, w, h, 5, { face: f }) })
    return sheet('pdeco', '화분이 장식 10 · 새 표정 8', 6, 132, 176, tiles)
  },
  p3d: () => {
    const tiles = [
      { code: '평면', name: '지금 모습', draw: (c, t, w, h) => pIdle(c, t, w, h, 6, {}) },
      { code: '입체', name: '옆면이 보이는 모습', draw: (c, t, w, h) => pIdle(c, t, w, h, 6, { depth: true }) },
    ]
    for (const st of [1, 3, 5, 7]) tiles.push({ code: '입체', name: P.PLANT_STAGE_NAME[st], draw: (c, t, w, h) => pIdle(c, t, w, h, st, { depth: true }) })
    for (const k of ['pine', 'palm', 'willow', 'bonsai', 'bamboo', 'sunflower', 'monstera', 'cherry']) tiles.push({ code: '입체', name: PM.PLANT_KIND_NAME[k], draw: (c, t, w, h) => pIdle(c, t, w, h, 6, { kind: k, depth: true }) })
    for (const sh of ['round', 'mug', 'cup', 'box']) tiles.push({ code: '입체', name: PM.POT_SHAPE_NAME[sh], draw: (c, t, w, h) => pIdle(c, t, w, h, 5, { shape: sh, depth: true }) })
    tiles.push({
      code: '둘이',
      name: '입체 Clawd + 입체 화분이',
      draw: (c, t, w, h) => {
        clawd(c, w, h, cIdle(t), { x: w * 0.3, p: 3, pose: { depth: 2 } })
        P.drawPlant(c, P.plantCells(6, 'ok', 'smile', false, { depth: true }), w * 0.7, h - 20, 3, P.plantMotion('smile', t))
      },
    })
    return sheet('p3d', '화분이 입체 모습 (화분은 오른쪽 옆면, 나무는 그늘 면)', 6, 132, 176, tiles)
  },
})
// 화분이 새 몸짓: 움직이는 판 + 검수용 장면 띠
{
  const acts = Object.keys(PM.PLANT_ACT_NAME2 ?? {})
  const stageOf = (a) => (a === 'fruit' || a === 'letters' || a === 'petalfall' ? 7 : 6)
  const lookOf = (a) => (a === 'fruit' ? { kind: 'citrus' } : a === 'petalfall' ? { kind: 'cherry' } : a === 'leaffall' ? { season: 'autumn' } : {})
  const actDraw = (a, at) => (c, t, w, h) => {
    const u = at ?? t
    const p = P.plantActPose(a, u)
    const cells = P.plantCells(stageOf(a), 'ok', p.mood, p.blink, { ...lookOf(a), face: p.face })
    plant(c, w, h, cells, { sway: p.sway, lift: p.lift, sy: p.sy, dx: p.dx, sx: p.sx, t: u }, 4)
    P.drawPlantAct(c, a, u, w / 2, h - 20, 4, P.plantTop(cells))
  }
  SHEETS.pacts = () => sheet('pacts', `화분이 새 몸짓 ${acts.length}가지`, 5, 176, 180, acts.map((a, i) => ({ code: `P${i + 1}`, name: PM.PLANT_ACT_NAME2[a], T: PM.PLANT_ACT_SEC2[a], draw: actDraw(a) })))
  for (let s0 = 0; s0 < acts.length; s0 += 7) {
    const id = `pstrip${s0 / 7 + 1}`
    SHEETS[id] = () => {
      const tiles = []
      for (const a of acts.slice(s0, s0 + 7))
        for (let i = 0; i < 6; i++) {
          const at = (PM.PLANT_ACT_SEC2[a] * (i + 0.5)) / 6
          tiles.push({ code: i ? '' : a, name: `${i ? '' : PM.PLANT_ACT_NAME2[a] + ' '}${at.toFixed(1)}초`, draw: actDraw(a, at) })
        }
      return sheet(id, `화분이 새 몸짓 장면 띠 ${s0 / 7 + 1}`, 6, 146, 176, tiles, true)
    }
  }
}
// 12/22 새 친구 · 계절 몸짓 · 둘이 하는 눈싸움 · 크리스마스 화분이
{
  const PALS = ['hermit', ...FRIEND_KINDS]
  const EYES = [['평소', {}], ['감음', { eyes: 'closed' }], ['웃음', { eyes: 'happy' }], ['놀람, 만세', { eyes: 'wide', cheer: true }], ['앉기', { sit: true }], ['걷기', { legs: [1, 0, 1, 0] }], ['볼터치', { blush: true, eyes: 'happy' }], ['입체', { depth: 2 }]]
  SHEETS.friends = () => {
    const tiles = []
    for (const kind of PALS)
      for (const [name, pose] of EYES) tiles.push({ code: name === '평소' ? C.CHARACTER_NAME[kind] : '', name, draw: (c, _t, w, h) => clawd(c, w, h, { pose, lift: 0 }, { x: w / 2, p: 6, kind }) })
    return sheet('friends', '꽃게와 새 친구 여섯', 8, 132, 116, tiles, true)
  }
  SHEETS.season = () => {
    const all = Object.keys(S.CLAWD_MOVES3).filter((m) => !S.PAIR_ONLY.includes(m) && !S.TREE_ONLY.includes(m))
    return sheet('season', `계절 몸짓 ${all.length}가지`, 5, 190, 170, all.map((m, i) => moveTile(m, i, { x: 74, kind: ['clawd', ...PALS][i % 8] })))
  }
  // 연말 트리: 무대와 같은 자리에 친구를 세우고 장식 달기 · 구경 (12/23)
  SHEETS.tree = () => {
    const spot = (kind, m, hung, year, seed) => ({
      code: C.CHARACTER_NAME[kind],
      name: C.CLAWD_MOVE_NAME[m] + (year ? ' (새해 첫 주)' : ''),
      T: C.CLAWD_MOVES[m],
      key: m === 'trim' ? Y.TRIM_THROW + 0.25 : 2.6,
      draw: (c, t, w, h) => {
        const p = 6
        const G = h - 20
        const tx = w - (Y.TREE_W / 2 + 1) * p
        const landed = m === 'trim' && t >= Y.TRIM_LAND
        const s = { hung: hung + (landed ? 1 : 0), flash: m === 'trim' ? Math.max(0, landed ? 0.8 - (t - Y.TRIM_LAND) : 0) : Math.max(0, 1.6 - t), pop: landed ? Math.max(0, 0.7 - (t - Y.TRIM_LAND)) : 0, full: 0 }
        Y.drawTree(c, tx, G, p, s, t, year)
        const x = tx - 15.5 * p
        clawd(c, w, h, C.clawdMovePose(m, t, seed), { x, p, kind })
        if (m === 'trim' && t >= Y.TRIM_THROW && t < Y.TRIM_LAND) Y.drawFlyingBauble(c, tx, G, p, [x + p * 7, G - p * 13], hung, (t - Y.TRIM_THROW) / (Y.TRIM_LAND - Y.TRIM_THROW))
      },
    })
    return sheet('tree', '연말 트리', 3, 250, 190, [spot('clawd', 'trim', 4, 0, 4), spot('penguin', 'treegaze', 7), spot('chick', 'trim', 9, 0, 1), spot('hermit', 'treegaze', 10), spot('reindeer', 'trim', 6, 2027, 2), spot('octopus', 'treegaze', 10, 2027)])
  }
  SHEETS.pair = () => {
    const duo = (a, b, gap) => ({
      code: '눈싸움',
      name: `${C.CHARACTER_NAME[a]} 대 ${C.CHARACTER_NAME[b]}`,
      T: C.CLAWD_MOVES.snowfight,
      key: 1.45,
      draw: (c, t, w, h) => {
        const p = 5
        const x0 = 70
        clawd(c, w, h, C.clawdMovePose('snowfight', t, 0), { x: x0, p, kind: a, pose: { gap } })
        clawd(c, w, h, C.clawdMovePose('snowback', t, 0), { x: x0 + gap * p, p, kind: b, face: -1, pose: { gap } })
      },
    })
    return sheet('pair', '둘이 하는 눈싸움', 2, 400, 150, [duo('clawd', 'snowman', 48), duo('penguin', 'reindeer', 40), duo('hermit', 'chick', 34), duo('octopus', 'pumpkin', 48)])
  }
  SHEETS.pxmas = () => {
    const tiles = []
    for (const st of [3, 4, 5, 6, 7]) tiles.push({ code: '트리', name: P.PLANT_STAGE_NAME[st], draw: (c, t, w, h) => pIdle(c, t, w, h, st, { kind: 'xmas', shape: 'gift', pot: 'red', deco: ['gifts'], season: 'winter' }, 'grin') })
    for (const [name, look] of [
      ['12월 자동 장식', { kind: 'xmas', deco: ['lights', 'star', 'gifts'], season: 'winter' }],
      ['빨강 화분', { kind: 'xmas', pot: 'red' }],
      ['지팡이 사탕 무늬', { kind: 'xmas', pot: 'red', glaze: 'candy' }],
      ['지팡이 사탕 장식', { kind: 'xmas', pot: 'cream', deco: ['candycane'] }],
      ['둥근 나무 12월', { deco: ['lights', 'star', 'gifts'], season: 'winter' }],
      ['하늘색 선물 상자', { shape: 'gift', pot: 'sky' }],
      ['입체', { kind: 'xmas', shape: 'gift', pot: 'red', depth: true, deco: ['gifts'] }],
    ])
      tiles.push({ code: '차림', name, draw: (c, t, w, h) => pIdle(c, t, w, h, 7, look, 'smile') })
    return sheet('pxmas', '크리스마스 화분이', 6, 132, 176, tiles)
  }
  const all = Object.keys(S.CLAWD_MOVES3)
  for (let s0 = 0; s0 < all.length; s0 += 7) {
    const id = `sstrip${s0 / 7 + 1}`
    SHEETS[id] = () => {
      const tiles = []
      for (const m of all.slice(s0, s0 + 7))
        for (let i = 0; i < 8; i++) {
          const at = (C.CLAWD_MOVES[m] * (i + 0.5)) / 8
          tiles.push({ code: i ? '' : m, name: `${i ? '' : C.CLAWD_MOVE_NAME[m] + ' '}${at.toFixed(1)}초`, draw: (c, _t, w, h) => clawd(c, w, h, C.clawdMovePose(m, at, 0), { p: 4, x: 58, kind: process.env.KIND || 'clawd', pose: process.env.DEPTH ? { depth: 2 } : {} }) })
        }
      return sheet(id, `계절 몸짓 장면 띠 ${s0 / 7 + 1}`, 8, 156, 130, tiles, true)
    }
  }
}
// 장면 띠 (검수용): 새 몸짓마다 여섯 장면을 한 줄로 — strip1, strip2 … (한 판에 여덟 몸짓)
{
  const all = Object.keys(M.CLAWD_MOVES2)
  for (let s0 = 0; s0 < all.length; s0 += 8) {
    const id = `strip${s0 / 8 + 1}`
    SHEETS[id] = () => {
      const tiles = []
      for (const m of all.slice(s0, s0 + 8))
        for (let i = 0; i < 6; i++) {
          const at = (C.CLAWD_MOVES[m] * (i + 0.5)) / 6
          tiles.push({ code: i ? '' : m, name: `${i ? '' : C.CLAWD_MOVE_NAME[m] + ' '}${at.toFixed(1)}초`, key: at, T: 1, draw: (c, _t, w, h) => clawd(c, w, h, C.clawdMovePose(m, at, 0), { p: 4, kind: process.env.KIND || 'clawd', pose: process.env.DEPTH ? { depth: 2 } : {} }) })
        }
      return sheet(id, `새 몸짓 장면 띠 ${s0 / 8 + 1}`, 6, 146, 150, tiles, true)
    }
  }
}

const outDir = process.argv[2] ?? 'char-out'
const pick = process.argv.slice(3)
mkdirSync(outDir, { recursive: true })
for (const id of pick.length ? pick : Object.keys(SHEETS)) {
  if (!SHEETS[id]) {
    console.error(`모르는 판: ${id} (있는 판: ${Object.keys(SHEETS).join(' ')})`)
    continue
  }
  const s = SHEETS[id]()
  const all = Buffer.concat([Buffer.from(s.key.buffer), ...s.frames.map((f) => Buffer.from(f.buffer))])
  writeFileSync(path.join(outDir, `${id}.rgba`), all)
  writeFileSync(path.join(outDir, `${id}.json`), JSON.stringify({ id, w: s.W, h: s.H, frames: s.frames.length, fps: FPS, labels: s.labels }))
  console.log(`${id}: ${s.W}×${s.H}, ${s.frames.length}장`)
}
