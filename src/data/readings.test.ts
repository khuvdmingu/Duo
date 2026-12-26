import { describe, expect, it } from 'vitest'
import { READINGS } from './readings'

/** 문장에서 [단어], [모양|기본형] 표시를 걷어 낸 글 */
const plain = (en: string) => en.replace(/\[([^\]|]+)(?:\|[^\]]+)?\]/g, '$1')
/** 문장에 표시된 핵심 단어의 기본형 (화면과 같이 소문자로: 문장 첫머리의 [Hence] 도 hence 로 찾는다) */
const marks = (en: string) => [...en.matchAll(/\[([^\]|]+)(?:\|([^\]]+))?\]/g)].map((m) => (m[2] ?? m[1]).toLowerCase())
const squash = (s: string) => s.replace(/\s+/g, ' ').trim()

describe('재미있는 지문의 꼴', () => {
  it('id 가 겹치지 않고, 수준마다 지문이 있다', () => {
    const ids = READINGS.map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    expect(READINGS.some((r) => r.level === 'B2')).toBe(true)
    expect(READINGS.some((r) => r.level === 'C1')).toBe(true)
  })

  it('표시한 핵심 단어와 뜻풀이(gloss)가 서로 빠짐없이 맞는다', () => {
    const bad: string[] = []
    for (const r of READINGS) {
      const used = new Set(r.sentences.flatMap((s) => marks(s.en)))
      for (const w of used) if (!r.gloss[w]) bad.push(`${r.id}: [${w}] 의 뜻풀이가 없음`)
      for (const [w, g] of Object.entries(r.gloss)) {
        if (!used.has(w)) bad.push(`${r.id}: 뜻풀이 ${w} 가 글에 표시되지 않음`)
        // 「품사:뜻」 꼴이어야 화면이 품사와 뜻을 가른다
        if (!/^[a-z]+:.+/.test(g)) bad.push(`${r.id}: 뜻풀이 ${w} 의 꼴이 「품사:뜻」이 아님`)
      }
    }
    expect(bad).toEqual([])
  })

  it('끊어 읽기 덩어리를 이으면 문장이 그대로 나온다', () => {
    const bad: string[] = []
    for (const r of READINGS) {
      r.sentences.forEach((s, i) => {
        if (!s.ko.trim()) bad.push(`${r.id}#${i}: 해석이 비어 있음`)
        if (s.chunks.some(([en, ko]) => !en.trim() || !ko.trim())) bad.push(`${r.id}#${i}: 빈 덩어리`)
        if (squash(s.chunks.map(([en]) => en).join(' ')) !== squash(plain(s.en))) bad.push(`${r.id}#${i}: 덩어리를 이은 글이 문장과 다름`)
      })
    }
    expect(bad).toEqual([])
  })

  it('읽지 않고 고를 수 없다: 정답이 한 자리에 몰리거나 늘 가장 긴 보기가 아니다 (12/27)', () => {
    for (const kind of ['idea', 'title'] as const) {
      const at = [0, 0, 0, 0]
      let longest = 0
      for (const r of READINGS) {
        const c = r.quiz[kind]
        at[c.answer]++
        const len = c.options.map((o) => o.length)
        if (len[c.answer] > Math.max(...len.filter((_, i) => i !== c.answer))) longest++
      }
      const n = READINGS.length
      for (const k of at) {
        expect(k / n, `${kind} 자리 ${at.join('/')}`).toBeGreaterThan(0.12)
        expect(k / n, `${kind} 자리 ${at.join('/')}`).toBeLessThan(0.4)
      }
      expect(longest / n, `${kind} 정답이 가장 긴 글`).toBeLessThan(0.36)
    }
  })

  it('퀴즈가 풀 수 있는 꼴이다', () => {
    const bad: string[] = []
    for (const r of READINGS) {
      const { ctest, idea, title } = r.quiz
      if (!ctest.length || new Set(ctest).size !== ctest.length) bad.push(`${r.id}: 빈칸 문장 번호가 비었거나 겹침`)
      if (ctest.some((i) => !Number.isInteger(i) || i < 0 || i >= r.sentences.length)) bad.push(`${r.id}: 빈칸 문장 번호가 문장 수를 벗어남`)
      for (const [name, c] of [['요지', idea], ['제목', title]] as const) {
        if (c.options.length !== 4 || new Set(c.options).size !== 4) bad.push(`${r.id}: ${name} 보기가 넷이 아니거나 겹침`)
        if (!Number.isInteger(c.answer) || c.answer < 0 || c.answer >= c.options.length) bad.push(`${r.id}: ${name} 정답 번호가 보기를 벗어남`)
      }
      // 제목 정답은 위 제목을 그대로 쓰지 않는다 (보고 고르지 않도록)
      if (title.options[title.answer] === r.title) bad.push(`${r.id}: 제목 정답이 지문 제목과 같음`)
    }
    expect(bad).toEqual([])
  })

  it('한글 글에 가운뎃점을 쓰지 않는다', () => {
    const bad: string[] = []
    for (const r of READINGS) {
      const texts = [r.ko, r.hook, ...Object.values(r.gloss), ...r.sentences.flatMap((s) => [s.ko, s.tip ?? '', ...s.chunks.map(([, ko]) => ko)])]
      if (texts.some((t) => t.includes('·'))) bad.push(r.id)
    }
    expect(bad).toEqual([])
  })
})
