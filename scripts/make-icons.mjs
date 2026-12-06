// 앱 아이콘(PNG) 만들기: 어두운 바탕에 굵은 D. 외부 도구 없이 zlib 으로 PNG 를 쓴다.
// 실행: pnpm icons  →  public/icon-192.png, icon-512.png, icon-maskable-512.png
import fs from 'node:fs'
import zlib from 'node:zlib'

const BG = [24, 28, 44]
const FG = [140, 158, 255]
const DOT = [240, 178, 90]

function crc32(buf) {
  let c, crc = 0xffffffff
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x, y)
      const o = y * (size * 4 + 1) + 1 + x * 4
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

// 좌표는 0~1. 둥근 사각형 바탕, 굵은 D, 주황 점
function shape(u, v, { rounded, scale, circle = false, transparent = false }) {
  const inRound = (() => {
    if (circle) return (u - 0.5) ** 2 + (v - 0.5) ** 2 <= 0.25
    if (!rounded) return true
    const r = 0.22
    const dx = Math.max(r - u, u - (1 - r), 0)
    const dy = Math.max(r - v, v - (1 - r), 0)
    return dx * dx + dy * dy <= r * r
  })()
  if (!inRound) return null
  // 중심 기준으로 축소
  const x = (u - 0.5) / scale + 0.5
  const y = (v - 0.5) / scale + 0.5
  const D = (x0, x1, h, cy) => {
    if (Math.abs(y - cy) > h) return false
    if (x >= x0 && x <= x1) return true
    return x > x1 && (x - x1) ** 2 + (y - cy) ** 2 <= h * h
  }
  const outer = D(0.27, 0.47, 0.3, 0.5)
  const inner = D(0.39, 0.47, 0.17, 0.5)
  if ((x - 0.7) ** 2 + (y - 0.27) ** 2 <= 0.055 ** 2) return DOT
  if (outer && !inner) return FG
  return transparent ? null : BG
}

function render(size, opts) {
  const S = 4 // 4x4 슈퍼샘플링
  return png(size, (px, py) => {
    let r = 0, g = 0, b = 0, a = 0
    for (let sy = 0; sy < S; sy++)
      for (let sx = 0; sx < S; sx++) {
        const c = shape((px + (sx + 0.5) / S) / size, (py + (sy + 0.5) / S) / size, opts)
        if (c) { r += c[0]; g += c[1]; b += c[2]; a += 255 }
      }
    const n = S * S
    return a ? [Math.round(r / (a / 255)), Math.round(g / (a / 255)), Math.round(b / (a / 255)), Math.round(a / n)] : [0, 0, 0, 0]
  })
}

const out = (f) => new URL(`../public/${f}`, import.meta.url)
fs.mkdirSync(new URL('../public/', import.meta.url), { recursive: true })
fs.writeFileSync(out('icon-192.png'), render(192, { rounded: true, scale: 1 }))
fs.writeFileSync(out('icon-512.png'), render(512, { rounded: true, scale: 1 }))
// 마스커블: 안드로이드가 원·둥근 사각으로 잘라 내므로 꽉 채우고 글자를 안쪽 60%에
fs.writeFileSync(out('icon-maskable-512.png'), render(512, { rounded: false, scale: 0.72 }))
fs.writeFileSync(
  out('favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="rgb(${BG})"/><path d="M17.3 13.4h12.8a19.2 19.2 0 0 1 0 38.4H17.3z M25 24.6v16.2h5.1a8.1 8.1 0 0 0 0-16.2z" fill="rgb(${FG})" fill-rule="evenodd"/><circle cx="44.8" cy="17.3" r="3.5" fill="rgb(${DOT})"/></svg>`,
)
console.log('웹 아이콘 4개를 public/ 에 썼습니다.')

// 안드로이드 앱 아이콘 (android/ 가 있을 때만)
const res = new URL('../android/app/src/main/res/', import.meta.url)
if (fs.existsSync(res)) {
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
  for (const [d, k] of Object.entries(dens)) {
    const dir = new URL(`mipmap-${d}/`, res)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(new URL('ic_launcher.png', dir), render(Math.round(48 * k), { rounded: true, scale: 1 }))
    fs.writeFileSync(new URL('ic_launcher_round.png', dir), render(Math.round(48 * k), { circle: true, scale: 0.9 }))
    // 적응형 아이콘 앞면: 108dp 중 가운데 66dp 안전 영역에 글자를 둔다
    fs.writeFileSync(new URL('ic_launcher_foreground.png', dir), render(Math.round(108 * k), { scale: 0.62, transparent: true }))
  }
  fs.writeFileSync(
    new URL('values/ic_launcher_background.xml', res),
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#${BG.map((c) => c.toString(16).padStart(2, '0')).join('')}</color>
</resources>
`,
  )
  // 알림 아이콘: 흰색 단색 벡터
  fs.writeFileSync(
    new URL('drawable/ic_stat_duo.xml', res),
    `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="64" android:viewportHeight="64">
  <path android:fillColor="#FFFFFFFF" android:fillType="evenOdd" android:pathData="M17.3,13.4h12.8a19.2,19.2 0,0 1,0 38.4H17.3z M25,24.6v16.2h5.1a8.1,8.1 0,0 0,0 -16.2z"/>
  <path android:fillColor="#FFFFFFFF" android:pathData="M44.8,17.3m-3.5,0a3.5,3.5 0,1 1,7 0a3.5,3.5 0,1 1,-7 0"/>
</vector>
`,
  )
  console.log('안드로이드 아이콘(5개 밀도 × 3종)과 알림 아이콘을 썼습니다.')
}
