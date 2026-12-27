// 캐릭터 도구 (12/23): 앱 그림 코드를 그대로 돌려 PNG 로 뽑는다. 파이썬도 브라우저도 필요 없다 (node 22.6 이상)
//   node scripts/charkit.mjs board <나올.png> [친구,…|@food|@all]     친구마다 여러 자세 (새 친구를 만들고 맨 먼저 본다)
//   node scripts/charkit.mjs strip <나올.png> <몸짓> [친구,…] [fps] [칸 px]   몸짓 하나의 연속 장면 (촘촘하게). 뒤에 plain 을 붙이면 단순하게
//   node scripts/charkit.mjs check [친구,…]                           규격 검사 (src/charkit/check.ts)
//   LIGHT=1 을 앞에 두면 밝은 화면 바탕에 그린다
//   DRAFT=1 을 앞에 두면 시안(src/charkit/drafts)의 친구도 쓴다
import { registerHooks } from 'node:module'
import { existsSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'

registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('.') && !/\.[a-z]+$/.test(spec) && ctx.parentURL) {
      const u = new URL(spec + '.ts', ctx.parentURL)
      if (existsSync(fileURLToPath(u))) return { url: u.href, shortCircuit: true }
    }
    return next(spec, ctx)
  },
})
// 시안은 clawd.ts 가 자리표를 베껴 가기 전에 끼워야 한다
const F = await import('../src/components/clawdFriends.ts')
if (process.env.DRAFT) {
  const { DRAFTS } = await import('../src/charkit/drafts/index.ts')
  F.registerDrafts(DRAFTS)
}
const C = await import('../src/components/clawd.ts')

/* ---------- 가짜 캔버스와 PNG ---------- */
const LIGHT = !!process.env.LIGHT
const hex = new Map()
const parse = (v) => {
  let c = hex.get(v)
  if (c) return c
  if (v[0] === '#') {
    const h = v.length === 4 ? v.slice(1).replace(/./g, '$&$&') : v.slice(1)
    c = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1]
  } else {
    const a = /\(([^)]+)\)/.exec(v)[1].split(',').map(Number)
    c = [a[0], a[1], a[2], a[3] ?? 1]
  }
  hex.set(v, c)
  return c
}
class Board {
  constructor(cols, rows, tw, th) {
    Object.assign(this, { cols, tw, th, W: cols * tw, H: rows * th, ox: 0, oy: 0, col: [0, 0, 0, 1] })
    this.buf = Buffer.alloc(this.W * this.H * 4, 255)
  }
  set fillStyle(v) {
    this.col = parse(v)
  }
  fillRect(x, y, w, h) {
    const x0 = Math.max(0, Math.round(x)), x1 = Math.min(this.tw, Math.round(x + w))
    const y0 = Math.max(0, Math.round(y)), y1 = Math.min(this.th, Math.round(y + h))
    const [r, g, b, a] = this.col
    for (let v = y0; v < y1; v++)
      for (let u = x0; u < x1; u++) {
        const i = ((this.oy + v) * this.W + this.ox + u) * 4
        this.buf[i] += (r - this.buf[i]) * a
        this.buf[i + 1] += (g - this.buf[i + 1]) * a
        this.buf[i + 2] += (b - this.buf[i + 2]) * a
      }
  }
  beginPath() {}
  ellipse() {}
  fill() {}
  /** 칸 하나를 열고 바탕과 땅을 칠한다. 땅의 높이를 돌려준다 */
  tile(i, j, ground) {
    this.ox = i * this.tw
    this.oy = j * this.th
    this.fillStyle = LIGHT ? '#F3F4F7' : (i + j) % 2 ? '#1a1d2b' : '#1f2338'
    this.fillRect(0, 0, this.tw, this.th)
    this.fillStyle = LIGHT ? '#DDE0E8' : '#2b3150'
    this.fillRect(0, this.th - ground, this.tw, ground)
    return this.th - ground
  }
  save(file) {
    const crcT = Array.from({ length: 256 }, (_, n) => {
      for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
      return n >>> 0
    })
    const crc = (b) => {
      let c = 0xffffffff
      for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8)
      return (c ^ 0xffffffff) >>> 0
    }
    const chunk = (type, data) => {
      const body = Buffer.concat([Buffer.from(type), data])
      const out = Buffer.alloc(body.length + 8)
      out.writeUInt32BE(data.length, 0)
      body.copy(out, 4)
      out.writeUInt32BE(crc(body), body.length + 4)
      return out
    }
    const raw = Buffer.alloc((this.W * 4 + 1) * this.H)
    for (let y = 0; y < this.H; y++) this.buf.copy(raw, y * (this.W * 4 + 1) + 1, y * this.W * 4, (y + 1) * this.W * 4)
    const head = Buffer.alloc(13)
    head.writeUInt32BE(this.W, 0)
    head.writeUInt32BE(this.H, 4)
    head.set([8, 6, 0, 0, 0], 8)
    writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]))
    console.log(`${file} (${this.W}×${this.H})`)
  }
}

