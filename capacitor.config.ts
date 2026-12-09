import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'io.github.khuvdmingu.duo',
  appName: '발목 잡히지마!',
  webDir: 'dist',
  backgroundColor: '#0f1115',
  server: {
    // 학습 기록(IndexedDB)은 주소별로 저장된다. 주소가 바뀌면 기록이 안 보이니 고정해 둔다.
    androidScheme: 'https',
    hostname: 'localhost',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_clawd',
      iconColor: '#8c9eff',
    },
  },
}

export default config
