import { afterEach, describe, expect, it } from 'vitest'
import { hype, onHype, type HypeEv, type HypeShow } from './hype'
import { BOT_NICK } from './hypeLines'
import { setLab } from './lab'
import { CELLS, FRAMES, HAT_KEYS, KIND_KEYS, MOODS, faceCells, faceFor, moodOf } from './emote'
import { TONES, toggleTone, tonesOf, type TonePack } from './tones'
import { POOL_NAMES } from './tones/voices'

/* 주접 채팅 말투 (12/22): 규칙은 docs/hype-chat-style.md */
function collect(ev: HypeEv, times = 60): HypeShow[] {
  const out: HypeShow[] = []
  const off = onHype((s) => out.push(s))
  for (let i = 0; i < times; i++) hype(ev)
  off()
  return out
}
const EVS: HypeEv[] = [
  { t: 'correct', w: 'abandon', combo: 5, fast: true, level: 'C1' },
  { t: 'correct', w: 'abandon', combo: 2, hard: true, comeback: true, bet: true },
  { t: 'wrong', w: 'abandon', run: 0, bet: true },
  { t: 'wrong', w: 'abandon', run: 3 },
  { t: 'known', w: 'abandon' },
  { t: 'learn', w: 'abandon' },
  { t: 'reveal', w: 'abandon' },
  { t: 'rare', rarity: 'gold' },
  { t: 'rare', rarity: 'shine' },
  { t: 'done' },
]
const pools = (P: TonePack): [string, readonly string[]][] =>
  ([...POOL_NAMES, 'nicks', 'night', 'botCorrect', 'botWrong'] as const).flatMap((k) => (P[k] ? [[k, P[k]] as [string, readonly string[]]] : []))
/** 도배하는 사람까지 */
const everyone = (P: TonePack) => [...P.nicks, ...(P.waveNicks ?? [])]

afterEach(() => setLab({}))

