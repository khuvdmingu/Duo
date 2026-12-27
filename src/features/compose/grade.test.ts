import { describe, expect, it } from 'vitest'
import { appWordsForTest } from './testdata'
import { buildLexicon, gapsAfter, gapsOf, tokenize, VERB_BOTH } from './tokens'
import { koPlural, makeItem, prepEither, trapCandidates, type Item } from './items'
import { align, expandContractions, gradeChips, gradeSlots, gradeToks, gradeWrite, normText, sameTok } from './grade'
import { SUB_KEYS, subExplain } from './labels'

/*
 * 채점과 나누기 (문서 13장 첫 묶음). 꼴 표는 앱 단어 파일 전체로 만든다 — 실제 앱과 같은 품사·불규칙 변화로 가른다.
 */
const words = appWordsForTest()
const lex = buildLexicon(words)
const fixed = () => 0.42
const item = (en: string, wordId = 'decision#n', lv: 0 | 1 | 2 | 3 | 4 | 5 = 2, colloc = false): Item =>
  makeItem({ key: 'k', wordId, en, ko: '뜻', ...(colloc ? { colloc: true as const } : {}) }, lv, lex, {}, fixed)!
const typed = (it: Item, s: string) => gradeToks(it, tokenize(s, lex, it.wordId), lex)
const gps = (g: { diffs: { gp: string; sub: string }[] }) => g.diffs.map((d) => `${d.gp}.${d.sub}`)

