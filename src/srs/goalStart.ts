import { db, getKV, setKV } from '@/db/db'
import { DEFAULT_SETTINGS, type Settings } from '@/data/types'
import { daysUntil } from '@/lib/utils'
import { getDays } from './streak'

/** 기본 목표 날짜까지 이만큼도 안 남았으면 새로 시작하는 사람에게는 쓰지 않는다 */
const MIN_DAYS = 14

/** 두 달 뒤 달의 마지막 날 */
export function goalFrom(now: Date): string {
  const d = new Date(now.getFullYear(), now.getMonth() + 3, 0)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * 처음 시작하는 사람의 목표 날짜와 시험 날짜 (12/28). 기본값이 정해진 날(2027-01-31, 2027-10-01)이라, 그 뒤에 새로 깔거나 기록을 지우고
 * 시작하면 정한 적 없는 「1월 31일 목표가 끝났어요」가 첫 화면에 나왔다. 날마다 밀리지 않게 한 번 정해서 저장한다.
 * 공부한 기록이 있거나 날짜를 정한 적이 있으면 아무것도 바꾸지 않는다
 */
export async function setFirstDates(now = new Date()): Promise<void> {
  const cur = await getKV<Partial<Settings>>('settings', {})
  const goal = cur.goalDate === undefined && daysUntil(DEFAULT_SETTINGS.goalDate, now) < MIN_DAYS
  const exam = cur.examDate === undefined && daysUntil(DEFAULT_SETTINGS.examDate, now) < 0
  if (!goal && !exam) return
  if ((await db.logs.count()) > 0 || Object.values(await getDays()).some((d) => d.cards > 0)) return
  await setKV('settings', { ...cur, ...(goal ? { goalDate: goalFrom(now) } : {}), ...(exam ? { examDate: '' } : {}) })
}
