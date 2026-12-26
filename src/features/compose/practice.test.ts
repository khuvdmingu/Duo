import { describe, expect, it } from 'vitest'
import { appWordsForTest } from './testdata'
import { buildLexicon, joinToks, tokenize, type GP } from './tokens'
import { ZERO, type Need, type Src } from './items'
import { gradeFix, gradeWrite } from './grade'
import { applyFix, dictBand, dictFair, fastBand, fastLimit, finishPractice, fixErrors, freshPractice, makeFixItem, practiceMinutes, recordPractice, selectDict, selectFast, selectFix, type PracticeInput } from './practice'
import { candidatesOf, type ComposeLogRow } from './round'
import { freshState } from './skill'
import { composeSummary } from './stats'
import { SUB_KEYS } from './labels'
import * as T from './tuning'

/*
 * 연습 꼴 둘 (12/12, docs/handoff/sentence-plus.md): 듣고 쓰기 · 틀린 곳 고치기.
 */
const words = appWordsForTest()
const lex = buildLexicon(words)
const NOW = new Date('2026-12-12T09:00:00').getTime()
const seeded = (seed = 7) => {
  let x = seed
  return () => {
    x = (x * 1103515245 + 12345) & 0x7fffffff
    return x / 0x7fffffff
  }
}
const src = (en: string, wordId = 'x'): Src => ({ key: en, wordId, en, ko: '뜻' })
const shownOf = (en: string, need: Need = {}, rng = seeded()) => {
  const it = makeFixItem(src(en), lex, need, rng)
  return it ? { it, text: joinToks(it.fix!.shown) } : null
}
/** 그 지점만 고르게 */
const only = (gp: string): Need => ({ art: 0, prep: 0, num: 0, agr: 0, tense: 0, form: 0, [gp]: 1 })