describe('같음 · 받아 주는 꼴', () => {
  const it1 = item('The manager made a [decision] to move the meeting.')

  it('같은 문장 → ok', () => {
    expect(typed(it1, 'The manager made a decision to move the meeting').res).toBe('ok')
  })

  it('줄임말 · 영·미 철자 · 문장부호 · 대소문자 → ok (직접 쓰기)', () => {
    const en = "We don't like the [colour] of the car."
    const c = item(en, 'colour#n', 5)
    expect(gradeWrite(c, 'we do not like the color of the car', lex, en).res).toBe('ok')
    expect(gradeWrite(c, "WE DON'T LIKE THE COLOUR, OF THE CAR!", lex, en).res).toBe('ok')
    expect(gradeWrite(it1, 'the manager made a decision to move the meeting.', lex, 'The manager made a [decision] to move the meeting.').res).toBe('ok')
  })

  it('둥근 따옴표 줄임말(I’ll)이 든 문장을 그대로·풀어·곧은 따옴표로 써도 ok (Duet C2)', () => {
    const en = 'If the meeting is cancelled, I’ll be [free] all afternoon.'
    const c = item(en, 'free#adj', 5)
    for (const w of ['If the meeting is cancelled, I’ll be free all afternoon.', "if the meeting is cancelled i'll be free all afternoon", 'If the meeting is cancelled, I will be free all afternoon.'])
      expect(gradeWrite(c, w, lex, en).res).toBe('ok')
  })

  it('굽은 따옴표 줄임말 예문도 원문 그대로·풀어 써도 ok (12/20 K4)', () => {
    const en = 'We don’t like the [colour] of the car.'
    const c = item(en, 'colour#n', 5)
    expect(gradeWrite(c, 'We don’t like the colour of the car', lex, en).res).toBe('ok')
    expect(gradeWrite(c, "we don't like the colour of the car", lex, en).res).toBe('ok')
    expect(gradeWrite(c, 'we do not like the color of the car', lex, en).res).toBe('ok')
  })

  it('줄임말 풀기: it\'s 는 is·has 두 가지', () => {
    expect(expandContractions("it's done")).toEqual(['it is done', 'it has done'])
    expect(normText('Hello,  World!')).toBe('hello world')
    expect(sameTok('5', 'five')).toBe(true)
    expect(sameTok('well-known', 'wellknown')).toBe(true)
  })

  it('때 덩어리를 앞 ↔ 뒤로 옮김 → ok (다른 어순)', () => {
    const t = item('We made a [decision] yesterday.')
    const g = typed(t, 'Yesterday we made a decision')
    expect(g.res).toBe('ok')
    expect(g.alt).toBe(true)
    const p = item('We stayed home [because of] the snow in winter.', 'because of#prep')
    expect(typed(p, 'in winter we stayed home because of the snow').res).toBe('ok')
  })

  it('끝의 때와 장소를 서로 바꿈 → ok (다른 어순, 12/27)', () => {
    const t = item('We made a [decision] at the meeting on Friday.')
    const g = typed(t, 'We made a decision on Friday at the meeting')
    expect(g.res).toBe('ok')
    expect(g.alt).toBe(true)
    expect(typed(item('We made a [decision] for the company last week.'), 'We made a decision last week for the company').res).toBe('ok')
    // 때가 문장 앞에 있던 것도 (한국어 순서 그대로 때, 장소)
    const f = item('On Friday we made a [decision] at the meeting.')
    expect(typed(f, 'we made a decision on Friday at the meeting').res).toBe('ok')
    expect(typed(f, 'we made a decision at the meeting on Friday').res).toBe('ok')
  })

  it('옮기면 뜻이 달라지거나 덩어리가 잘리는 것은 안 받는다', () => {
    // of 는 앞말에 붙는다
    expect(typed(item('We heard the [decision] of the court on Friday.'), 'We heard the decision on Friday of the court').res).not.toBe('ok')
    // the last century 를 가운데에서 자르지 않는다
    expect(typed(item('The [decision] changed over the last century.'), 'The decision changed last century over the').res).not.toBe('ok')
    // to 부정사는 장소가 아니다
    expect(typed(item('We made a [decision] to plant trees every spring.'), 'We made a decision every spring to plant trees').res).not.toBe('ok')
  })

  it('직접 쓴 문장에서 뜻이 같은 전치사는 틀렸다고 하지 않는다 (12/27)', () => {
    const res = (en: string, mine: string) => {
      const g = typed(item(en), mine)
      return [g.res, g.diffs.map((d) => `${d.gp}.${d.sub}`).join(' ')]
    }
    // 「병원에서」만 보고 at 과 in 을 가를 수는 없다. 맞은 것으로 치고 원문의 말만 알려 준다
    expect(res('She works at the [hospital].', 'She works in the hospital')).toEqual(['soft', 'prep.either'])
    expect(res('The hills were [covered] with snow.', 'The hills were covered by snow')).toEqual(['soft', 'prep.either'])
    expect(res('Sleep is [important] for the brain.', 'Sleep is important to the brain')).toEqual(['soft', 'prep.either'])
    // 뜻이 달라지거나 하나만 되는 자리는 그대로
    expect(res('The results [depend] on the weather.', 'The results depend at the weather')[1]).toBe('prep.swap')
    expect(res('We arrived at the [hospital].', 'We arrived in the hospital')[1]).toBe('prep.swap')
    expect(res('She finished the [work] in time.', 'She finished the work on time')[1]).toBe('prep.swap')
    // 듣고 쓰기는 들은 그대로 써야 한다
    const en = 'She works at the [hospital].'
    expect(gradeWrite(item(en), 'She works in the hospital', lex, en, true).diffs.map((d) => d.sub)).toEqual(['swap'])
    expect(gradeWrite(item(en), 'She works in the hospital', lex, en).res).toBe('soft')
  })

  it('두 동사가 다 어울리는 연어는 어느 쪽을 써도 맞다 (12/27)', () => {
    const col = (en: string, mine: string) => {
      const it = { ...item(en), colloc: true as const }
      const g = gradeWrite(it, mine, lex, en)
      return [g.res, g.diffs.map((d) => `${d.gp}.${d.sub}`).join(' ')]
    }
    expect(col('give a [presentation]', 'make a presentation')).toEqual(['soft', 'verb.either'])
    expect(col('take a [risk]', 'make a risk')[1]).toBe('verb.light')
    const traps = (en: string) => trapCandidates(tokenize(en, lex), lex, true).filter((x) => x.gp === 'verb').map((x) => x.tok.k)
    expect(traps('have a [swim]')).toEqual(['make', 'do', 'give', 'get'])
    expect(traps('go to [heaven]')).not.toContain('get')
    // 표의 짝은 모두 앱에 있는 연어다 (오타 막기)
    const seen = new Set(words.flatMap((w) => (w.collocations ?? []).flatMap((c) => { const t = tokenize(c.en, lex); return t.slice(1).flatMap((x) => [`${t[0].lem ?? t[0].k} ${x.k}`, `${t[0].lem ?? t[0].k} ${x.lem ?? x.k}`]) })))
    expect([...VERB_BOTH.keys()].filter((k) => !seen.has(k))).toEqual([])
  })

  it('정답 문장을 보여 줄 때 원문의 문장부호를 살린다 (12/27)', () => {
    const show = (en: string, g: string[] | null, t = tokenize(en, lex).map((x) => x.t)) => g && t.map((x, i) => g[i] + x).join('') + g[t.length]
    const en = 'Do you [believe] him? His story, "The Fox", sounds strange.'
    const g = gapsOf(en, tokenize(en, lex))!
    expect(show(en, g)).toBe('do you believe him? His story, "The Fox", sounds strange.')
    const cut = 'When it rained, the cat slept.'
    const gc = gapsOf(cut, tokenize(cut, lex))!
    expect(show(cut, gapsAfter(gc, 'del', 3), ['when', 'it', 'rained', 'cat', 'slept'])).toBe('when it rained, cat slept.')
    expect(show(cut, gapsAfter(gc, 'ins', 5), ['when', 'it', 'rained', 'the', 'cat', 'to', 'slept'])).toBe('when it rained, the cat to slept.')
    // 앱의 예문은 모두 그대로 되살아난다
    const low = (s: string | null) => s?.toLowerCase().replace(/’/g, "'")
    const bad = words.flatMap((w) => w.examples).filter((e) => low(show(e.en, gapsOf(e.en, tokenize(e.en, lex)))) !== low(e.en.replace(/[[\]]/g, '').trim()))
    expect(bad.map((e) => e.en).slice(0, 10)).toEqual([])
  })

  it('이웃한 두 낱말의 차례만 바뀐 것은 어순 하나로 본다 (12/27)', () => {
    const g = gradeWrite(item('The [hotel] is very old.'), 'The hotel very is old', lex, 'The [hotel] is very old.')
    expect(g.diffs.map((d) => [d.gp, d.sub, d.got, d.want])).toEqual([['order', 'near', 'very is', 'is very']])
    expect(g.res).toBe('near')
    // only 는 동사 앞에도 흔히 온다
    expect(gradeWrite(item('She saw only the [hotel].'), 'She only saw the hotel', lex, 'She saw only the [hotel].').res).toBe('soft')
  })

  it('하나로도 여럿으로도 보는 주어 뒤의 동사는 둘 다 맞다 (12/27)', () => {
    const sub = (en: string, mine: string) => gradeWrite(item(en), mine, lex, en).diffs.map((d) => `${d.gp}.${d.sub}`).join(' ')
    expect(sub('The [team] is ready.', 'The team are ready')).toBe('agr.either')
    expect(sub('The [staff] at the hotel was kind.', 'The staff at the hotel were kind')).toBe('agr.either')
    expect(sub('The [team] keeps winning.', 'The team keep winning')).toBe('agr.either')
    expect(sub('The [news] is good.', 'The news are good')).toBe('agr.agr')
    expect(sub('The [teams] are ready.', 'The teams is ready')).toBe('agr.agr')
    const agr = (en: string) => trapCandidates(tokenize(en, lex), lex).filter((x) => x.gp === 'agr').length
    expect([agr('The [team] is ready.'), agr('The [dog] is ready.')]).toEqual([0, 1])
  })

  it('한국어 뜻으로 수나 관사를 알 수 없으면 틀렸다고 하지 않는다 (12/27)', () => {
    const res = (en: string, mine: string, ko = '') => {
      const g = gradeWrite({ ...item(en), ko }, mine, lex, en)
      return [g.res, g.diffs.map((d) => `${d.gp}.${d.sub}`).join(' ')]
    }
    // 「지문을 읽고」는 하나인지 여럿인지 말해 주지 않는다
    expect(res('Read the [passage] and answer.', 'Read the passages and answer', '지문을 읽고 답하세요.')).toEqual(['soft', 'num.either'])
    expect(res('She washed her [hands] before dinner.', 'She washed her hand before dinner', '그녀는 저녁 전에 손을 씻었다.')).toEqual(['soft', 'num.either'])
    // 「들」이 있거나, 개수를 말하거나, 동사가 수를 알려 주면 하나만 맞다
    expect(res('We thanked the [doctors] twice.', 'We thanked the doctor twice', '우리는 의사들에게 두 번 고마워했다.')[1]).toBe('num.pl')
    expect(res('We thanked two [doctors].', 'We thanked two doctor', '우리는 의사 두 명에게 고마워했다.')[1]).toBe('num.pl')
    expect(res('She bought a [car].', 'She bought a cars', '그녀는 차를 샀다.')[1]).toBe('num.sg')
    expect(res('The [doctor] is tired.', 'The doctors is tired', '의사는 지쳤다.')[1]).toBe('num.sg')
    // 지난 일을 말하는 문장의 복수에는 the 를 붙여도 맞다. 두루 말하는 문장에서는 필요 없는 자리다
    expect(res('Scientists found a new [cave].', 'The scientists found a new cave', '과학자들이 새 동굴을 찾았다.')).toEqual(['soft', 'art.addthe'])
    expect(res('Doctors work at [night].', 'The doctors work at night', '의사들은 밤에 일한다.')[1]).toBe('art.add')
    // 만들다, 힘들다, 들어가다의 들은 여럿을 뜻하지 않는다
    for (const k of ['그는 의자를 만들었다.', '그 일은 힘들 것이다.', '방에 들어갔다.']) expect(koPlural(k)).toBe(false)
    for (const k of ['학생들이 왔다.', '그 친구들과 갔다.', '아이들 옷을 샀다.']) expect(koPlural(k)).toBe(true)
  })

  it('둘 다 되는 전치사는 보기와 함정으로 안 낸다 (12/27)', () => {
    const either = (en: string, a: string, b: string) => {
      const ans = tokenize(en, lex, 'decision#n')
      return prepEither(ans, ans.findIndex((x) => x.k === a), b, lex)
    }
    // 병원에서: at 도 in 도 맞다
    expect(either('My aunt works at the hospital', 'at', 'in')).toBe(true)
    expect(either('We watched a film at the airport', 'at', 'in')).toBe(true)
    // 앞말에 묶이거나 때를 말하는 것은 하나만 맞다
    expect(either('The study focuses on the public sector', 'on', 'in')).toBe(false)
    expect(either('She studies in the morning', 'in', 'on')).toBe(false)
    expect(either('I washed my car on Saturday', 'on', 'in')).toBe(false)
    expect(either('He put it into the box', 'into', 'in')).toBe(true)
    expect(either('We waited for two hours', 'for', 'during')).toBe(false)
    expect(either('The road is closed for repairs', 'for', 'during')).toBe(true)
    expect(either('Sleep is important for the brain', 'for', 'to')).toBe(true)
    expect(either('He wore a hat to the wedding', 'to', 'for')).toBe(true)
    expect(either('We listened to the band', 'to', 'for')).toBe(false)
    expect(either('The hills were covered with snow', 'with', 'by')).toBe(true)
    expect(either('I read a story about two sisters', 'about', 'of')).toBe(true)
  })

  it('목적어와 동사를 바꿈 → miss + order', () => {
    const t = item('We made a [decision] quickly.')
    const g = typed(t, 'We a decision made quickly')
    expect(g.diffs.some((d) => d.gp === 'order')).toBe(true)
    // 두 낱말 넘게 건너뛴 옮김은 굳은 차이 둘로 센다 → miss
    expect(g.res).toBe('miss')
    // 바로 옆과 자리만 바꾼 것(한 칸)은 하나 → near
    expect(typed(t, 'We made a quickly decision').res).not.toBe('ok')
  })

  it('같은 키 조각 둘(the, the)을 바꿔 놓음 → ok', () => {
    const t = item('The manager moved the [meeting] to Friday.', 'meeting#n')
    const theIds = t.chips.filter((c) => c.tok.k === 'the').map((c) => c.id)
    expect(theIds).toHaveLength(2)
    const order = t.ans.map((a) => t.chips.find((c) => c.tok === a)!.id)
    const swapped = order.map((id) => (id === theIds[0] ? theIds[1] : id === theIds[1] ? theIds[0] : id))
    expect(gradeChips(t, swapped, lex).res).toBe('ok')
  })
})

