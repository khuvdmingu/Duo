import 'fake-indexeddb/auto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { CLAWD_MOVES } from '@/components/clawd'
import { spellAdvice } from '@/lib/spellDiff'
import { getKV } from '@/db/db'
import { forgetCoach, markCoach } from '@/fun/Coach'
import { FEATURES, TOUR, TOUR_IDS, homeSteps, homeTour, isFresh, tourCovers } from './tourScripts'

const root = path.resolve(__dirname, '../..')
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(path.join(dir, f)).isDirectory() ? files(path.join(dir, f)) : f.endsWith('.tsx') ? [path.join(dir, f)] : []))

describe('클라드 안내 대본', () => {
  const src = files(root).map((f) => readFileSync(f, 'utf8')).join('\n')
  const steps = TOUR_IDS.flatMap((id) => [...TOUR[id], ...homeSteps(id, true)].map((s) => ({ id, ...s })))

  it('비출 칸이 화면에 정말 있다', () => {
    for (const s of steps) if (s.target) expect(src.includes(`data-coach="${s.target}"`) || src.includes(`coach="${s.target}"`), s.target).toBe(true)
  })
  it('몸짓 이름이 맞고, 한 자리에서 다섯 마디를 넘지 않는다', () => {
    for (const s of steps) expect(CLAWD_MOVES[s.move], s.move).toBeGreaterThan(0)
    for (const id of TOUR_IDS) expect(TOUR[id].length).toBeLessThanOrEqual(5)
  })
  it('글 규칙: 가운뎃점과 「당신」이 없고 「요」로 끝난다', () => {
    const texts = [...steps.flatMap((s) => [s.say, s.why ?? '']), ...FEATURES.flatMap((g) => [g.title, ...g.items.flatMap((f) => [f.title, f.text])])]
    for (const t of texts) expect(t).not.toMatch(/·|당신/)
    for (const s of steps) expect(s.say.trim()).toMatch(/요[.!]$/)
    for (const f of FEATURES.flatMap((g) => g.items)) expect(f.text).toMatch(/요\.$/)
  })
  it('기록이 있으면 인사 대신 새로 생긴 자리만', () => {
    expect(homeTour(false)).toBe('tour-home')
    expect(homeTour(true)).toBe('tour-home-new')
    // 이미 켠 사람에겐 「바꿀 수 있어요」라고 하지 않는다
    expect(homeSteps('tour-home', true).some((s) => s.say.includes('바꿀 수'))).toBe(false)
    expect(homeSteps('tour-home', false).some((s) => s.say.includes('바꿀 수'))).toBe(true)
  })
  it('「새로」는 넣은 날부터 3주', () => {
    expect(isFresh('2026-12-22', new Date(2026, 11, 22, 23))).toBe(true)
    expect(isFresh('2026-12-22', new Date(2027, 0, 11))).toBe(true)
    expect(isFresh('2026-12-22', new Date(2027, 0, 12))).toBe(false)
    expect(isFresh('2026-12-22', new Date(2026, 11, 21))).toBe(false)
    expect(isFresh(undefined)).toBe(false)
  })
})

describe('본 안내 기록', () => {
  it('첫 인사를 보면 「새로 생긴 자리」 안내도 본 것으로 남는다. 쓰던 사람 안내는 인사를 지우지 않는다', async () => {
    await markCoach('tour-home', ...tourCovers('tour-home'))
    const seen = await getKV<Record<string, number>>('coachSeen', {})
    expect(seen['tour-home']).toBeGreaterThan(0)
    expect(seen[homeTour(true)]).toBeGreaterThan(0)
    expect(tourCovers('tour-home-new')).toEqual([])
  })
  it('거의 같이 두 번 적어도 둘 다 남고, 다시 보기는 고른 것만 지운다', async () => {
    await Promise.all([markCoach('streak'), markCoach('tour-hear')])
    expect(Object.keys(await getKV('coachSeen', {}))).toEqual(expect.arrayContaining(['streak', 'tour-hear']))
    await forgetCoach(TOUR_IDS)
    expect(Object.keys(await getKV('coachSeen', {}))).toEqual(['streak'])
  })
})

describe('철자 안내 (겹글자)', () => {
  it('정답에 겹글자가 있으면 두 번만, 없으면 한 번만', () => {
    expect(spellAdvice('kittten', 'kitten')).toBe('t는 두 번만 써요')
    expect(spellAdvice('untill', 'until')).toBe('l은 한 번만 써요')
    expect(spellAdvice('commitee', 'committee')).toBe('t를 두 번 써요')
    expect(spellAdvice('theraphy', 'therapy')).toBe('p 뒤의 h를 빼요')
  })
})