describe('주접 채팅 말투', () => {
  it('고른 말투가 없거나 모르는 값이면 인방, 마지막 하나는 못 끈다', () => {
    expect(tonesOf(undefined).map((t) => t.key)).toEqual(['live'])
    expect(tonesOf(['없는말투' as never]).map((t) => t.key)).toEqual(['live'])
    expect(toggleTone(undefined, 'court')).toEqual(['live', 'court'])
    expect(toggleTone(['live', 'court'], 'live')).toEqual(['court'])
    expect(toggleTone(['court'], 'court')).toEqual(['court'])
  })

  it.each(TONES.map((t) => [t.title, t] as const))('%s: 고르면 닉네임과 딱지가 그 말투에서만 나오고 틀이 다 채워진다', (_, P) => {
    setLab({ hypeTones: [P.key] })
    for (const ev of EVS)
      for (const s of collect(ev)) {
        expect(s.badge).toBe(P.badge)
        for (const ln of s.lines) expect(ln.sys ? ln.nick === '' : ln.bot ? ln.nick === BOT_NICK : everyone(P).includes(ln.nick)).toBe(true)
        const all = [...s.lines.map((l) => l.text), s.stamp?.text ?? '', s.donate?.msg ?? ''].join(' ')
        expect(all).not.toMatch(/\{\w\}/)
        expect(s.lines.every((l) => l.text.length > 0)).toBe(true)
      }
  })

  it('여러 말투를 고르면 다 섞여 나오되, 한 반응 안에서는 한 말투만', () => {
    setLab({ hypeTones: ['soccer', 'court'] })
    const shows = collect({ t: 'correct', w: 'abandon', combo: 10 }, 200)
    expect(new Set(shows.map((s) => s.badge)).size).toBe(2)
    for (const s of shows) {
      const P = TONES.find((t) => t.badge === s.badge)!
      expect(s.lines.every((l) => everyone(P).includes(l.nick))).toBe(true)
    }
  })

  it.each(TONES.map((t) => [t.title, t] as const))('%s: 대사 규칙 (길이, {w} 뒤 조사 없음, {n} 자리, 도장 글자, 겹침 없음)', (_, P) => {
    for (const [name, xs] of pools(P)) {
      const [lo, hi] = name.startsWith('bot') ? [10, 70] : name === 'nicks' ? [2, 9] : [2, 30]
      expect(new Set(xs).size, `${name} 안에 같은 대사`).toBe(xs.length)
      expect(xs.length, `${name} 이 너무 적음`).toBeGreaterThanOrEqual(4)
      for (const t of xs) {
        const n = [...t.replaceAll('{w}', 'abandon').replaceAll('{n}', '10')].length
        expect(n, `${name}: ${t}`).toBeGreaterThanOrEqual(lo)
        expect(n, `${name}: ${t}`).toBeLessThanOrEqual(hi)
        expect(t, `${name}: {w} 뒤 조사`).not.toMatch(/\{w\}[을를이가은는의도와과에로랑]/)
        expect(t, `${name}: 가운뎃점`).not.toContain('·')
        if (name !== 'combo') expect(t, `${name}: {n} 은 연속 정답에서만`).not.toContain('{n}')
      }
      // 단어가 없는 순간(황금 카드, 한 판 끝)에 쓸 대사가 있어야 한다
      if (['gold', 'shine', 'done', 'donate'].includes(name)) expect(xs.some((t) => !t.includes('{w}'))).toBe(true)
    }
    for (const [name, xs] of Object.entries(P.stamp))
      for (const t of xs) {
        expect(t, `도장 ${name}`).toMatch(/^([가-힣0-9 !?]|\{n\})+$/)
        expect([...t.replace('{n}', '10')].length, `도장 ${name}: ${t}`).toBeLessThanOrEqual(8)
      }
  })

  it('도배, 잡담, 🤖 대화도 규칙을 지킨다', () => {
    for (const P of TONES) {
      const texts = [...(P.waves ?? []), ...(P.wavesWrong ?? []), ...(P.chatter ?? []), P.system ?? []].flat().filter((t): t is string => !!t)
      for (const t of texts) {
        expect([...t].length, `${P.title}: ${t}`).toBeLessThanOrEqual(30)
        expect(t).not.toContain('·')
        expect(t).not.toMatch(/\{[wn]\}/)
      }
      for (const w of [...(P.waves ?? []), ...(P.wavesWrong ?? [])]) expect(w.length).toBeGreaterThanOrEqual(4)
      for (const talk of P.botChat ?? []) expect(talk.length).toBeGreaterThanOrEqual(3)
    }
  })

  it('잇달아 틀리면 놀림도 도배도 🤖 도 없이 응원만', () => {
    for (const P of TONES) {
      setLab({ hypeTones: [P.key] })
      for (const s of collect({ t: 'wrong', w: 'abandon', run: 4 })) expect(s.lines.every((l) => !l.bot && !l.wave && !l.reply)).toBe(true)
    }
  })

  it('MBTI: 열여섯 유형이 다 말하고, 한 반응에 같은 유형은 한 번, 「너 T야?」 는 T 에게만', () => {
    setLab({ hypeTones: ['mbti'] })
    const M = tonesOf(['mbti'])[0]
    const seen = new Set<string>()
    for (const s of [...collect({ t: 'correct', w: 'abandon', combo: 1 }, 600), ...collect({ t: 'wrong', w: 'abandon', run: 0 }, 600)]) {
      const types = s.lines.map((l) => l.tag?.text ?? '')
      types.forEach((t) => (expect(t).toMatch(/^[EI][NS][TF][JP]$/), seen.add(t)))
      s.lines.forEach((l, i) => {
        if (!/(너|혹시) T|T들/.test(l.text)) return
        const teased = s.lines.slice(0, i).filter((x) => !x.reply).pop()
        expect(teased?.tag?.text[2]).toBe('T')
      })
    }
    expect(seen.size).toBe(16)
    // 후원 한마디도 그 유형의 닉네임으로
    for (const s of collect({ t: 'rare', rarity: 'gold' }, 200)) expect(M.speaker!(s.donate!.msg).nicks).toContain(s.donate!.nick)
    // 같은 글을 두 유형이 나눠 가지면 주인을 못 찾는다
    const all = POOL_NAMES.flatMap((k) => M[k])
    expect(new Set(all).size).toBe(all.length)
  })
})

describe('픽셀 프로필', () => {
  it('모든 캐릭터, 소품, 표정이 칸 안에 그려진다', () => {
    for (const kind of KIND_KEYS)
      for (const hat of [undefined, ...HAT_KEYS])
        for (const mood of MOODS)
          for (let f = 0; f < FRAMES; f++) {
            const g = faceCells({ kind, hat }, mood, f)
            expect(g.length === CELLS && g.every((r) => r.length === CELLS)).toBe(true)
            const colors = g.flat().filter((c) => c !== null)
            expect(colors.length).toBeGreaterThan(60)
            expect(colors.every((c) => /^#[0-9a-f]{6}$/.test(c))).toBe(true)
          }
  })

  it('같은 닉네임은 늘 같은 얼굴, 🤖 는 로봇, 표정은 친 말에서', () => {
    expect(faceFor('live', { nick: '고양이집사99' })).toEqual(faceFor('live', { nick: '고양이집사99' }))
    expect(faceFor('live', { nick: '고양이집사99' }).kind).toBe('cat')
    expect(faceFor('live', { nick: '🤖', bot: true }).kind).toBe('robot')
    expect(['ㅋㅋㅋㅋ', 'ㄷㄷㄷ', '아깝다', '사랑해요', '나이스', '인정'].map((t) => moodOf(t))).toEqual(['laugh', 'wow', 'cry', 'love', 'cheer', 'cool'])
  })
})
