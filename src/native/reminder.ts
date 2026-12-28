import { DEFAULT_SETTINGS } from '@/data/types'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { notifyCopy, type NotifyCtx } from './notifyCopy'
import { db, getKV, setKV } from '@/db/db'
import { startOfDayOffset, startOfToday } from '@/lib/utils'
import { dayKey } from '@/srs/streak'

/**
 * 알림 아이콘 (12/9 사용자: 키위 대신 클로드): 앱 아이콘과 상관없이 늘 Clawd.
 * - 알림 줄(작은 아이콘, 흰 실루엣만 보임): Clawd 실루엣
 * - 알림 안 큰 아이콘: Clawd 앱 아이콘을 골랐으면 그 그림, 아니면 Clawd 기본 (res/drawable-nodpi/notif_clawd*.png)
 */
async function notifyIcons(): Promise<{ smallIcon: string; largeIcon: string }> {
  const id = (await getKV<{ appIcon?: string }>('settings', {})).appIcon ?? 'kiwi1'
  return { smallIcon: 'ic_stat_clawd', largeIcon: id.startsWith('clawd') ? `notif_${id}` : 'notif_clawd1' }
}

/*
 * 매일 복습 알림 (안드로이드 앱에서만). 연속 학습을 이어 가게 하는 리텐션 장치.
 * 앱을 열 때마다 내일 이후 알림을 다시 잡으면서 남은 복습 수를 문구에 넣는다.
 */
const ID = 1001

export const remindersSupported = () => Capacitor.isNativePlatform()

/** 「HH:MM」 → [시, 분]. 비었거나 이상한 값(시각 칸을 지운 '')이면 21:00 (12/20 D2: Invalid Date 로 알림을 잡던 것) */
function parseHM(s: string | undefined): [number, number] {
  const m = /^(\d{1,2}):(\d{2})/.exec(s ?? '')
  return m ? [Math.min(23, Number(m[1])), Math.min(59, Number(m[2]))] : [21, 0]
}

export async function scheduleDailyReminder(time: string, due: number, doneToday: boolean, ctx?: Partial<NotifyCtx>): Promise<boolean> {
  if (!remindersSupported()) return false
  const perm = await LocalNotifications.checkPermissions()
  if (perm.display !== 'granted') {
    const req = await LocalNotifications.requestPermissions()
    if (req.display !== 'granted') return false
  }
  await LocalNotifications.cancel({ notifications: [{ id: ID }] })
  const [hour, minute] = parseHM(time)
  // 매일 반복 알림이라 진도 문구(연속·등급·거르기)로 고른다
  // 같은 글이 날마다 울리니 날이 가면 틀려지는 것(시험까지 남은 날, 연속 기록)은 뺀다 (12/28 Duet K9)
  const copy = notifyCopy({ ...EMPTY_CTX, ...ctx, due, doneToday, examDays: null, streak: 0 }, 'daily', 1, new Date().getDate())
  const icons = await notifyIcons()
  await LocalNotifications.schedule({
    notifications: [
      {
        id: ID,
        title: copy.title,
        body: copy.body,
        schedule: { on: { hour, minute }, allowWhileIdle: true },
        // 정확한 알람을 원하면(플러그인 기본값) 안드로이드 12+ 에서 권한이 없을 때마다 「알람 및 리마인더」 설정 화면을 연다.
        // 홈을 열 때마다 다시 잡으니 한 번 거절하면 매번 그 화면이 떴다 (Duet N1). 공부 알림은 몇 분 늦어도 괜찮다
        isExactNotification: false,
        ...icons,
      },
    ],
  })
  return true
}

/*
 * 시간대 알림: 평일 출근길·점심·퇴근길 시작 시각(src/lib/slots.ts) + 주말은 설정 시각 한 번.
 * 반복 알림 대신 앞으로 21일치를 날짜별로 잡고, 앱을 열 때마다 다시 잡는다.
 * 오늘 이미 공부한 시간대와 지나간 시각은 건너뛴다.
 */
const SLOT_BASE = 1100
/** 앞으로 며칠치 (id 는 SLOT_BASE + day*4 + k 로 SLOT_BASE+100 안에 들어야 한다: 21일 → 최대 1183) */
const SLOT_DAYS = 21
const SLOT_TITLE: Record<string, string> = {
  morning: '출근길 한 판 어때요? 🚇',
  lunch: '점심 먹고 단어 디저트 🍰',
  evening: '퇴근길 마무리 한 판 🌙',
  weekend: '주말에도 키위는 기다려요',
}

