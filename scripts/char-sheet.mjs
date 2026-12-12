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
const L = await import('../src/components/clawdLooks.ts')
const M = await import('../src/components/clawdMoves.ts')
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
function sheet(id, title, cols, tw, th, tiles) {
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
  for (let f = 0; f < FPS * LOOP; f++) {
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
    for (const [kind, name] of [['mushroom', '버섯이'], ['hermit', '소라게'], ['bookworm', '책벌레'], ['cactus', '선인장'], ['worm', '자벌레']])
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
  ...(PM.plantSheets ? PM.plantSheets({ sheet, P, PM, C, clawd, cIdle }) : {}),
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
