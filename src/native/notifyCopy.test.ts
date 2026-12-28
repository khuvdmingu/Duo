import { expect, it } from 'vitest'
import { notifyCopy, type NotifyCtx } from './notifyCopy'

const ctx: NotifyCtx = { due: 0, overdue: 0, streak: 5, doneToday: false, unscreened: 0, toLearn: 0, toNext: null, nextTier: null, examDays: 4 }
const all = (day: number) => Array.from({ length: 60 }, (_, seed) => notifyCopy(ctx, 'evening', day, seed).body).join('\n')

it('미리 잡아 두는 알림의 남은 날과 연속 기록은 울리는 날에 맞는다 (Duet K9)', () => {
  expect(all(1)).toContain('D-3')
  expect(all(1)).not.toContain('D-4')
  expect(all(1)).not.toContain('5일') // 오늘 아직 안 지켰다: 내일은 이미 끊긴 기록 (12/28)
  expect(all(3)).toContain('D-1')
  expect(all(3)).not.toMatch(/5일/)
  expect(all(4)).not.toContain('D-')
  expect(all(6)).not.toContain('D-')
})

it('오늘 연속을 아직 지키지 않았으면 내일 알림에서 연속을 말하지 않는다 (12/28)', () => {
  const all = (c: Partial<NotifyCtx>, day: number) => Array.from({ length: 60 }, (_, i) => notifyCopy({ ...ctx, ...c }, 'morning', day, i).body).join('\n')
  expect(all({ keptToday: false }, 0)).toContain('5일')
  expect(all({ keptToday: false }, 1)).not.toContain('연속')
  expect(all({ keptToday: true }, 1)).toContain('5일')
  expect(all({ doneToday: true }, 1)).toContain('5일')
  expect(all({ keptToday: true }, 2)).not.toContain('연속')
})