const EMPTY_CTX: NotifyCtx = { due: 0, overdue: 0, streak: 0, doneToday: false, unscreened: 0, toLearn: 0, toNext: null, nextTier: null, examDays: null }

/*
 * 알림 권한 (A15). 예전엔 권한이 없으면 홈에 올 때마다 시스템 권한 창을 다시 띄웠다.
 * 한 번 거절하면 KV 'notifyDenied' 에 적어 두고, 그 뒤로는 설정 「학습 알림」을 켤 때만 다시 묻는다.
 */
const DENIED_KEY = 'notifyDenied'

/** 알림 권한이 지금 있나 (묻지 않는다). 앱이 아니면 'unsupported' */
export async function notifyPermissionState(): Promise<'granted' | 'denied' | 'prompt' | 'unsupported'> {
  if (!remindersSupported()) return 'unsupported'
  try {
    const p = (await LocalNotifications.checkPermissions()).display
    return p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'prompt'
  } catch {
    return 'prompt'
  }
}

/** 알림 권한을 묻고 결과를 적어 둔다 (설정에서 사용자가 알림을 켤 때). 이미 있으면 묻지 않는다 */
export async function askNotifyPermission(): Promise<boolean> {
  if (!remindersSupported()) return false
  const perm = await LocalNotifications.checkPermissions()
  if (perm.display === 'granted') {
    await setKV(DENIED_KEY, false).catch(() => {})
    return true
  }
  const req = await LocalNotifications.requestPermissions()
  const ok = req.display === 'granted'
  await setKV(DENIED_KEY, !ok).catch(() => {})
  return ok
}

/** ctx: 진도·패턴 (홈에서 알 수 있는 것만 넘겨도 된다). 문구는 notifyCopy.ts */
export async function scheduleSlotReminders(o: { weekendTime: string; due: number; studiedSlots: Set<string>; ctx?: Partial<NotifyCtx>; ask?: boolean }): Promise<boolean> {
  if (!remindersSupported()) return false
  const perm = await LocalNotifications.checkPermissions()
  if (perm.display !== 'granted') {
    // A15: 한 번 거절했으면 홈에서는 다시 묻지 않는다. 다시 묻는 것은 설정에서 알림을 켤 때(askNotifyPermission).
    // ask: false (설정 저장)면 아예 묻지 않는다 — 켜기 단추가 이미 묻고 있어 창이 두 번 뜨지 않게
    if (o.ask === false || (await getKV<boolean>(DENIED_KEY, false))) return false
    const req = await LocalNotifications.requestPermissions()
    if (req.display !== 'granted') {
      await setKV(DENIED_KEY, true).catch(() => {})
      return false
    }
  }
  const pending = await LocalNotifications.getPending()
  const old = pending.notifications.filter((n) => n.id === ID || (n.id >= SLOT_BASE && n.id < SLOT_BASE + 100))
  if (old.length) await LocalNotifications.cancel({ notifications: old.map((n) => ({ id: n.id })) })

  const { STUDY_SLOTS, isWeekday } = await import('@/lib/slots')
  const icons = await notifyIcons()
  const now = new Date()
  const list: Parameters<typeof LocalNotifications.schedule>[0]['notifications'] = []
  // 7일 → 21일 (Duet N3): 일주일 앱을 안 열면 알림이 아예 끊겼다 — 꾸준함이 무너질 때 가장 필요한데. 8일째부터는 진도 문구 없이
  for (let day = 0; day < SLOT_DAYS; day++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day)
    const times = isWeekday(d)
      ? STUDY_SLOTS.map((s) => ({ key: s.key, label: s.label, at: s.start }))
      : [{ key: 'weekend', label: '주말', at: /^\d{1,2}:\d{2}$/.test(o.weekendTime) ? o.weekendTime : DEFAULT_SETTINGS.reminderTime }] // Duet X1: 빈 시각이면 Invalid Date
    times.forEach((t, k) => {
      const [h, m] = parseHM(t.at)
      const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m)
      if (!Number.isFinite(at.getTime()) || at <= now) return
      if (day === 0 && o.studiedSlots.has(t.key)) return
      // 진도·패턴에 따라 날짜·시간대마다 다른 문구 (12/7)
      const slot = (t.key in SLOT_TITLE ? t.key : 'weekend') as 'morning' | 'lunch' | 'evening' | 'weekend'
      const copy = notifyCopy(day < 7 ? { ...EMPTY_CTX, ...o.ctx, due: o.due } : EMPTY_CTX, slot, day, d.getDate() * 3 + k)
      list.push({
        id: SLOT_BASE + day * 4 + k,
        title: copy.title,
        body: copy.body,
        schedule: { at, allowWhileIdle: true },
        isExactNotification: false, // Duet N1 (위 scheduleDailyReminder 와 같은 까닭)
        ...icons,
      })
    })
  }
  if (list.length) await LocalNotifications.schedule({ notifications: list })
  return true
}