describe('관사 · 전치사', () => {
  it('the → a → soft + art (무른 차이)', () => {
    const t = item('She told me about the [decision] at lunch.')
    const g = typed(t, 'She told me about a decision at lunch')
    expect(g.res).toBe('soft')
    expect(gps(g)).toEqual(['art.the'])
    expect(g.diffs[0].hard).toBe(false)
  })

  it('the 만 되는 자리(the same)는 굳게', () => {
    const t = item('We made the same [decision] again.')
    const g = typed(t, 'We made a same decision again')
    expect(gps(g)).toEqual(['art.theonly'])
    expect(g.res).toBe('near')
  })

  it('관사를 빠뜨림 → near + 관사 · 빠뜨림', () => {
    const t = item('The manager made a [decision] quickly.')
    const g = typed(t, 'The manager made decision quickly')
    expect(g.res).toBe('near')
    expect(gps(g)).toEqual(['art.drop'])
  })

  it('a apple → 관사 · a/an', () => {
    const t = item('She ate an [apple] after lunch.', 'apple#n')
    expect(gps(typed(t, 'She ate a apple after lunch'))).toEqual(['art.aan'])
  })

  it('in → on → 전치사', () => {
    const t = item('We had a [meeting] in the morning.', 'meeting#n')
    const g = typed(t, 'We had a meeting on the morning')
    expect(gps(g)).toEqual(['prep.swap'])
    expect(g.res).toBe('near')
  })

  it('discuss about → 전치사 · 이 동사는 바로 목적어', () => {
    const t = item('We will [discuss] the plan tomorrow.', 'discuss#v')
    expect(gps(typed(t, 'We will discuss about the plan tomorrow'))).toEqual(['prep.direct'])
  })
})

