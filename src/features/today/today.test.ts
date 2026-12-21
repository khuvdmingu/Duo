import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { COLS, ROWS, STAMP_ROWS, TV_ROWS, yearPixels } from './framePixels'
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
  it('텔레비전과 우표 모두 37 x 29칸이고, 사진 구멍이 스타일의 자리와 같다', () => {
    const css = readFileSync(path.resolve(import.meta.dirname, 'today.css'), 'utf8')
    for (const [name, rows] of [['tv', TV_ROWS], ['stamp', STAMP_ROWS]] as const) {
      expect([rows.length, ...new Set(rows.map((r) => r.length))]).toEqual([ROWS, COLS])
      const ys = rows.flatMap((r, y) => (r.includes(' ') ? [y] : []))
      const xs = rows.flatMap((r) => (r.includes(' ') ? [r.indexOf(' '), r.lastIndexOf(' ')] : []))
      const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1].map((n) => n * 3)
      const m = css.match(new RegExp(`today-${name} \\.today-hole \\{\\s*left: (\\d+)px;\\s*top: (\\d+)px;\\s*width: (\\d+)px;\\s*height: (\\d+)px`))
      expect(m?.slice(1).map(Number)).toEqual(box)
    }
    expect(yearPixels(1969).w).toBe(15)
  })
})
