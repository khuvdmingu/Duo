import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * 단어 파일의 판(version)만 미리 읽어 앱에 심는다 (12/14, __OX_VERSION__).
 * 앱은 켜질 때마다 5MB 단어 파일을 읽고 나서야 판을 견줬다 → 판이 같으면 파일을 아예 안 읽게 (src/data/load.ts ensureOxford).
 * build-words 가 `{"version":"…","words":[…]}` 로 쓰므로 앞 200바이트만 읽는다. 파일이 없으면 빈 글 → 앱은 예전처럼 파일을 읽어 견준다
 */
function oxfordVersion(): string {
  try {
    const fd = fs.openSync(fileURLToPath(new URL('./src/data/oxford.generated.json', import.meta.url)), 'r')
    const buf = Buffer.alloc(200)
    fs.readSync(fd, buf, 0, 200, 0)
    fs.closeSync(fd)
    return /^\{"version":"([^"]+)"/.exec(buf.toString('utf8'))?.[1] ?? ''
  } catch {
    return ''
  }
}

export default defineConfig({
  define: { __OX_VERSION__: JSON.stringify(oxfordVersion()) },
  // GitHub Pages(/Duo/)에 올릴 때는 DUO_BASE=/Duo/ 로 빌드
  base: process.env.DUO_BASE ?? '/',
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    // 안드로이드 APK 빌드(DUO_NO_AUDIO=1)는 발음 음성 파일(약 200MB)을 빼고 목록(index.json)만 남긴다.
    // 앱은 Pages 에 올린 묶음을 한 번 받아 쓴다 (src/native/audioPack.ts, 12/7)
    {
      name: 'duo-no-audio',
      apply: 'build',
      closeBundle() {
        if (process.env.DUO_NO_AUDIO !== '1') return
        for (const k of ['w', 's', 'wm', 'sm', 'k', 'x', 'xm']) fs.rmSync(path.resolve('dist', 'audio', k), { recursive: true, force: true })
        console.log('[duo-no-audio] dist/audio 의 음성 파일을 뺐어요 (index.json 만 남김)')
      },
    },
    react(),
    tailwindcss(),
    VitePWA({
      // 저절로 새로 고치지 않는다: 때는 앱이 고른다 (src/lib/webUpdate.ts)
      registerType: 'prompt',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: '발목 잡히지마! — DET 영단어',
        short_name: '발목 잡히지마!',
        description: 'DET 대비 개인용 단어 앱',
        lang: 'ko',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0f1115',
        theme_color: '#0f1115',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // 글꼴은 조각이 많아서 미리 받지 않고, 쓸 때 받아 캐시에 둔다
        globPatterns: ['**/*.{js,css,html,svg,png,json}'],
        // 단어 파일이 커서(약 1MB) 기본 한도 2MB 를 넉넉히 늘린다
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.endsWith('.woff2'),
            handler: 'CacheFirst',
            options: { cacheName: 'fonts', expiration: { maxEntries: 400 } },
          },
        ],
      },
    }),
  ],
})
