import { describe, expect, it } from 'vitest'
import { PACE_DEFAULT, paceFromLogs, reviewMinutes, sessionsOf } from './pace'
import { log } from './testkit'

const NOW = new Date('2026-12-20T21:00:00+09:00').getTime()
const DAY = 86_400_000

/** day 일 전 hour 시에 sec 초 간격으로 n 장 답한 판 하나 */
function session(daysAgo: number, hour: number, n: number, sec: number, sess?: number) {
  const d = new Date(NOW - daysAgo * DAY)
  d.setHours(hour, 0, 0, 0)
  return Array.from({ length: n }, (_, i) => log({ wordId: `w${daysAgo}-${hour}-${i}`, at: d.getTime() + i * sec * 1000, sess }))
}

describe('paceFromLogs', () => {
  it('기록이 모자라면 기본값', () => {
    expect(paceFromLogs([], NOW)).toMatchObject({ ...PACE_DEFAULT, doneToday: 0, measured: false })
  })

  it('답 하나 초 = 판마다 이어진 두 답 사이 시간의 가운데값, 새 단어는 그 2.5배', () => {
    const logs = [...session(1, 9, 20, 8), ...session(2, 9, 20, 12), ...session(3, 12, 30, 10)]
    const p = paceFromLogs(logs, NOW)
    expect(p.measured).toBe(true)
    expect(p.reviewSec).toBe(10)
    expect(p.newWordSec).toBe(25)
  })

  it('새 단어 소개를 읽느라 길어진 틈은 답 시간에 얹히지 않는다 (12/25 결정)', () => {
    // 답 8초, 다섯 장마다 소개 12초가 끼는 판 셋: 판 시간 ÷ 답 수로는 10.4초, 이어진 답 사이의 가운데값은 8초
    const withIntro = (daysAgo: number) => {
      const d = new Date(NOW - daysAgo * DAY)
      d.setHours(9, 0, 0, 0)
      let t = d.getTime()
      return Array.from({ length: 21 }, (_, i) => log({ wordId: `i${daysAgo}-${i}`, at: (t += i === 0 ? 0 : (i % 5 === 0 ? 20 : 8) * 1000) }))
    }
    const p = paceFromLogs([1, 2, 3].flatMap(withIntro), NOW)
    expect(p.reviewSec).toBe(8)
    expect(p.newWordSec).toBe(20)
  })

  it('하루 공부 시간은 최근 14일 공부한 날의 위쪽 값(p75), 45분 밑으로는 안 잡는다', () => {
    // 하루 두 판 × 40분 = 80분인 날 셋, 20분인 날 하나
    const heavy = [1, 2, 3].flatMap((d) => [...session(d, 9, 241, 10), ...session(d, 19, 241, 10)])
    const light = session(4, 12, 121, 10)
    expect(paceFromLogs([...heavy, ...light], NOW).availMin).toBe(80)
    expect(paceFromLogs([...session(1, 9, 61, 10), ...session(2, 9, 61, 10), ...session(3, 9, 61, 10)], NOW).availMin).toBe(45)
  })

  it('최근 하루 평균(목표 예상 「이대로면」)은 달력 날 평균, 쉰 날 0분 (12/10 결정 ⑬)', () => {
    // 80분인 날 셋 + 20분인 날 하나, 처음 공부한 날이 나흘 전 → (80×3 + 20) ÷ 4 ≈ 65분 (p75 는 80분)
    const heavy = [1, 2, 3].flatMap((d) => [...session(d, 9, 241, 10), ...session(d, 19, 241, 10)])
    const light = session(4, 12, 121, 10)
    const p = paceFromLogs([...heavy, ...light], NOW)
    expect(p.recentAvgMin).toBe(65)
    expect(p.availMin).toBe(80)
    // 열흘 쉬었다가 다시 한 경우: 13일 전 첫날부터 나눠서 낮게 나온다
    const gap = [...session(13, 9, 241, 10), ...session(2, 9, 241, 10), ...session(1, 9, 241, 10)]
    expect(paceFromLogs(gap, NOW).recentAvgMin).toBe(Math.round((40.17 * 3) / 13))
    expect(paceFromLogs([], NOW).recentAvgMin).toBe(PACE_DEFAULT.availMin)
  })

  it('화면을 켜 둔 채 쉰 시간은 답 사이 2분까지만 공부 시간으로 센다', () => {
    // 판 번호가 같은 두 묶음(각 20분) 사이를 50분 비움 → 90분이 아니라 42분쯤
    const day = (d: number) => [...session(d, 9, 121, 10, 500 + d), ...session(d, 10, 121, 10, 500 + d).map((l) => ({ ...l, at: l.at + 10 * 60_000 }))]
    const p = paceFromLogs([1, 2, 3].flatMap(day), NOW)
    expect(p.recentAvgMin).toBe(42)
  })

  it('오늘 답한 수를 센다', () => {
    expect(paceFromLogs(session(0, 9, 12, 10), NOW).doneToday).toBe(12)
  })

  it('판 번호(sess)가 있으면 20분 넘게 쉬어도 한 판', () => {
    const a = session(1, 9, 5, 10, 111)
    const b = session(1, 10, 5, 10, 111)
    expect(sessionsOf([...a, ...b])).toHaveLength(1)
    expect(sessionsOf([...session(1, 9, 5, 10), ...session(1, 10, 5, 10)])).toHaveLength(2)
  })
})

describe('reviewMinutes', () => {
  it('장수 × 초, 1장이라도 있으면 1분 이상', () => {
    expect(reviewMinutes(0, { reviewSec: 10 })).toBe(0)
    expect(reviewMinutes(1, { reviewSec: 10 })).toBe(1)
    expect(reviewMinutes(120, { reviewSec: 10 })).toBe(20)
  })
})

describe('paceFromLogs — avgMeasured (12/10)', () => {
  it('공부한 날이 3일 넘어야 하루 평균을 기록으로 셈했다고 본다', () => {
    expect(paceFromLogs([], NOW).avgMeasured).toBe(false)
    expect(paceFromLogs([...session(1, 9, 61, 10), ...session(2, 9, 61, 10)], NOW).avgMeasured).toBe(false)
    expect(paceFromLogs([...session(1, 9, 61, 10), ...session(2, 9, 61, 10), ...session(3, 9, 61, 10)], NOW).avgMeasured).toBe(true)
  })
})

it('재지 않은 답(10문제 확인, 철자만 틀림)은 답 하나에 드는 초를 끌어내리지 않는다 (12/28)', () => {
  // 한꺼번에 같은 시각으로 적힌 확인 10개를 네 번: 이것만 있으면 아직 잰 것이 없다
  const checks = [1, 2, 3, 4].flatMap((d) => Array.from({ length: 10 }, () => ({ at: NOW - d * DAY, ms: 0, fmt: 'check', wordId: 'a', cardId: 'a|meaning', skill: 'meaning', rating: 2, correct: true }) as never))
  expect(paceFromLogs(checks, NOW)).toMatchObject({ measured: false, reviewSec: PACE_DEFAULT.reviewSec })
  // 진짜 판 셋(답 사이 10초)에 섞여도 10초 그대로
  const real = [...session(1, 9, 12, 10), ...session(2, 9, 12, 10), ...session(3, 9, 12, 10)]
  expect(paceFromLogs([...real, ...checks], NOW).reviewSec).toBe(paceFromLogs(real, NOW).reviewSec)
})