describe('수 · 수 일치 · 시제', () => {
  it('decisions → decision → 복수', () => {
    const t = item('They made two hard [decisions] today.')
    expect(gps(typed(t, 'They made two hard decision today'))).toEqual(['num.pl'])
  })

  it('decision → decisions → 하나인 자리 (반대 방향은 다른 글)', () => {
    const t = item('She made a hard [decision] today.')
    expect(gps(typed(t, 'She made a hard decisions today'))).toEqual(['num.sg'])
    expect(subExplain('num', 'sg')).not.toBe(subExplain('num', 'pl'))
  })

  it('goes → go → 수 일치', () => {
    const t = item('She [goes] to school by bus.', 'go#v')
    expect(gps(typed(t, 'She go to school by bus'))).toEqual(['agr.agr'])
  })

  it('went → go, has gone → went → 시제', () => {
    const t = item('He [went] to the market yesterday.', 'go#v')
    expect(gps(typed(t, 'He go to the market yesterday'))).toEqual(['tense.form'])
    const h = item('She has [gone] to the market.', 'go#v')
    const g = typed(h, 'She went to the market')
    expect(gps(g)).toEqual(['tense.form'])
    expect(g.res).toBe('near')
  })
})

describe('꼴이 두 낱말에 걸친 낱말 · 때가 다른 -s (12/27)', () => {
  const sub = (en: string, got: string) => gps(typed(item(en), got)).join(' ')

  it('이름말이기도 한 동사의 -s 는 자리를 보고 동사로 읽는다: 수 일치를 틀린 것을 「둘 다 돼요」라고 받지 않는다', () => {
    const agr: [string, string][] = [
      ['She [works] here.', 'She work here'], ['The manager [helps] new staff.', 'The manager help new staff'], ['The manager [helps] us.', 'The manager help us'],
      ['The city [plans] to build a park.', 'The city plan to build a park'], ['My uncle [works] as an engineer.', 'My uncle work as an engineer'],
      ['The bus [smells] like onions.', 'The bus smell like onions'], ['The soup [tastes] bitter.', 'The soup taste bitter'], ['They [work] here.', 'They works here'],
      ['Wait until the rain [stops].', 'Wait until the rain stop'], ['I run when the boss [calls].', 'I run when the boss call'],
      ['They say the ticket [costs] twenty dollars.', 'They say the ticket cost twenty dollars'],
      ['They [work] hard and sell bread.', 'They works hard and sell bread'],
    ]
    for (const [en, got] of agr) {
      expect([en, sub(en, got)]).toEqual([en, 'agr.agr'])
      expect(typed(item(en), got).res).not.toBe('soft')
    }
  })

  it('did, can, to 뒤에 원형을 안 쓴 것은 시제나 복수가 아니라 「동사 원형」이다', () => {
    expect(sub("He didn't [go] home.", "He didn't went home")).toBe('form.base')
    expect(sub('He can [work] here.', 'He can works here')).toBe('form.base')
    expect(sub('She wants to [help] us.', 'She wants to helps us')).toBe('form.base')
    expect(sub('Did you [see] the key?', 'Did you saw the key')).toBe('form.base')
    expect(sub('It will not [have] a door.', 'It will not has a door')).toBe('form.base')
    // 원형 자리가 아니면 그대로
    expect(sub('They [go] home early.', 'They went home early')).toBe('tense.form')
    expect(sub('The scientists [study] birds and write reports.', 'The scientists studies birds and write reports')).toBe('agr.agr')
    // 겹이름말의 뒤 낱말은 이름말 그대로
    expect(sub('The sales [report] was long.', 'The sales reports was long')).toBe('num.sg')
    expect(subExplain('form', 'base')).toContain('didn')
  })

  it('한국인이 자주 하는 실수가 「둘 다 돼요」나 철자 실수로 통과하지 않는다', () => {
    expect(sub('She [likes] to cook.', 'She like to cook')).toBe('agr.agr')
    expect(sub('My cat likes to run across the [room].', 'My cat like to run across the room')).toBe('agr.agr')
    expect(sub('I liked the [room].', 'I like the room')).toBe('tense.form')
    expect(sub('I like the [room].', 'I likes the room')).toBe('agr.agr')
    expect(sub('The company needs skilled [workers].', 'The company needs skilled worker')).toBe('num.pl')
    expect(sub('The chef added fresh [herbs].', 'The chef added fresh herb')).toBe('num.pl')
    expect(sub('Participation in class [improves] learning.', 'Participation in class improve learning')).toBe('agr.agr')
    expect(sub('She lives near the [room].', 'She live near the room')).toBe('agr.agr')
    expect(sub('My grandfather lives on his [farm].', 'My grandfather live on his farm')).toBe('agr.agr')
    expect(sub('He leaves the [room] at six.', 'He leave the room at six')).toBe('agr.agr')
    expect(sub('The leaves are [red].', 'The leaf are red')).toBe('num.pl')
    // 그대로 둘 다 되는 자리
    expect(sub('Please read the [passages] again.', 'Please read the passage again')).toBe('num.either')
    expect(sub('They canceled the delayed [flights] again.', 'They canceled the delayed flight again')).toBe('num.either')
    expect(sub('Our team [works] hard.', 'Our team work hard')).toBe('agr.either')
    expect(sub('The staff at the hotel [helps] us.', 'The staff at the hotel help us')).toBe('agr.either')
  })

  it('이름말 자리의 -s 는 그대로 복수다', () => {
    const form = (en: string, k: string) => tokenize(en, lex).find((t) => t.k === k)?.form
    expect(form('He made promises you can\'t keep.', 'promises')).toBe('pl')
    expect(form('They repaired the bridge so that supplies could cross.', 'supplies')).toBe('pl')
    expect(form('The children stacked wooden blocks into a tall tower.', 'blocks')).toBe('pl')
    expect(form('The teacher used visual aids to explain the lesson.', 'aids')).toBe('pl')
    expect(form("I can't answer two phone calls at once.", 'calls')).toBe('pl')
    expect(form('We talked about our summer plans.', 'plans')).toBe('pl')
    expect(form('The policy affected test scores.', 'scores')).toBe('pl')
    expect(form('The festival features tribal music and dances from the mountains.', 'dances')).toBe('pl')
    expect(form('The street signs here are confusing.', 'signs')).toBe('pl')
    expect(form('Warm water is causing sea levels to rise.', 'levels')).toBe('pl')
    expect(form('When the rooster says so, we wake up.', 'says')).toBe('3sg')
  })

  it('정답이 지난 일이나 -ing 인데 -s 를 붙인 것은 수 일치가 아니라 시제다', () => {
    expect(sub('He [went] to the market yesterday.', 'He goes to the market yesterday')).toBe('tense.form')
    expect(sub('She [goes] to school by bus.', 'She went to school by bus')).toBe('tense.form')
    expect(sub('She [walks] to school.', 'She walked to school')).toBe('tense.form')
    expect(sub('She is [walking] to school.', 'She is walks to school')).toBe('tense.form')
    // 지금 일끼리는 그대로 수 일치
    expect(sub('They [walk] to school.', 'They walks to school')).toBe('agr.agr')
    expect(sub('She [works] here.', 'She work here')).toBe('agr.agr')
  })

  it('found, left, saw 처럼 다른 단어이기도 한 꼴은 상대와 같은 낱말로 읽는다', () => {
    expect(sub('She found a [key].', 'She find a key')).toBe('tense.form')
    expect(sub('She finds a [key].', 'She found a key')).toBe('tense.form')
    expect(sub('He left the [room].', 'He leave the room')).toBe('tense.form')
    expect(sub('He saw a [bird].', 'He see a bird')).toBe('tense.form')
    expect(sub('I thought about the [room].', 'I think about the room')).toBe('tense.form')
    expect(sub('The [leaf] is green.', 'The leaves is green')).toBe('num.sg')
    // 목표 단어로 읽은 found(설립하다)는 다른 낱말 그대로
    const f = item('They [found] a company together.', 'found#v')
    if (f) expect(gps(typed(f, 'They find a company together'))).not.toContain('tense.form')
  })
})

