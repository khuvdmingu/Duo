import { describe, expect, it } from 'vitest'
import { TIERS, type Rank } from '@/srs/rank'
import type { Word } from '@/data/types'
import { cheerOf, moodOf, sessionOf, trendOf } from './scoreFx'
import type { YesNoAnswer } from './yesno'

const tierOf = (w: number) => TIERS[TIERS.findLastIndex((t) => w >= t.from)]
const rank = (words: number, hw = 100, measured = true) => ({ words, low: words - hw, high: words + hw, tier: tierOf(words), measured }) as Rank

describe('점수 연출: 오르내림 종류', () => {
  it('처음 잰 거면 first, 등급이 바뀌면 tierUp/tierDown, 30단어 기준으로 크게·조금', () => {
    expect(moodOf(null, rank(3000))).toBe('first')
    expect(moodOf(rank(3000, 100, false), rank(3000))).toBe('first')
    expect(moodOf(rank(3200), rank(3260))).toBe('tierUp')
    expect(moodOf(rank(3260), rank(3200))).toBe('tierDown')
    expect(moodOf(rank(3000), rank(3030))).toBe('bigUp')
    expect(moodOf(rank(3000), rank(3010))).toBe('up')
    expect(moodOf(rank(3000), rank(3000))).toBe('same')
    expect(moodOf(rank(3000), rank(2990))).toBe('down')
    expect(moodOf(rank(3000), rank(2960))).toBe('bigDown')
  })

  it('거르기에서 내려가면 「모르는 걸 찾았다」 쪽, 재기에서 범위 안으로 내려가면 흔들림이라고 말한다', () => {
    const lines = new Set(Array.from({ length: 6 }, (_, i) => cheerOf('down', rank(3000), rank(2990), 'screening', i).line))
    expect([...lines].every((l) => /외울 단어|정확|모르는 걸/.test(l))).toBe(true)
    expect(cheerOf('down', rank(3000), rank(2990, 100), 'placement').line).toMatch(/흔들/)
    expect(cheerOf('bigDown', rank(3000), rank(2800, 100), 'placement').line).not.toMatch(/흔들/)
    // 그대로인데 범위가 좁아졌으면 그 얘기를
    expect(cheerOf('same', rank(3000, 150), rank(3000, 100), 'screening').line).toMatch(/±50단어 좁아/)
    expect(cheerOf('tierUp', rank(3200), rank(3260), 'screening', 0).line).toMatch(/^실버/)
    // 거의 다 알았는데 내려가면: 외울 단어를 찾았다가 아니라 확인 전이라 낮춰 센다고
    expect(cheerOf('down', rank(3000), rank(2996), 'screening', 0, 0.95).line).toMatch(/확인 전/)
    expect(cheerOf('down', rank(3000), rank(2996), 'screening', 0, 0.5).line).not.toMatch(/확인 전/)
  })
})

describe('숫자로 보기', () => {
  it('이번 판: 수준별 맞힌 수와 평균 시간 (가짜 단어는 빼고, 30초 넘게 멈춘 건 30초로)', () => {
    const a = (level: string, yes: boolean, ms: number, real = true): YesNoAnswer => ({ item: { text: 'x', real, word: real ? ({ level } as Word) : undefined }, yes, ms })
    const s = sessionOf([a('B2', true, 2000), a('B1', true, 1000), a('B1', false, 60_000), a('B1', true, 0, false)])!
    expect(s.byLevel).toEqual([
      { level: 'B1', ok: 1, n: 2 },
      { level: 'B2', ok: 1, n: 1 },
    ])
    expect(s.avgMs).toBe(11_000)
    expect(sessionOf([])).toBeUndefined()
  })

  it('추세: 하루 몇 단어씩 느는지와 다음 등급까지 며칠', () => {
    const now = new Date('2026-12-09T12:00:00').getTime()
    // 오늘까지 11일, 하루 10단어씩
    const cal = Array.from({ length: 11 }, (_, i) => {
      const d = new Date(now - (10 - i) * 86_400_000)
      return { day: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, words: 3000 + i * 10 }
    })
    const t = trendOf(cal, 200, now)!
    expect(t.perDay).toBe(10)
    expect(t.daysToNext).toBe(20)
    // 줄고 있으면 예상하지 않는다
    expect(trendOf(cal.map((h, i) => ({ ...h, words: 3000 - i * 5 })), 200, now)!.daysToNext).toBeNull()
    // 이틀치면 선만 (기울기 0)
    expect(trendOf(cal.slice(-2), 200, now)).toMatchObject({ perDay: 0, daysToNext: null })
    expect(trendOf(cal.slice(-1), 200, now)).toBeNull()
    // 30일보다 오래된 기록은 안 본다
    expect(trendOf([{ day: '2026-10-01', words: 1 }, ...cal], 200, now)!.points).toHaveLength(11)
  })
})

describe('학습 끝 응원 (12/9)', () => {
  it('학습에서 내려가면 「헷갈린 단어」 쪽, 오르면 쌓였다 쪽', () => {
    expect(cheerOf('down', rank(3000), rank(2995), 'study', 0).line).toMatch(/헷갈린|틀린/)
    expect(cheerOf('up', rank(3000), rank(3008), 'study', 0).line).toMatch(/\+8단어/)
    expect(cheerOf('tierUp', rank(3200), rank(3260), 'study', 0).line).toMatch(/^실버/)
    // 학습에서는 「확인 전 낮춰 센다」 설명을 쓰지 않는다 (거르기 전용)
    expect(cheerOf('down', rank(3000), rank(2995), 'study', 0, 0.95).line).not.toMatch(/확인 전/)
  })
})

describe('받침에 맞춘 (으)로 (12/10)', () => {
  it('실버로 · 골드로 · 다이아로 · 새싹으로, 한글이 아니면 (으)로', async () => {
    const { ro } = await import('./scoreFx')
    expect(['실버', '골드', '다이아', '브론즈', '새싹'].map(ro)).toEqual(['실버로', '골드로', '다이아로', '브론즈로', '새싹으로'])
    expect(ro('B2')).toBe('B2(으)로')
  })
})
