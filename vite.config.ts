import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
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
      registerType: 'autoUpdate',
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
