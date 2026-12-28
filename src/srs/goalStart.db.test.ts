import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { db, getKV, setKV } from '@/db/db'
import { goalFrom, setFirstDates } from './goalStart'

beforeEach(() => Promise.all([db.kv.clear(), db.logs.clear()]))
const settings = () => getKV('settings', {})

it('기본 목표 날짜가 지난 뒤에 처음 시작하면 두 달 뒤 말일로 한 번만 정한다', async () => {
  await setFirstDates(new Date('2027-02-05T10:00:00'))
  expect(await settings()).toEqual({ goalDate: '2027-04-30' })
  await setFirstDates(new Date('2027-03-20T10:00:00'))
  expect(await settings()).toEqual({ goalDate: '2027-04-30' })
})
it('시험 날짜의 기본값도 지났으면 비워서 정하게 한다', async () => {
  await setFirstDates(new Date('2027-11-05T10:00:00'))
  expect(await settings()).toEqual({ goalDate: '2028-01-31', examDate: '' })
})
it('아직 남았거나, 정한 적이 있거나, 공부한 기록이 있으면 그대로 둔다', async () => {
  await setFirstDates(new Date('2026-12-28T10:00:00'))
  expect(await settings()).toEqual({})
  await setKV('settings', { goalDate: '2027-01-10' })
  await setFirstDates(new Date('2027-02-05T10:00:00'))
  expect(await settings()).toEqual({ goalDate: '2027-01-10' })
  await setKV('settings', {})
  await setKV('days', { '2026-12-28': { cards: 12, correct: 10, newWords: 0 } })
  await setFirstDates(new Date('2027-02-05T10:00:00'))
  expect(await settings()).toEqual({})
})
it('말일은 달의 길이를 따른다', () => {
  expect(goalFrom(new Date('2027-12-31T10:00:00'))).toBe('2028-02-29')
})