describe('목표 단어 · 여러 차이', () => {
  it('목표 단어 철자 한 글자 틀림 → spell + 철자 종류', () => {
    const en = 'The manager made a [decision] quickly.'
    const t = item(en, 'decision#n', 5)
    const g = gradeWrite(t, 'The manager made a decison quickly', lex, en)
    expect(g.diffs.map((d) => d.gp)).toEqual(['spell'])
    expect(g.diffs[0].spell).toBe('missing')
    expect(g.diffs[0].hard).toBe(true)
  })

  it('목표 단어를 유의어로 → soft + word', () => {
    const w = appWordsForTest().find((x) => x.id === 'decision#n')!
    const syn = w.syn?.[0]
    if (!syn) return
    const en = 'The manager made a [decision] quickly.'
    const t = item(en, 'decision#n', 5)
    const g = gradeWrite(t, `The manager made a ${syn} quickly`, lex, en)
    expect(g.res).toBe('soft')
    expect(gps(g)).toEqual(['word.syn'])
  })

  it('차이 둘(관사 + 전치사) → miss, 두 지점 모두 기록', () => {
    const t = item('We had a [meeting] in the morning.', 'meeting#n')
    const g = typed(t, 'We had meeting on the morning')
    expect(g.res).toBe('miss')
    expect(gps(g).sort()).toEqual(['art.drop', 'prep.swap'])
  })

  it('K1: 확인한 짝 표에 없는 철자는 같은 낱말로 보지 않는다 (12/20)', () => {
    for (const [r, a] of [['for', 'four'], ['sense', 'sence'], ['falling', 'faling'], ['does', 'des'], ['your', 'yor'], ['was', 'were']])
      expect(sameTok(r, a, lex.alt)).toBe(false)
    expect(sameTok('colour', 'color', lex.alt)).toBe(true)
    expect(sameTok('colours', 'colors', lex.alt)).toBe(true)
    expect(sameTok('realized', 'realised', lex.alt)).toBe(true)
    expect(sameTok('burnt', 'burned', lex.alt)).toBe(true)
    const en = 'I bought a gift [for] my sister.'
    expect(gradeWrite(item(en, 'gift#n', 5), 'I bought a gift four my sister', lex, en).res).not.toBe('ok')
    const en2 = 'It makes [sense] to wait.'
    expect(gradeWrite(item(en2, 'sense#n', 5), 'It makes sence to wait', lex, en2).res).not.toBe('ok')
  })

  it('옮김: 빠뜨림과 더함의 키가 같으면 하나', () => {
    const R = tokenize('I ate an apple', lex)
    const A = tokenize('I an apple ate', lex)
    expect(align(R, A).ops.filter((o) => o.op !== 'same').map((o) => o.op)).toEqual(['move'])
  })
})

