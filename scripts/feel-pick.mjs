// 감성 요소 고르기 화면(dev/feel.html)을 파일 하나로 뽑는다 (12/25). 서버 없이 더블클릭으로 열린다
//   node scripts/feel-pick.mjs <나올.html> [그림 목록.json]
//   PAGE=fine node scripts/feel-pick.mjs <나올.html>     촘촘한 판 나란히 보기(dev/fine.html)를 같은 방식으로 뽑는다
//   그림 목록: { "base": "cells/", "groups": [{ "title", "note", "wide"?, "items": [{ "file", "name" }] }] }
//   그림은 저장소에 넣지 않는다. 목록 파일이 있는 폴더의 base 에서 읽어 나올 파일 안에 담는다 (폰으로 보내도 그림이 보이게)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const [out, artFile] = process.argv.slice(2)
/** 뽑을 화면 (dev/<이름>.html) */
const pageName = /^[a-z]+$/.test(process.env.PAGE ?? '') ? process.env.PAGE : 'feel'
if (!out) {
  console.error('쓰는 법: node scripts/feel-pick.mjs <나올.html> [그림 목록.json]')
  process.exit(1)
}
const res = await build({
  configFile: false,
  root,
  logLevel: 'warn',
  publicDir: false,
  define: { __OX_VERSION__: '""' },
  resolve: { alias: { '@': path.join(root, 'src') } },
  plugins: [react(), tailwindcss()],
  // 화면이 끌어오는 코드 가운데 나중에 불러오는 조각(import())이 있어도 한 덩어리로 묶는다
  build: { write: false, cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 1e5, rollupOptions: { input: path.join(root, `dev/${pageName}.html`), output: { codeSplitting: false } } },
})
const files = (Array.isArray(res) ? res : [res]).flatMap((r) => r.output)
const text = (f) => (f.type === 'chunk' ? f.code : typeof f.source === 'string' ? f.source : Buffer.from(f.source).toString('utf8'))
const html = files.find((f) => f.fileName.endsWith('.html'))
const js = files.filter((f) => f.type === 'chunk')
const css = files.filter((f) => f.fileName.endsWith('.css'))
if (!html || js.length !== 1) throw new Error(`파일 하나로 묶지 못했어요 (html ${html ? 1 : 0}, js ${js.length})`)
// 글꼴은 조각이 많아 넣지 않는다 (기기 글꼴로 보인다)
const style = css.map(text).join('\n').replace(/@font-face\s*\{[^}]*\}/g, '')
const MIME = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' }
function readArt(file) {
  const list = JSON.parse(fs.readFileSync(file, 'utf8'))
  for (const g of list.groups)
    for (const it of g.items) {
      const f = path.join(path.dirname(file), list.base, it.file)
      it.src = `data:${MIME[path.extname(f).toLowerCase()] ?? 'application/octet-stream'};base64,${fs.readFileSync(f).toString('base64')}`
    }
  return list
}
const art = artFile ? `<script>window.FEEL_ART = ${JSON.stringify(readArt(artFile)).replace(/</g, '\\u003c')}</script>` : ''
const page = text(html)
  .replace(/<link[^>]+rel="stylesheet"[^>]*>/g, '')
  .replace(/<script[^>]+type="module"[^>]*><\/script>/, () => `<style>${style}</style>${art}<script type="module">${text(js[0]).replace(/<\/script/g, '<\\/script')}</script>`)
if (!page.includes('<script type="module">')) throw new Error('스크립트를 넣을 자리를 못 찾았어요')
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true })
fs.writeFileSync(out, page)
console.log(`${out} ${(page.length / 1024).toFixed(0)}KB${artFile ? ' (그림 목록 포함)' : ''}`)
