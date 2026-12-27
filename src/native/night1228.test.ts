import 'fake-indexeddb/auto'
import fs from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/* 12/28 밤 검토에서 재현한 것: 위젯과 알림 */
type Noti = { id: number; title: string; body: string; schedule: { at: Date } }
const fake = vi.hoisted(() => ({ pend: new Map<number, unknown>(), sent: [] as string[] }))
vi.mock('@capacitor/core', async (orig) => ({
  ...(await orig<object>()),
  Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', convertFileSrc: (x: string) => x },
  registerPlugin: () => ({ patch: async (o: { json: string }) => void fake.sent.push(o.json) }),
}))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkPermissions: async () => ({ display: 'granted' }),
    getPending: async () => ({ notifications: [...fake.pend.values()] }),
    cancel: async (o: { notifications: { id: number }[] }) => o.notifications.forEach((x) => fake.pend.delete(x.id)),
    schedule: async (o: { notifications: { id: number }[] }) => o.notifications.forEach((x) => fake.pend.set(x.id, x)),
  },
}))

import { db } from '@/db/db'
import { rememberReminderInputs, remindersRoundDone, scheduleSlotReminders } from './reminder'
import { widgetRoundDone } from './widget'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T10:00:00') })
  fake.pend.clear()
  fake.sent.length = 0
  await Promise.all([db.kv.clear(), db.logs.clear()])
})
afterEach(() => void vi.useRealTimers())

describe('끝 화면에서 앱을 닫아도 남은 알림이 옛 글로 오지 않는다', () => {
  const ctx = { overdue: 12, streak: 4, doneToday: false }
  const today = () => ([...fake.pend.values()] as Noti[]).filter((x) => x.schedule.at < new Date('2026-12-29T00:00:00')).map((x) => `${x.title} ${x.body}`).join('\n')
  beforeEach(async () => {
    await rememberReminderInputs(12, ctx)
    await scheduleSlotReminders({ weekendTime: '10:00', due: 12, studiedSlots: new Set(), ctx })
    expect(today()).toContain('12장')
  })
  it('다 끝내면 밀린 복습 글이 사라진다', async () => {
    await remindersRoundDone({ day: '2026-12-28', due: 0, streak: 5, weekendTime: '10:00' })
    expect(today()).not.toBe('')
    expect(today()).not.toContain('12장')
  })
  it('자정을 넘겨 끝낸 판은 새날의 알림을 「다 했음」으로 바꾸지 않는다', async () => {
    const was = today()
    await remindersRoundDone({ day: '2026-12-27', due: 0, streak: 5, weekendTime: '10:00' })
    expect(today()).toBe(was)
  })
})

it('자정을 넘겨 뜬 끝 화면은 D-day 를 끝낸 날 기준으로 보낸다 (위젯이 지난 날을 빼서 보인다)', async () => {
  vi.setSystemTime(new Date('2027-01-05T00:01:00'))
  await widgetRoundDone({ streak: 5, best: 5 }, '2027-01-04', { examDate: '2027-01-10' })
  expect(JSON.parse(fake.sent[0])).toMatchObject({ day: '2027-01-04', dday: 6 })
})

it('위젯 레이아웃에는 위젯이 열 수 있는 뷰만 있다 (Space 와 View 는 「위젯을 불러올 수 없음」이 된다)', () => {
  const dir = 'android/app/src/main/res/layout'
  // developer.android.com/reference/android/widget/RemoteViews 의 목록
  const ok = new Set(['AdapterViewFlipper', 'FrameLayout', 'GridLayout', 'GridView', 'LinearLayout', 'ListView', 'RelativeLayout', 'StackView', 'ViewFlipper', 'AnalogClock', 'Button', 'Chronometer', 'ImageButton', 'ImageView', 'ProgressBar', 'TextClock', 'TextView', 'ViewStub', 'include', 'merge', 'requestFocus'])
  const bad = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith('widget'))
    .flatMap((f) => [...fs.readFileSync(`${dir}/${f}`, 'utf8').replace(/<!--[\s\S]*?-->/g, '').matchAll(/<([A-Za-z][\w.]*)/g)].filter((m) => !ok.has(m[1])).map((m) => `${f}: ${m[1]}`))
  expect(bad).toEqual([])
})