describe('틀린 곳 고치기 — 문항 만들기', () => {
  it('둘 다 말이 되는 바꿈은 문항으로 안 만든다', () => {
    const errs = (en: string) => {
      const ans = tokenize(en, lex)
      return fixErrors(ans, lex).map((e) => joinToks(applyFix(ans, e)))
    }
    // the 를 끼우거나 the ↔ a 를 바꾸는 무른 차이는 없다
    expect(errs('[Students] like the new teacher.').some((s) => /^The students/.test(s))).toBe(false)
    expect(errs('She opened the [window].').some((s) => /a window/.test(s))).toBe(false)
    // 앞에 many · 숫자가 없으면 복수 → 단수는 안 만든다 (한국어 뜻으로는 못 가른다)
    expect(errs('I like the [books] on that shelf.').some((s) => /the book on/.test(s))).toBe(false)
    expect(errs('She bought three [books] yesterday.').some((s) => /three book /.test(s))).toBe(true)
    // on time / in time 은 둘 다 된다
    expect(errs('The train arrived on [time] today.').some((s) => /(in|at) time/.test(s))).toBe(false)
  })

  it('뽑아 읽고 걸러 낸 것들 (12/12): 맞는 문장을 틀렸다고 하지 않는다', () => {
    const errs = (en: string) => {
      const ans = tokenize(en, lex)
      return fixErrors(ans, lex).map((e) => joinToks(applyFix(ans, e)))
    }
    // 명사를 동사로 잘못 봐서 -s 를 떼지 않는다 (tighten the screws)
    expect(errs('You should tighten the [screws] before putting the table together.').some((s) => /the screw /.test(s))).toBe(false)
    // 꾸미는 말로 쓰인 꼴은 시제 문항으로 안 만든다 (the delayed flight, clean drinking water)
    expect(errs('The airline made an [announcement] about the delayed flight.').some((s) => /the delay flight/.test(s))).toBe(false)
    // 단수 · 복수 동사를 다 받는 주어 (the data was/were, the company was/were)
    expect(errs('Much of the [data] was irrelevant.').some((s) => /data were/.test(s))).toBe(false)
    expect(errs('The [company] was fined for a violation of the law.').some((s) => /company were/.test(s))).toBe(false)
    // 그래도 분명한 수 일치는 만든다
    expect(errs('My [brother] wears my shirts every day.').some((s) => /brother wear /.test(s))).toBe(true)
    // to · for 가 다 되는 말 (beneficial to/for), of · from 이 다 되는 말 (proceeds from/of)
    expect(errs('A short walk is [beneficial] for digestion.').some((s) => /beneficial to/.test(s))).toBe(false)
    expect(errs('All [proceeds] from the concert go to the hospital.').some((s) => /proceeds of/.test(s))).toBe(false)
    // 굳게 붙는 짝은 만든다 (wait for → wait to, a lot of → a lot from)
    expect(errs('We [waited] for the bus in the rain.').some((s) => /waited to the bus/.test(s))).toBe(true)
    expect(errs('She has a lot of [confidence] on stage.').some((s) => /a lot from/.test(s))).toBe(true)
    // join in 은 맞는 말, 소유격 자리는 건드리지 않는다
    expect(errs('Hundreds of students [joined] a peaceful protest.').some((s) => /joined in a/.test(s))).toBe(false)
    expect(errs("The cat hid in a [neighbor's] attic.").some((s) => /neighbou?rs attic/.test(s))).toBe(false)
    // 주어가 몇 낱말 앞에 있어도 (the staff at the hotel was/were)
    expect(errs('The [staff] at the hotel were very helpful.').some((s) => /hotel was/.test(s))).toBe(false)
    // the 대신 a 도 되는 말 (a first draft), the 없이도 쓰는 말 (next day we left, complained most)
    expect(errs('The committee circulated the first [draft] of the report.').some((s) => /a first draft/.test(s))).toBe(false)
    expect(errs('The next day we [left] for the coast.').some((s) => /^Next day/.test(s))).toBe(false)
    expect(errs('He drank the least water but he [complained] the most.').some((s) => /complained most$/.test(s))).toBe(false)
    // 그래도 the 만 되는 자리는 만든다
    expect(errs('They [charged] me double for the same bag.').some((s) => /for a same bag/.test(s))).toBe(true)
    expect(errs('They [charged] me double for the same bag.').some((s) => /for same bag/.test(s))).toBe(true)
    // If I were / was you 는 둘 다 쓴다
    expect(errs('If I were you I would [accept] the offer.').some((s) => /If I was you/.test(s))).toBe(false)
    // -ing 를 떼도 말이 되는 자리 (started work, after work), 꾸미는 말로 굳은 -ing (rising prices)
    expect(errs('She [started] working at nine.').some((s) => /started work at/.test(s))).toBe(false)
    expect(errs('Scientists issued a [warning] about rising sea levels.').some((s) => /about rise sea/.test(s))).toBe(false)
    // to + -ing 는 to 가 전치사로 굳은 앞말 뒤에서만
    expect(errs('The bank has a careful [approach] to lending money.').some((s) => /to lend money/.test(s))).toBe(false)
    expect(errs('He [objected] to paying the fee.').some((s) => /objected to pay the fee/.test(s))).toBe(true)
    // 둘째 앞말의 숫자는 바로 앞이 명사면 단서가 아니다 (three things: eggs, flour …)
    expect(errs('This recipe needs three things [eggs] and flour.').some((s) => /things egg /.test(s))).toBe(false)
  })

  it('관사 빼기: 관사 없이도 쓰이는 명사 앞에서는 안 만든다 (coffee · experience · correlation)', () => {
    const drops = (en: string) => {
      const ans = tokenize(en, lex)
      return fixErrors(ans, lex).filter((e) => e.kind === 'del').map((e) => joinToks(applyFix(ans, e)))
    }
    // 예문에서 관사 없이 자주 쓰인 낱말
    expect(lex.bare.has('coffee')).toBe(true)
    expect(lex.bare.has('experience')).toBe(true)
    expect(drops('She had a great [experience] abroad.')).toEqual([])
    // 끝 모양으로 거르는 낱말 (-tion, -ment …)
    expect(drops('Is there a [correlation] between sleep and mood?')).toEqual([])
    expect(drops('The two researchers had a public [disagreement] yesterday.')).toEqual([])
    // a few 는 빼도 말이 된다
    expect(drops('A few [students] arrived late.')).toEqual([])
    // 셀 수 있는 것만으로 쓰는 낱말은 만든다 (dog food · car park 처럼 꾸미는 자리는 「관사 없이 쓰임」으로 세지 않는다)
    for (const k of ['table', 'dog', 'car', 'house', 'teacher']) expect(lex.bare.has(k)).toBe(false)
    expect(drops('We crossed a small [stream] on our hike.')).toEqual(['We crossed small stream on our hike'])
    expect(drops('Protesters held a [banner] outside the library.')).toEqual(['Protesters held banner outside the library'])
  })

  it('문장만으로는 말이 되는 시제 문항(We walk … ↔ 건넜다)은 덜 낸다', () => {
    const w = (en: string, re: RegExp) => {
      const ans = tokenize(en, lex)
      return fixErrors(ans, lex).find((e) => re.test(joinToks(applyFix(ans, e))))?.w
    }
    expect(w('We [walked] across the old bridge at sunset.', /We walk /)).toBe(T.FIX_MEANING_ONLY_WEIGHT)
    expect(w('She [walked] across the old bridge at sunset.', /She walk /)).toBe(1)
  })

  it('바꿔도 맞는 문장이거나 없는 말이면 문항으로 안 만든다 (12/27, 문항 전체를 읽고 고름)', () => {
    const errs = (en: string) => {
      const ans = tokenize(en, lex)
      return fixErrors(ans, lex).map((e) => joinToks(applyFix(ans, e)))
    }
    const has = (en: string, wrong: string) => errs(en).some((x) => x.includes(wrong))
    // 곳을 나타내는 in, on, at 은 둘 다 되는 자리가 많다
    expect(has('We [stayed] in a small hotel near the station.', 'at a small hotel')).toBe(false)
    expect(has('She [sat] at her desk all morning.', 'on her desk')).toBe(false)
    expect(has('The children [lived] on the farm for years.', 'in the farm')).toBe(false)
    // 앞말이 정해 주는 전치사는 그대로 묻는다
    expect(has('The results [depend] on the weather.', 'depend at the weather')).toBe(true)
    // for 뒤에 때의 길이가 바로 와야 during 이 틀린 말이 된다
    expect(has('The museum will [close] for repairs next month.', 'during repairs')).toBe(false)
    expect(has('They [waited] for two full hours.', 'during two full hours')).toBe(true)
    // covered in / with / by 와 a piece of / from the cake
    expect(has('The hills were [covered] with snow.', 'covered by snow')).toBe(false)
    expect(has('He took a [piece] of the cake.', 'piece from the cake')).toBe(false)
    // 불규칙 복수는 진짜 복수 꼴로만
    expect(has('The country faced a [crisis].', 'crisises')).toBe(false)
    expect(has('The country faced a [crisis].', 'a crises')).toBe(true)
    // 무리를 뜻하는 단수 주어는 과거를 원형으로 바꿔도 말이 된다 → 덜 낸다
    const ans = tokenize('The community [walked] across the bridge.', lex)
    expect(fixErrors(ans, lex).find((e) => /community walk /.test(joinToks(applyFix(ans, e))))?.w).toBe(T.FIX_MEANING_ONLY_WEIGHT)
  })

  it('관사 빼기: a/an 은 늘, the 는 the 만 되는 자리에서만', () => {
    const a = shownOf('She bought a new [car] last week.', only('art'))!
    expect(['She bought new car last week', 'She bought an new car last week']).toContain(a.text)
    const ans = tokenize('He lives in the same [building] as me.', lex)
    const dels = fixErrors(ans, lex).filter((e) => e.kind === 'del').map((e) => joinToks(applyFix(ans, e)))
    expect(dels).toEqual(['He lives in same building as me'])
    const none = tokenize('He closed the [door] quietly.', lex)
    expect(fixErrors(none, lex).filter((e) => e.kind === 'del')).toEqual([])
  })

  it('빠진 관사는 그 뒤 낱말(꾸미는 말이 끼면 명사까지)을 누르면 맞다', () => {
    let hit: number[] | undefined
    for (let s = 1; s < 40 && !hit; s++) {
      const x = makeFixItem(src('She bought a new [car] last week.'), lex, only('art'), seeded(s))
      if (x?.fix!.gap !== undefined) hit = x.fix!.hit
    }
    // shown = She bought new car last week → new(2), car(3)
    expect(hit).toEqual([2, 3])
  })

  it('문항의 갈래는 채점기가 본 갈래와 같고, 설명 글이 있다', () => {
    const all = words.flatMap((w) => w.examples.filter((e) => e.ko && /\[[^\]]+\]/.test(e.en)).map((e) => ({ w, en: e.en, ko: e.ko! }))).filter((_, i) => i % 40 === 0)
    const rng = seeded(3)
    const seen = new Set<string>()
    let made = 0
    for (const s of all) {
      const it = makeFixItem({ key: s.en, wordId: s.w.id, en: s.en, ko: s.ko }, lex, {}, rng)
      if (!it) continue
      made++
      const f = it.fix!
      seen.add(`${f.gp}.${f.sub}`)
      expect(SUB_KEYS).toContain(`${f.gp}.${f.sub}`)
      expect(f.hit.every((k) => k >= 0 && k < f.shown.length)).toBe(true)
      expect(f.shown.length).toBe(it.ans.length + (f.right === ZERO ? 1 : f.wrong === ZERO ? -1 : 0))
      // 바른 답 → ok, 보여 준 틀린 말 그대로 → miss
      expect(gradeFix(it, true, f.how === 'pick' ? (f.right === ZERO ? ZERO : it.ans[f.at].k) : f.right, lex).res).toBe('ok')
      expect(gradeFix(it, false, f.how === 'pick' ? (f.right === ZERO ? ZERO : it.ans[f.at].k) : f.right, lex).res).toBe('near')
      if (f.how === 'type') expect(gradeFix(it, true, f.wrong, lex).res).toBe('miss')
      else {
        expect(f.options).toContain(f.right === ZERO ? ZERO : it.ans[f.at].k)
        expect(f.options).not.toContain(f.wrong)
      }
    }
    expect(made / all.length).toBeGreaterThan(0.5)
    // 관사 · 전치사 · 수 · 시제가 다 나온다
    for (const k of ['art.drop', 'prep.swap', 'agr.agr', 'tense.form']) expect(seen).toContain(k)
  })

  it('채점: 못 짚고 고치면 near, 관사 자리에 the 를 고르면 soft, 틀리게 고치면 miss', () => {
    let it0 = null
    for (let s = 1; s < 60 && !it0; s++) {
      const x = makeFixItem(src('She bought a new [car] last week.'), lex, only('art'), seeded(s))
      if (x?.fix!.gap !== undefined) it0 = x
    }
    const it1 = it0!
    expect(it1.fix!.options).toEqual(['a', 'an', 'the'])
    expect(gradeFix(it1, true, 'a', lex)).toEqual({ res: 'ok', diffs: [] })
    expect(gradeFix(it1, true, 'the', lex).res).toBe('soft')
    expect(gradeFix(it1, false, 'a', lex).res).toBe('near')
    expect(gradeFix(it1, false, 'a', lex).diffs[0]).toMatchObject({ gp: 'art', sub: 'drop', hard: true })
    expect(gradeFix(it1, true, 'an', lex)).toMatchObject({ res: 'miss', diffs: [{ gp: 'art', sub: 'aan' }] })
  })
})