describe('빈칸 여럿 (L4)', () => {
  const en = 'The manager made a [decision] in the morning.'
  const t = item(en, 'decision#n', 4)
  const right = Object.fromEntries(t.slots.map((s) => [s.id, s.kind === 'type' ? s.answer : s.answer]))

  it('칸이 만들어지고 목표 단어는 쓰는 칸', () => {
    expect(t.slots.some((s) => s.kind === 'type' && s.answer === 'decision')).toBe(true)
    expect(t.slots.filter((s) => s.kind === 'pick').length).toBeGreaterThan(0)
    expect(t.stake).toEqual(expect.arrayContaining(['word', 'spell']))
  })

  it('모두 맞으면 ok, 쓰는 칸에 표제어 꼴만 다르면 꼴 차이', () => {
    expect(gradeSlots(t, right, lex).res).toBe('ok')
    const typedSlot = t.slots.find((s) => s.kind === 'type')!
    const g = gradeSlots(t, { ...right, [typedSlot.id]: 'decisions' }, lex)
    // 정답이 하나(decision)인데 -s 를 붙임 → num.sg
    expect(gps(g)).toEqual(['num.sg'])
    expect(g.res).toBe('near')
  })

  it('쓰는 칸 끝에 마침표·쉼표를 붙여도 맞다 (Duet C1)', () => {
    const typedSlot = t.slots.find((s) => s.kind === 'type')!
    for (const tail of ['.', ',', '!', ' .']) expect(gradeSlots(t, { ...right, [typedSlot.id]: typedSlot.answer + tail }, lex).res).toBe('ok')
  })

  it('고르기 칸 a↔the 는 무름, ∅ 는 빠뜨림', () => {
    const art = t.slots.find((s) => s.gp === 'art' && s.answer === 'the')
    if (!art) return
    expect(gradeSlots(t, { ...right, [art.id]: 'a' }, lex).res).toBe('soft')
    expect(gps(gradeSlots(t, { ...right, [art.id]: '∅' }, lex))).toEqual(['art.drop'])
  })
})

describe('갈래 글', () => {
  it('채점이 내는 갈래마다 화면 이름과 설명이 있다', () => {
    const subs = ['art.drop', 'art.add', 'art.aan', 'art.the', 'art.a', 'art.theonly', 'prep.swap', 'prep.drop', 'prep.direct', 'prep.add', 'num.pl', 'num.sg', 'agr.agr', 'tense.form', 'order.move', 'subj.drop', 'form.to', 'form.base', 'verb.light', 'spell.spell', 'word.syn', 'word.word', 'word.drop', 'etc.etc']
    for (const s of subs) expect(SUB_KEYS).toContain(s)
  })
})
