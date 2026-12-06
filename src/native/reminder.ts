import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'

/*
 * 매일 복습 알림 (안드로이드 앱에서만). 연속 학습을 이어 가게 하는 리텐션 장치.
 * 앱을 열 때마다 내일 이후 알림을 다시 잡으면서 남은 복습 수를 문구에 넣는다.
 */
const ID = 1001

export const remindersSupported = () => Capacitor.isNativePlatform()

export async function scheduleDailyReminder(time: string, due: number, doneToday: boolean): Promise<boolean> {
  if (!remindersSupported()) return false
  const perm = await LocalNotifications.checkPermissions()
  if (perm.display !== 'granted') {
    const req = await LocalNotifications.requestPermissions()
    if (req.display !== 'granted') return false
  }
  await LocalNotifications.cancel({ notifications: [{ id: ID }] })
  const [hour, minute] = time.split(':').map(Number)
  await LocalNotifications.schedule({
    notifications: [
      {
        id: ID,
        title: doneToday ? '내일도 이어 가요' : '오늘 단어 할 시간',
        body: doneToday ? '연속 학습 기록을 지켜 주세요.' : due > 0 ? `복습할 단어 ${due}개가 기다려요.` : '새 단어 몇 개만 보고 가요.',
        schedule: { on: { hour, minute }, allowWhileIdle: true },
        smallIcon: 'ic_stat_duo',
      },
    ],
  })
  return true
}

export async function cancelDailyReminder(): Promise<void> {
  if (!remindersSupported()) return
  await LocalNotifications.cancel({ notifications: [{ id: ID }] })
}