/*
 * 홈이 마지막으로 알림을 잡을 때 쓴 문구 재료 (12/20 D2 문제 2).
 * 설정 화면에서 알림을 켜거나 시각을 바꾸면 이것으로 다시 잡는다 — 예전엔 due 0 · 빈 ctx · 빈 「오늘 공부한 시간대」로 잡아,
 * 설정 화면에서 앱을 떠나면 오늘 이미 공부한 시간대 알림이 되살아나고 문구도 진도 없는 것이 되었다
 */
const LAST_KEY = 'reminderLast'
type ReminderLast = { day: number; due: number; ctx?: Partial<NotifyCtx> }

/** 홈: 알림을 잡을 때 같이 남긴다 */
export async function rememberReminderInputs(due: number, ctx?: Partial<NotifyCtx>): Promise<void> {
  await setKV<ReminderLast>(LAST_KEY, { day: startOfToday(), due, ctx })
}

/**
 * 한 판을 끝까지 했을 때 (12/28): 끝 화면에서 앱을 닫아도 남은 알림이 「밀린 복습 12장」 같은 옛 글로 오지 않게 다시 잡는다.
 * day = 끝낸 날. 자정을 넘겼으면 새날은 아직 안 한 것이니 두고, 홈이 남긴 재료가 없으면 할 일이 없다
 */
export async function remindersRoundDone(o: { day: string; due: number; streak: number; weekendTime: string }): Promise<void> {
  if (!remindersSupported() || o.day !== dayKey()) return
  const last = await getKV<ReminderLast | null>(LAST_KEY, null)
  if (!last) return
  await rememberReminderInputs(o.due, { ...last.ctx, overdue: Math.min(last.ctx?.overdue ?? 0, o.due), streak: o.streak, doneToday: true, keptToday: true })
  await rescheduleSlotReminders(o.weekendTime)
}

/** 오늘 답을 낸 시간대 (홈과 같은 셈: 오늘 기록의 시각 → 시간대) */
async function studiedSlotsToday(): Promise<Set<string>> {
  const { slotOfTime } = await import('@/lib/slots')
  const logs = await db.logs.where('at').between(startOfToday(), startOfDayOffset(1), true, false).toArray()
  return new Set(logs.map((l) => slotOfTime(l.at)).filter(Boolean) as string[])
}

/** 설정: 홈이 남긴 재료와 오늘 공부한 시간대로 다시 잡는다 (재료가 없으면 예전처럼 due 0) */
export async function rescheduleSlotReminders(weekendTime: string): Promise<boolean> {
  if (!remindersSupported()) return false
  const last = await getKV<ReminderLast | null>(LAST_KEY, null)
  // 어제 남긴 재료면 「오늘 했음」은 맞지 않으니 끈다 (남은 복습 수·연속 기록은 하루 늦어도 문구가 크게 틀리지 않는다)
  const ctx = last && last.day !== startOfToday() ? { ...last.ctx, doneToday: false, keptToday: false } : last?.ctx
  return scheduleSlotReminders({ weekendTime, due: last?.due ?? 0, studiedSlots: await studiedSlotsToday(), ctx, ask: false })
}

export async function cancelDailyReminder(): Promise<void> {
  if (!remindersSupported()) return
  const pending = await LocalNotifications.getPending()
  const ours = pending.notifications.filter((n) => n.id === ID || (n.id >= SLOT_BASE && n.id < SLOT_BASE + 100))
  if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) })
}
