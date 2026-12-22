import 'fake-indexeddb/auto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { CLAWD_MOVES } from '@/components/clawd'
import { spellAdvice } from '@/lib/spellDiff'
import { db, getKV, setKV } from '@/db/db'
import { forgetCoach, markCoach } from '@/fun/Coach'
import { FEATURES, TOUR, TOUR_IDS, homeSteps, homeTour, isFresh, tabOf, tourCovers } from './tourScripts'
import { loadUsage, untried } from './usage'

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

describe('앱 둘러보기 목록', () => {
  const all = FEATURES.flatMap((g) => g.items)
  it('이름이 겹치지 않고, 탭에 있는 입구가 하나도 빠지지 않는다', () => {
    expect(new Set(all.map((f) => f.id)).size).toBe(all.length)
    const hub = readFileSync(path.join(root, 'features/hub/Tabs.tsx'), 'utf8')
    const inHub = new Set([...hub.matchAll(/go\('([a-z-]+)'\)/g)].map((m) => m[1]).filter((x) => x !== 'settings'))
    expect(inHub.size).toBeGreaterThan(12)
    for (const x of inHub) expect(all.some((f) => f.go === x), x).toBe(true)
  })
  it('뒤로 갈 탭을 안다', () => {
    expect(tabOf('radio')).toBe('hear')
    expect(tabOf('confuse-meaning')).toBe('practice')
    expect(tabOf('decisions')).toBe('records')
    expect(tabOf('settings-voice')).toBe('home')
  })
})

describe('아직 안 해 본 것', () => {
  it('기록이 없으면 안 해 본 것, 남으면 해 본 것. 알 수 없는 기능은 말하지 않는다', async () => {
    const before = await loadUsage()
    const ids = new Set(FEATURES.flatMap((g) => g.items).map((f) => f.id))
    for (const k of Object.keys(before)) expect(ids.has(k), k).toBe(true)
    for (const k of ['study', 'today', 'radio', 'sound', 'compose', 'screening', 'add', 'backup', 'lab', 'listen']) expect(before[k], k).toBe(false)
    // 틀렸을 때만 기록이 남는 연습은 「안 해 봤어요」라고 하지 않는다
    for (const k of ['stats', 'words', 'undo', 'confuse', 'similar', 'widgets', 'voice']) expect(before[k], k).toBeUndefined()
    // 듣기 설정만 만졌으면 모르는 것
    await setKV('listenPrefs', { minutes: 10 })
    expect((await loadUsage()).listen).toBeUndefined()
    await setKV('listenPhase', { idx: 3, ids: [] })

    await setKV('radioPos', { a: { pos: 3, dur: 10, heard: 3, at: 1 } })
    await setKV('soundTrain', { v: 1, c: { rl: { level: 1 } }, chunks: {} })
    await setKV('settings', { homeTop: 'media', lab: { dex: true } })
    await setKV('lastExportAt', 5)
    await db.logs.add({ cardId: 'x', wordId: 'x', at: 1, rating: 3, correct: true, ms: 1, fmt: 'confuse' } as never)
    const after = await loadUsage()
    for (const k of ['study', 'confuse', 'listen', 'today', 'radio', 'sound', 'dex', 'lab', 'backup']) expect(after[k], k).toBe(true)
    expect(untried(after).has('compose')).toBe(true)
    expect(untried(after).has('radio')).toBe(false)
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
