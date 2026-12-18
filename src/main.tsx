import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import './index.css'

if (Capacitor.isNativePlatform()) {
  // 앱 안에서는 파일이 이미 들어 있으니 서비스 워커(오프라인 캐시)가 필요 없다
  void SystemBars.setStyle({ style: SystemBarsStyle.Dark }).catch(() => {})
} else {
  registerSW({ immediate: true })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