/* ---------------- 한 판 고르기 ---------------- */

const pool = words.filter((w) => (w.level === 'B1' || w.level === 'B2') && w.examples.some((e) => e.ko)).slice(0, 80)
const learnedIds = new Set(pool.map((w) => w.id))
const cands = pool.flatMap((w) => candidatesOf(w, lex, learnedIds, () => 1, false))
const input = (over: Partial<PracticeInput> = {}): PracticeInput => ({ cands, fit: () => 0.5, lex, state: freshState(), need: {}, goalLevels: ['B2'], rng: seeded(11), ...over })

describe('연습 꼴 한 판', () => {
  it('고치기: 8문항, 단어마다 하나, 같은 지점은 셋까지, 붙지 않게', () => {
    const items = selectFix(input())
    expect(items.length).toBe(T.FIX_SIZE)
    expect(new Set(items.map((x) => x.wordId)).size).toBe(items.length)
    const per = new Map<string, number>()
    for (const x of items) per.set(x.fix!.gp, (per.get(x.fix!.gp) ?? 0) + 1)
    expect(Math.max(...per.values())).toBeLessThanOrEqual(T.FIX_SAME_GP_MAX)
    expect(items.every((x) => x.mode === 'fix' && x.kind === 'new' && x.stake.length === 1)).toBe(true)
  })

  it('고치기: 약점이 큰 지점을 더 많이 낸다', () => {
    const count = (need: Need) => selectFix(input({ need })).filter((x) => x.fix!.gp === 'art').length
    expect(count({ art: 0.9, prep: 0.1, num: 0.1, agr: 0.1, tense: 0.1, form: 0.1 })).toBe(T.FIX_SAME_GP_MAX)
    // 약점 값이 낮게 뽑혀도 관사는 판마다 하나 넘게 (한국어에 없어 가장 늦게 붙는 곳)
    const low = count({ art: 0.02, prep: 0.9, num: 0.9, agr: 0.9, tense: 0.9, form: 0.9 })
    expect(low).toBeGreaterThanOrEqual(1)
    expect(low).toBeLessThan(T.FIX_SAME_GP_MAX)
  })

  it('한 지점만 모아 고치기: 그 지점을 다섯까지, 나머지는 다른 지점', () => {
    for (const gp of ['art', 'agr'] as GP[]) {
      const items = selectFix(input(), gp)
      expect(items.length).toBe(T.FIX_SIZE)
      const n = items.filter((x) => x.fix!.gp === gp).length
      expect(n).toBeGreaterThanOrEqual(4)
      expect(n).toBeLessThanOrEqual(T.FIX_FOCUS_N)
      // a ↔ an 은 한 판에 하나만
      expect(items.filter((x) => x.fix!.sub === 'aan').length).toBeLessThanOrEqual(1)
    }
    // 고치기로 낼 수 없는 지점(어순 등)은 보통 판과 같다
    expect(selectFix(input(), 'order').length).toBe(T.FIX_SIZE)
  })

  it('듣고 쓰기: 6문항, 그 띠 길이, 받아쓴 정답은 ok', () => {
    for (const band of [0, 1, 2]) {
      const items = selectDict(input(), band)
      expect(items.length).toBe(T.DICT_SIZE)
      const [lo, hi] = T.DICT_BANDS[band]
      for (const x of items) {
        expect(x.ans.length).toBeGreaterThanOrEqual(lo - 2)
        expect(x.ans.length).toBeLessThanOrEqual(hi + 2)
        expect(x.mode).toBe('dict')
        expect(x.band).toBe(band)
        expect(gradeWrite(x, x.en, lex, x.raw ?? x.en).res).toBe('ok')
      }
    }
  })

  it('듣고 쓰기: 숫자 · 이름이 든 문장은 안 낸다 (요일 · 달 · 줄임말은 둔다)', () => {
    const fair = (en: string) => dictFair(tokenize(en, lex))
    expect(fair('The old [mine] closed in 1990.')).toBe(false)
    expect(fair('My [salary] arrives on the 25th.')).toBe(false)
    expect(fair('Tom [lives] in Geneva.')).toBe(false)
    expect(fair("I'm [free] on Friday in March.")).toBe(true)
    expect(fair('She [speaks] English at work.')).toBe(true)
    for (const band of [0, 1, 2, 3]) for (const x of selectDict(input(), band)) expect(dictFair(x.ans)).toBe(true)
  })

  it('최근 낸 문장(만들기 · 연습 꼴)은 다시 안 낸다', () => {
    const first = selectFix(input())
    const st = { ...freshState(), seen: [first[0].key], pseen: first.slice(1).map((x) => x.key) }
    const again = selectFix(input({ state: st }))
    for (const x of again) expect(first.map((y) => y.key)).not.toContain(x.key)
  })
})

