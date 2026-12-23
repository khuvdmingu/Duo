// 밈 짤 장면 띠 (12/22): src/fun/memeScenes.ts 를 그대로 돌려 장면마다 여덟 컷을 PNG 로 뽑는다.
//   node scripts/meme-sheet.mjs <나올 폴더> [장면…]        (node 22.6 이상)
//   node scripts/meme-sheet.mjs <폴더> shock@0.4,0.6,1.2   # 때를 골라서
import { registerHooks } from 'node:module'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import zlib from 'node:zlib'
const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src')
registerHooks({
  resolve(spec, ctx, next) {
    const base = spec.startsWith('@/') ? path.join(SRC, spec.slice(2)) : spec.startsWith('.') && ctx.parentURL ? fileURLToPath(new URL(spec, ctx.parentURL)) : null
    if (base && !/\.[a-z]+$/.test(base) && existsSync(base + '.ts')) return { url: pathToFileURL(base + '.ts').href, shortCircuit: true }
    return next(spec, ctx)
  },
  load(url, ctx, next) {
    // 클래스 생성자 속성(readonly)이 있어 형만 지우는 것으로는 안 되고 바꿔야 한다
    return next(url, ctx)
  },
})
const M = await import('../src/fun/memeScenes.ts')
const cache = new Map()
const parse = (v) => {
  let r = cache.get(v)
  if (r) return r
  if (v[0] === '#') {
    const h = v.length === 4 ? v.slice(1).replace(/./g, '$&$&') : v.slice(1)
    r = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1]
  } else {
    const a = /\(([^)]+)\)/.exec(v)[1].split(',').map(Number)
    r = [a[0], a[1], a[2], a[3] ?? 1]
  }
  cache.set(v, r)
  return r
}
class Ctx {
  globalAlpha = 1
  fillStyle = '#000000'
  constructor(w, h, W, buf) { Object.assign(this, { w, h, W, buf, ox: 0, oy: 0, n: 0 }) }
  fillRect(x, y, w, h) {
    this.n++
    const [r, g, b, a0] = parse(this.fillStyle)
    const a = a0 * this.globalAlpha
    const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(this.w, x + w), y1 = Math.min(this.h, y + h)
    for (let j = y0; j < y1; j++) {
      let i = ((j + this.oy) * this.W + x0 + this.ox) * 3
      for (let k = x0; k < x1; k++, i += 3) {
        this.buf[i] += (r - this.buf[i]) * a
        this.buf[i + 1] += (g - this.buf[i + 1]) * a
        this.buf[i + 2] += (b - this.buf[i + 2]) * a
      }
    }
  }
}
function png(file, W, H, rgb) {
  const raw = Buffer.alloc((W * 3 + 1) * H)
  for (let y = 0; y < H; y++) Buffer.from(rgb.buffer, y * W * 3, W * 3).copy(raw, y * (W * 3 + 1) + 1)
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]); const o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(zlib.crc32(b), b.length + 4); return o }
  const hd = Buffer.alloc(13); hd.writeUInt32BE(W); hd.writeUInt32BE(H, 4); hd[8] = 8; hd[9] = 2
  writeFileSync(file, Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', hd), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
}
const [out = '.', ...want] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const w = 206, h = 458, gap = 4
for (const spec of want.length ? want : Object.keys(M.SCENES)) {
  const [id, at] = spec.split('@')
  const { len, hit } = M.SCENES[id]
  const ts = at ? at.split(',').map(Number) : [hit * 0.35, hit * 0.75, hit - 0.04, hit + 0.02, hit + 0.16, mix(hit, len, 0.35), mix(hit, len, 0.62), mix(hit, len, 0.88)]
  const W = ts.length * (w + gap), buf = new Uint8ClampedArray(W * h * 3).fill(24)
  let max = 0
  ts.forEach((t, i) => { const c = new Ctx(w, h, W, buf); c.ox = i * (w + gap); M.drawScene(c, id, t, w, h, w / 52, Math.round(h * 0.58)); max = Math.max(max, c.n) })
  png(path.join(out, `${id}.png`), W, h, buf)
  console.log(id, 'rects', max, ts.map((t) => t.toFixed(2)).join(' '))
}
function mix(a, b, k) { return a + (b - a) * k }
