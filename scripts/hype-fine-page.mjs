// 도파민 모드 「예전 판과 촘촘한 판」 견주기 화면(dev/hype-fine.html)을 파일 하나로 뽑는다 (12/25). 서버 없이 더블클릭으로 열린다
//   node scripts/hype-fine-page.mjs <나올.html>
//   방송 제목 글꼴(네모반듯체)만 파일 안에 담고, 본문 글꼴은 조각이 많아 빼서 기기 글꼴로 보인다
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = process.argv[2]
if (!out) {
  console.error('쓰는 법: node scripts/hype-fine-page.mjs <나올.html>')
  process.exit(1)
}
const res = await build({
  configFile: false,
  root,
  logLevel: 'warn',
  publicDir: false,
  define: { __OX_VERSION__: '""' },
  resolve: { alias: { '@': path.join(root, 'src') } },
  plugins: [react(), tailwindcss(), { name: 'no-pwa', resolveId: (id) => (id.startsWith('virtual:pwa-register') ? '\0nopwa' : null), load: (id) => (id === '\0nopwa' ? 'export const registerSW = () => () => {}; export const useRegisterSW = () => ({})' : null) }],
  build: { write: false, cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 1e5, rollupOptions: { input: path.join(root, 'dev/hype-fine.html'), output: { codeSplitting: false } } },
})
const files = (Array.isArray(res) ? res : [res]).flatMap((r) => r.output)
const text = (f) => (f.type === 'chunk' ? f.code : typeof f.source === 'string' ? f.source : Buffer.from(f.source).toString('utf8'))
const html = files.find((f) => f.fileName.endsWith('.html'))
const js = files.filter((f) => f.type === 'chunk')
const css = files.filter((f) => f.fileName.endsWith('.css'))
if (!html || js.length !== 1) throw new Error(`파일 하나로 묶지 못했어요 (html ${html ? 1 : 0}, js ${js.length})`)
const font = `data:font/woff2;base64,${fs.readFileSync(path.join(root, 'src/fun/fonts/NemoBandeut-Regular.woff2')).toString('base64')}`
const style = css
  .map(text)
  .join('\n')
  .replace(/@font-face\s*\{[^}]*\}/g, (f) => (/Nemo/i.test(f) ? f.replace(/src:[^;}]*/, () => `src:url(${font}) format("woff2")`) : ''))
if (!style.includes(font)) throw new Error('방송 제목 글꼴을 못 넣었어요')
const page = text(html)
  .replace(/<link[^>]+rel="stylesheet"[^>]*>/g, '')
  // 화면 자리(#fine)보다 뒤에서 돌아야 해서 module 로 둔다
  .replace(/<script[^>]+type="module"[^>]*><\/script>/, () => `<style>${style}</style><script type="module">${text(js[0]).replace(/<\/script/g, '<\\/script')}</script>`)
if (!page.includes('<script type="module">')) throw new Error('스크립트를 넣을 자리를 못 찾았어요')
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true })
fs.writeFileSync(out, page)
console.log(`${out} ${(page.length / 1024).toFixed(0)}KB`)
