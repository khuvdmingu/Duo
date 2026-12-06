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
        title: doneToday ? '내일도 이어 가요' : '키위가 기다리고 있어요',
        body: doneToday ? '연속 기록, 내일도 지켜 줄 거죠?' : due > 0 ? `복습할 단어 ${due}개가 줄 서 있어요.` : '새 단어 몇 개만 보고 가요. 5분이면 돼요.',
        schedule: { on: { hour, minute }, allowWhileIdle: true },
        smallIcon: 'ic_stat_duo',
      },
    ],
  })
  return true
}

/*
 * 시간대 알림: 평일 출근길·점심·퇴근길 시작 시각(src/lib/slots.ts) + 주말은 설정 시각 한 번.
 * 반복 알림 대신 앞으로 7일치를 날짜별로 잡고, 앱을 열 때마다 다시 잡는다.
 * 오늘 이미 공부한 시간대와 지나간 시각은 건너뛴다.
 */
const SLOT_BASE = 1100
const SLOT_TITLE: Record<string, string> = {
  morning: '출근길 한 판 어때요? 🚇',
  lunch: '점심 먹고 단어 디저트 🍰',
  evening: '퇴근길 마무리 한 판 🌙',
  weekend: '주말에도 키위는 기다려요',
}

export async function scheduleSlotReminders(o: { weekendTime: string; due: number; studiedSlots: Set<string> }): Promise<boolean> {
  if (!remindersSupported()) return false
  const perm = await LocalNotifications.checkPermissions()
  if (perm.display !== 'granted') {
    const req = await LocalNotifications.requestPermissions()
    if (req.display !== 'granted') return false
  }
  const pending = await LocalNotifications.getPending()
  const old = pending.notifications.filter((n) => n.id === ID || (n.id >= SLOT_BASE && n.id < SLOT_BASE + 100))
  if (old.length) await LocalNotifications.cancel({ notifications: old.map((n) => ({ id: n.id })) })

  const { STUDY_SLOTS, isWeekday } = await import('@/lib/slots')
  const now = new Date()
  const list: Parameters<typeof LocalNotifications.schedule>[0]['notifications'] = []
  for (let day = 0; day < 7; day++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day)
    const times = isWeekday(d)
      ? STUDY_SLOTS.map((s) => ({ key: s.key, label: s.label, at: s.start }))
      : [{ key: 'weekend', label: '주말', at: o.weekendTime }]
    times.forEach((t, k) => {
      const [h, m] = t.at.split(':').map(Number)
      const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m)
      if (at <= now) return
      if (day === 0 && o.studiedSlots.has(t.key)) return
      list.push({
        id: SLOT_BASE + day * 4 + k,
        title: SLOT_TITLE[t.key] ?? `${t.label} 한 판 할 시간`,
        body: day === 0 && o.due > 0 ? `복습할 단어 ${o.due}개가 줄 서 있어요.` : '새 단어 몇 개만 보고 가요. 5분이면 돼요.',
        schedule: { at, allowWhileIdle: true },
        smallIcon: 'ic_stat_duo',
      })
    })
  }
  if (list.length) await LocalNotifications.schedule({ notifications: list })
  return true
}

export async function cancelDailyReminder(): Promise<void> {
  if (!remindersSupported()) return
  const pending = await LocalNotifications.getPending()
  const ours = pending.notifications.filter((n) => n.id === ID || (n.id >= SLOT_BASE && n.id < SLOT_BASE + 100))
  if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) })
}