/* ---------------- 빠르게 다시 ---------------- */

describe('빠르게 다시', () => {
  const HOUR = 3_600_000
  const keys = [...new Map(cands.map((c) => [c.w.id, c.src.key])).values()].slice(0, 14)
  const row = (key: string, over: Partial<ComposeLogRow> = {}): ComposeLogRow => ({ at: NOW - 2 * HOUR, d: '2026-12-12', key, lv: 2, res: 'ok', ms: 9000, stake: ['order'], ...over })
  const pick = (log: ComposeLogRow[], band = 1) => selectFast({ log, cands, lex, band, now: NOW, rng: seeded(5) })

  it('만들기에서 마지막으로 맞힌 문장만: 틀림 · 힌트 · 방금 푼 것 · 연습 꼴 줄은 뺀다', () => {
    const log = [
      ...keys.slice(0, 10).map((k) => row(k)),
      row(keys[10], { res: 'miss' }),
      row(keys[11], { hint: true }),
      row(keys[12], { at: NOW - 60_000 }),
      row(keys[13], { m: 'fix' }),
      // 맞혔다가 나중에 틀린 문장은 뺀다 (마지막 줄만 본다)
      row(keys[0], { at: NOW - HOUR, res: 'near' }),
    ]
    const { items, have } = pick(log)
    expect(have).toBe(9)
    expect(items.length).toBe(T.FAST_SIZE)
    const got = items.map((x) => x.key)
    for (const k of [keys[0], keys[10], keys[11], keys[12], keys[13]]) expect(got).not.toContain(k)
    // 다 놓기 꼴(함정 없음) · 시간 한도 · 같은 단어는 한 번
    for (const x of items) {
      expect(x.mode).toBe('fast')
      expect(x.lv).toBe(2)
      expect(x.traps).toEqual([])
      expect(x.chips.length).toBe(x.ans.length)
      expect(x.limitMs).toBe(fastLimit(x.chips.length, 1))
      expect(x.prevMs).toBeUndefined()
    }
    expect(new Set(items.map((x) => x.wordId)).size).toBe(items.length)
  })

  it('맞힌 문장이 8개 밑이면 빈 판, 쌓인 수를 알려 준다', () => {
    expect(pick(keys.slice(0, 5).map((k) => row(k)))).toEqual({ items: [], have: 5 })
  })

  it('빠르게 놓아 본 지 오래된 문장부터 내고, 지난번 걸린 시간을 붙인다', () => {
    const made = keys.slice(0, 12).map((k) => row(k, { at: NOW - 5 * HOUR }))
    // 앞 8개는 한 시간 전에 빠르게 놓아 봤다 → 안 해 본 4개가 꼭 들어간다
    const fast = keys.slice(0, 8).map((k) => row(k, { m: 'fast', at: NOW - HOUR, ms: 7000 }))
    const { items } = pick([...made, ...fast])
    const got = items.map((x) => x.key)
    for (const k of keys.slice(8, 12)) expect(got).toContain(k)
    expect(items.filter((x) => x.prevMs === 7000).length).toBe(4)
    expect(items.filter((x) => x.prevMs === undefined).length).toBe(4)
  })

  it('시간 한도: 조각이 많을수록 길고, 단이 오를수록 짧다', () => {
    expect(fastLimit(8, 1)).toBe(Math.round((T.FAST_BASE_MS + 8 * T.FAST_EACH_MS) * T.FAST_FACTORS[1]))
    expect(fastLimit(10, 1)).toBeGreaterThan(fastLimit(8, 1))
    expect(fastLimit(8, 3)).toBeLessThan(fastLimit(8, 1))
  })

  it('기록: 약점 셈 · 최근 문장에 안 넣고, 한도 안에 맞힌 것만 1점 — 잘하면 단이 한 칸 빡빡해진다', () => {
    const item: { key: string; stake: GP[]; band: number } = { key: 'f1', stake: ['order'], band: T.FAST_START_BAND }
    let st = recordPractice(freshState(), item, 'fast', { res: 'ok', diffs: [], ms: 9000, over: true }, NOW, '2026-12-12')
    expect(st.gp).toEqual({})
    expect(st.pseen ?? []).toEqual([])
    expect(st.px!.fast).toMatchObject({ n: 1, recent: [0.5], band: T.FAST_START_BAND })
    st = recordPractice(st, item, 'fast', { res: 'near', diffs: [{ gp: 'order', hard: true }], ms: 9000 }, NOW, '2026-12-12')
    expect(st.px!.fast!.recent).toEqual([0.5, 0])
    expect(st.gp).toEqual({})
    let up = freshState()
    for (let i = 0; i < T.DICT_UP_N; i++) up = recordPractice(up, { ...item, key: `u${i}` }, 'fast', { res: 'ok', diffs: [], ms: 6000 }, NOW, '2026-12-12')
    expect(up.px!.fast!.band).toBe(T.FAST_START_BAND + 1)
    expect(fastBand(up)).toBe(T.FAST_START_BAND + 1)
    expect(fastBand(freshState())).toBe(T.FAST_START_BAND)
  })
})

