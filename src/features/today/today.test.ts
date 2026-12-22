import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { MARK, RAMPS, YEAR_AT, digitsW, halfPx, stampFrame, tvFrame, tvStyle } from './framePixels'
import { agoText, bigImage, fullDate, kindFor, type TodayDay, type TodayItem, type TodayKind } from './todayData'

const DIR = path.resolve(import.meta.dirname, '../../../public/today')
const p2 = (n: number) => String(n).padStart(2, '0')
const DAYS = Array.from({ length: 366 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i))).map((d) => `${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`)
const months = Array.from({ length: 12 }, (_, i) => path.join(DIR, `${p2(i + 1)}.json`))
const all: Record<string, TodayDay> = Object.assign({}, ...months.filter(existsSync).map((f) => JSON.parse(readFileSync(f, 'utf8'))))
const items = Object.entries(all).flatMap(([day, d]) => (Object.entries(d) as [TodayKind, TodayItem][]).map(([kind, x]) => ({ id: `${day}.${kind}`, day, kind, x })))
const bad = (f: (i: (typeof items)[number]) => boolean) => items.filter(f).map((i) => i.id)

describe('오늘의 역사 자료', () => {
  it('366일 모두 한 가지 이상 있고, 날짜가 달 파일과 맞는다', () => {
    expect(DAYS.filter((d) => !all[d] || !Object.keys(all[d]).length)).toEqual([])
    for (const [i, f] of months.entries()) for (const d of Object.keys(JSON.parse(readFileSync(f, 'utf8')))) expect(d.slice(0, 2)).toBe(p2(i + 1))
  })
  it('빈 칸이 없고 연도가 말이 된다', () => {
    expect(bad(({ x }) => !x.t || !x.ko || !x.en || !x.enKo || !x.e || !x.yt || !x.w?.length || !(x.y > 0 && x.y <= 2026))).toEqual([])
  })
  it('화면 글 규칙: 가운뎃점 없음, 제목과 이야기 길이', () => {
    expect(bad(({ x }) => /[·ㆍ・]/.test(x.t + x.ko + x.enKo + x.w.map((w) => w.ko).join('')))).toEqual([])
    expect(bad(({ x }) => x.t.length > 34 || x.ko.length > 230 || x.en.split(' ').length > 24)).toEqual([])
    expect(bad(({ x }) => /당신|듀오링고|\bDET\b/.test((x.t + x.ko + x.enKo).replace(/「[^」]*」/g, '')))).toEqual([])
  })
  it('익힐 단어는 영어 문장에 나온다', () => {
    const near = (w: string, en: string) => {
      const s = w.toLowerCase().split(' ')[0]
      const stem = s.slice(0, Math.max(3, s.length - 3))
      return en.toLowerCase().includes(stem)
    }
    expect(bad(({ x }) => !x.w.every((w) => near(w.w, x.en)))).toEqual([])
  })
  it('사진은 자유 이용만, 지은이와 문서 주소가 있다', () => {
    expect(bad(({ x }) => !!x.img && !(/^https:\/\/(thumb|upload)\.wikimedia\.org\/wikipedia\/commons\//.test(x.img.u) && /^(public domain|pd|cc0|cc[ -]by|no restrictions|kogl)/i.test(x.img.lic) && !!x.img.by && x.img.page.startsWith('https://commons.wikimedia.org/')))).toEqual([])
  })
})

describe('무엇을 보여 줄지', () => {
  const day = { media: { y: 1937 }, history: { y: 1968 } } as TodayDay
  it('고른 갈래, 번갈아, 비었을 때', () => {
    expect(kindFor('quote', day, 0)).toBeNull()
    expect(kindFor('media', null, 0)).toBeNull()
    expect(kindFor('media', day, 1)).toBe('media')
    expect(kindFor('history', day, 0)).toBe('history')
    expect([kindFor('mix', day, 0), kindFor('mix', day, 1)]).toEqual(['media', 'history'])
    expect(kindFor('media', { history: day.history }, 0)).toBe('history')
    expect(kindFor('mix', {}, 0)).toBeNull()
  })
  it('날짜 글', () => {
    expect(agoText(1937, new Date(2026, 11, 21))).toBe('89년 전 오늘')
    expect(agoText(2026, new Date(2026, 11, 21))).toBe('오늘')
    expect(fullDate(1968, '12-21')).toBe('1968년 12월 21일 토요일')
    expect(fullDate(1937, '12-21')).toBe('1937년 12월 21일')
  })
  it('큰 사진은 원본이 클 때만', () => {
    const img = { u: 'https://x/500px-a.jpg', w: 2400, h: 1, by: '', lic: '', page: '' }
    expect(bigImage(img)).toBe('https://x/960px-a.jpg')
    expect(bigImage({ ...img, w: 700 })).toBe(img.u)
  })
})

describe('픽셀 틀', () => {
  // 텔레비전 세 가지(색 브라운관은 색 넷)와 우표
  const frames = [
    ['나무', tvFrame(1921, '01-02')],
    ...['01-01', '02-02', '03-03', '04-04', '05-05', '06-06', '07-07', '08-08'].map((d) => [`색 ${d}`, tvFrame(1985, d)] as const),
    ['얇은', tvFrame(2011, '01-03')],
    ['우표', stampFrame(1958, '12-23')],
  ] as const
  it('줄마다 칸 수가 같고, 사진 구멍의 자리가 그림과 같다', () => {
    for (const [name, f] of frames) {
      expect(f.cells.length, name).toBe(f.h)
      expect(new Set(f.cells.map((r) => r.length)), name).toEqual(new Set([f.w]))
      const at = f.cells.flatMap((r, y) => r.flatMap((c, x) => (c === ' ' ? [[x, y]] : [])))
      const [xs, ys] = [at.map((a) => a[0]), at.map((a) => a[1])]
      const [x, y] = [Math.min(...xs), Math.min(...ys)]
      expect({ x, y, w: Math.max(...xs) - x + 1, h: Math.max(...ys) - y + 1 }, name).toEqual(f.hole)
    }
  })
  it('홀로 떨어진 칸이 없다 (같은 색이 옆이나 대각선으로 이어진다)', () => {
    const near = [-1, 0, 1].flatMap((j) => [-1, 0, 1].map((i) => [i, j])).filter(([i, j]) => i || j)
    for (const [name, { cells }] of frames) {
      const lone = cells.flatMap((r, y) => r.flatMap((c, x) => (c && c !== ' ' && !near.some(([i, j]) => cells[y + j]?.[x + i] === c) ? [`${x},${y} ${c}`] : [])))
      expect(lone, name).toEqual([])
    }
  })
  it('반 칸은 폰 화면 점으로 딱 떨어지고, 홈 머리의 자리를 넘지 않는다', () => {
    for (const dpr of [1, 2, 2.625, 2.8125, 3, 3.5, 4]) {
      const c = halfPx(dpr)
      expect(c * dpr).toBeCloseTo(Math.round(c * dpr), 6)
      expect(Math.abs(c - 1.75), `${dpr}`).toBeLessThanOrEqual(0.25)
    }
    for (const [name, f] of frames) expect(f.w <= 70 && f.h <= 63, name).toBe(true)
  })
  it('네 자리 연도와 소인이 겹치지 않고, 소인 날짜는 사진 아래 종이에 온다', () => {
    expect(YEAR_AT.x + digitsW('1969', YEAR_AT.n) + 1).toBeLessThan(MARK.x - MARK.r)
    const { hole } = stampFrame(1969, '07-20')
    expect(MARK.y - 6).toBeGreaterThan(hole.y + hole.h)
  })
  it('텔레비전은 그 일이 있던 때를 따르고, 같은 날은 늘 같다', () => {
    expect([1823, 1969, 1970, 1999, 2000, 2026].map(tvStyle)).toEqual(['wood', 'wood', 'color', 'color', 'thin', 'thin'])
    expect(tvFrame(1985, '05-05')).toEqual(tvFrame(1985, '05-05'))
  })
  it('몸통 색은 밝기가 고른 계단이다', () => {
    const L = (h: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      return 0.2104542553 * Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) + 0.793617785 * Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) - 0.0040720468 * Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    }
    for (const [name, ramp] of Object.entries(RAMPS)) {
      const steps = ramp.slice(1).map((c, i) => L(c) - L(ramp[i]))
      expect(Math.min(...steps), name).toBeGreaterThan(0.06)
      expect(Math.max(...steps), name).toBeLessThan(0.15)
    }
  })
})