const ALL = ['clawd', 'mushroom', 'hermit', 'bookworm', 'cactus', 'worm', ...Object.keys(F.FRIENDS)]
const kindsOf = (v = '@all') => (v === '@all' ? ALL : v[0] === '@' ? Object.keys(F.FRIENDS).filter((k) => F.FRIENDS[k].group === v.slice(1)) : v.split(','))

const [cmd, ...a] = process.argv.slice(2)
if (cmd === 'board') {
  const kinds = kindsOf(a[1])
  const p = 6
  const act = (m, t, fine) => () => C.clawdMovePose(m, t, 0, fine)
  const still = (pose) => () => ({ pose, lift: 0 })
  const POSES = [
    still({}), still({ eyes: 'happy', armF: 2, armB: 2, blush: true }), still({ legs: [1, 0, 1, 0], armF: 1 }), still({ sit: true, eyes: 'closed' }), still({ eyes: 'wide', armF: -1, armB: -1, look: 1 }),
    act('snack', 1), act('idea', 0.8), still({ depth: 2 }), act('skate', 1.3, true), act('skate', 4.3, true),
  ]
  const b = new Board(POSES.length, kinds.length, 24 * p, 26 * p)
  kinds.forEach((kind, j) => POSES.forEach((f, i) => {
    const G = b.tile(i, j, p * 1.5)
    const r = f()
    C.drawClawd(b, b.tw * (i === 8 ? 0.36 : 0.47), G - (r.lift * p) / 0.075, p, r.pose, 1, kind)
  }))
  b.save(a[0])
} else if (cmd === 'strip') {
  const [out, m, ks = 'clawd', fps = 6, px = 4, plain] = a
  const kinds = kindsOf(ks)
  const p = +px
  const T = C.moveSec(m, !plain)
  const n = Math.floor(T * fps) + 1
  const cols = kinds.length > 1 ? n : Math.min(n, 8)
  const per = Math.ceil(n / cols)
  const b = new Board(cols, per * kinds.length, 46 * p, 26 * p)
  kinds.forEach((kind, k) => {
    for (let i = 0; i < n; i++) {
      const G = b.tile(i % cols, k * per + Math.floor(i / cols), p * 2)
      const r = C.clawdMovePose(m, i / fps, 0, !plain)
      C.drawClawd(b, b.tw * 0.42, G - (r.lift * p) / 0.075, p, r.pose, 1, kind)
    }
  })
  b.save(out)
} else if (cmd === 'check') {
  const { checkFriend } = await import('../src/charkit/check.ts')
  let bad = 0
  for (const kind of kindsOf(a[0]).filter((k) => F.FRIENDS[k])) {
    const list = checkFriend(kind, F.FRIENDS[kind])
    bad += list.length
    console.log(`${list.length ? '✗' : '✓'} ${F.FRIENDS[kind].name} (${kind})${list.map((x) => `\n    ${x}`).join('')}`)
  }
  process.exitCode = bad ? 1 : 0
} else console.log('board | strip | check. 쓰는 법은 이 파일 맨 위')