/* ---------------- 기록 ---------------- */

describe('연습 꼴 기록', () => {
  const item: { key: string; stake: GP[]; band: number } = { key: 'k1', stake: ['art', 'word'], band: T.DICT_START_BAND }
  const ok = { res: 'ok' as const, diffs: [], ms: 20_000 }

  it('단 · 상자 · 하루 판 수 · 최근 문장(seen)은 그대로', () => {
    const s0 = freshState()
    const s1 = finishPractice(recordPractice(s0, { ...item, stake: ['art'] }, 'fix', { res: 'miss', diffs: [{ gp: 'art', hard: true }], ms: 9000 }, NOW, '2026-12-12'), 'fix', '2026-12-12')
    expect(s1.lv).toBe(s0.lv)
    expect(s1.box).toEqual({})
    expect(s1.seen).toEqual([])
    expect(s1.day).toBeUndefined()
    expect(s1.rounds).toBeUndefined()
    expect(s1.recent).toEqual({})
    expect(s1.pseen).toEqual(['k1'])
    expect(s1.px!.fix).toMatchObject({ n: 1, rounds: 1, d: '2026-12-12', recent: [0], pace: [9000] })
  })

  it('고치기는 만들기 약점 모델에 절반 무게로, 듣고 쓰기는 따로 둔 칸에만', () => {
    const f = recordPractice(freshState(), { ...item, stake: ['art'] }, 'fix', { res: 'miss', diffs: [{ gp: 'art', hard: true }], ms: 9000 }, NOW, '2026-12-12')
    expect(f.gp.art).toMatchObject({ err: T.FIX_WEIGHT, ok: 0 })
    const d = recordPractice(freshState(), { ...item, stake: ['art', 'word'] }, 'dict', { res: 'near', diffs: [{ gp: 'art', hard: true }], ms: 9000 }, NOW, '2026-12-12')
    expect(d.gp).toEqual({})
    expect(d.px!.dict!.gp!.art).toMatchObject({ err: 1, ok: 0 })
    expect(d.px!.dict!.gp!.word).toMatchObject({ err: 0, ok: 1 })
  })

  it('힌트 · self 는 결과와 약점 셈에서 뺀다 (걸린 시간은 self 만 넣는다)', () => {
    const h = recordPractice(freshState(), { ...item, stake: ['art'] }, 'fix', { res: 'miss', diffs: [{ gp: 'art', hard: true }], ms: 9000, hint: true }, NOW, '2026-12-12')
    expect(h.gp).toEqual({})
    expect(h.px!.fix).toMatchObject({ n: 1, recent: [], pace: [] })
    const s = recordPractice(freshState(), { ...item, stake: ['art'] }, 'fix', { res: 'self', diffs: [{ gp: 'art', hard: true }], ms: 9000 }, NOW, '2026-12-12')
    expect(s.gp).toEqual({})
    expect(s.px!.fix).toMatchObject({ recent: [], pace: [9000] })
  })

  it('듣고 쓰기 띠: 6개를 잘 맞히면 한 띠 길게, 4개를 못 맞히면 한 띠 짧게', () => {
    let st = freshState()
    for (let i = 0; i < T.DICT_UP_N; i++) st = recordPractice(st, { ...item, key: `u${i}` }, 'dict', ok, NOW, '2026-12-12')
    expect(st.px!.dict!.band).toBe(T.DICT_START_BAND + 1)
    expect(st.px!.dict!.recent).toEqual([])
    expect(dictBand(st)).toBe(T.DICT_START_BAND + 1)
    expect(dictBand(st, -1)).toBe(T.DICT_START_BAND)
    for (let i = 0; i < T.DICT_DOWN_N; i++) st = recordPractice(st, { ...item, key: `d${i}`, band: T.DICT_START_BAND + 1 }, 'dict', { res: 'miss', diffs: [], ms: 30_000 }, NOW, '2026-12-12')
    expect(st.px!.dict!.band).toBe(T.DICT_START_BAND)
  })

  it('「짧게 · 길게」로 푼 판(띠가 다름)은 띠를 안 움직인다', () => {
    let st = freshState()
    for (let i = 0; i < T.DICT_UP_N + 2; i++) st = recordPractice(st, { ...item, key: `s${i}`, band: T.DICT_START_BAND - 1 }, 'dict', ok, NOW, '2026-12-12')
    expect(st.px!.dict!.band).toBe(T.DICT_START_BAND)
  })

  it('걸릴 시간 어림: 기록이 없으면 어림 값, 있으면 내 가운데값', () => {
    expect(practiceMinutes(freshState(), 'dict')).toBe(Math.round((T.PRACTICE_GUESS_SEC.dict * T.DICT_SIZE) / 60))
    const st = { ...freshState(), px: { fix: { ...freshPractice('fix'), pace: [10_000, 12_000, 14_000] } } }
    expect(practiceMinutes(st, 'fix')).toBe(Math.round((12 * T.FIX_SIZE) / 60))
  })
})

