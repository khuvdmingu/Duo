import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { AskHost } from '@/components/AskHost'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { installRipple } from '@/lib/ripple'
import { installFold } from '@/lib/fold'
import { installUiLook } from '@/lib/uiLook'
import { updateReady } from '@/lib/webUpdate'
import './index.css'
import './hig.css'

if (Capacitor.isNativePlatform()) {
  // 앱 안에서는 파일이 이미 들어 있으니 서비스 워커(오프라인 캐시)가 필요 없다
  void SystemBars.setStyle({ style: SystemBarsStyle.Dark }).catch(() => {})
} else {
  // 새 버전은 받아만 두고, 학습 중이 아닐 때 새로 고친다 (lib/webUpdate.ts)
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh: () => updateReady(() => void updateSW(true)),
    // 다른 탭이 새 버전을 넣어도 이 탭이 학습 중이면 기다린다 (12/28)
    onNeedReload: () => updateReady(() => window.location.reload()),
  })
}

// 접고 펴기 알아채기와 창 크기에 맞는 배치 (첫 그림 전에)
installFold()

// 화면 모양 (기본, iOS): 첫 그림 전에
installUiLook()

// 누름 효과: 기본 모양은 리플(Material 상태 층), iOS 모양은 옅어짐. 모든 단추에 한 번에
installRipple()

// Z1: 놓친 비동기 실패(Dexie 쓰기 실패 등)를 콘솔에라도 남긴다. 화면에는 띄우지 않는다
window.addEventListener('unhandledrejection', (e) => {
  console.warn('처리되지 않은 비동기 오류', e.reason)
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
      <AskHost />
    </ErrorBoundary>
  </StrictMode>,
)