describe('통계', () => {
  it('연습 꼴 줄은 만들기 통계에서 빼고 따로 센다', () => {
    const row = (over: object) => ({ at: NOW, d: '2026-12-12', key: 'k', lv: 2, res: 'ok' as const, ms: 8000, stake: ['art' as const], ...over })
    const log = [
      row({}),
      row({ m: 'fix', lv: 3, res: 'miss', diffs: [['art', 'drop']] }),
      row({ m: 'fix', lv: 3 }),
      row({ m: 'fix', lv: 3, res: 'self', diffs: [['prep', 'swap']] }),
      row({ m: 'dict', lv: 5, res: 'near', diffs: [['num', 'pl']], ms: 30_000 }),
      row({ m: 'dict', lv: 5, hint: true }),
      row({ m: 'fast' }),
      row({ m: 'fast', over: true }),
    ]
    const sum = composeSummary({ ...freshState(), items: 1 }, log, '2026-12-12')
    expect(sum.gps.find((g) => g.gp === 'art')!.now).toEqual({ n: 1, ok: 1 })
    expect(sum.top).toEqual([])
    expect(sum.pace).toEqual([{ lv: 2, sec: 8, n: 1 }])
    expect(sum.modes).toEqual([
      { m: 'dict', n: 2, counted: 1, ok: 0, top: { gp: 'num', sub: 'pl', n: 1 }, sec: 30, self: 0 },
      { m: 'fix', n: 3, counted: 2, ok: 1, top: { gp: 'art', sub: 'drop', n: 1 }, sec: 8, self: 1 },
      // 빠르게 다시: 한도를 넘긴 것은 맞힌 수에서 뺀다
      { m: 'fast', n: 2, counted: 2, ok: 1, top: undefined, sec: 8, self: 0 },
    ])
  })
})
