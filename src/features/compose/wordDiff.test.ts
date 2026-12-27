import { describe, expect, it } from 'vitest'
import { appWordsForTest } from './testdata'
import { gradeSlots, gradeWrite } from './grade'
import { makeItem } from './items'
import { SUB_KEYS } from './labels'
import { buildLexicon } from './tokens'

/*
 * 12/27 코덱스가 쓴 틀린 문장과 맞는 문장을 채점해 보고 더한 규칙.
 * 줄마다 [정답, 쓴 문장, 결과, 갈래]. 정답의 [ ] 는 목표 단어 자리다
 */
const lex = buildLexicon(appWordsForTest())
const item = (en: string, ko = '뜻', lv: 4 | 5 = 5) => makeItem({ key: 'k', wordId: 'x', en, ko }, lv, lex, {}, () => 0.42)!
const check = (en: string, typed: string, ko?: string) => {
  const g = gradeWrite(item(en, ko), typed, lex, en)
  for (const d of g.diffs) expect(SUB_KEYS, `${d.gp}.${d.sub}`).toContain(`${d.gp}.${d.sub}`)
  return `${g.res === 'ok' || g.res === 'soft' ? '맞음' : '틀림'} ${g.diffs.map((d) => `${d.gp}.${d.sub}`).join(',')}`.trim()
}
const rows = (list: [string, string, string][]) => {
  for (const [en, typed, want] of list) expect(check(en, typed), typed).toBe(want)
}

describe('철자가 가까워도 다른 낱말이면 틀린다', () => {
  it('형용사와 부사, 대명사 꼴, 견주는 꼴, -ing 와 -ed', () => {
    rows([
      ['Be [careful] with that knife.', 'Be carefully with that knife', '틀림 word.ly'],
      ['I accidentally [left] my umbrella.', 'I accidental left my umbrella', '틀림 word.ly'],
      ['Thanks for your [help] today.', 'Thanks for you help today', '틀림 word.pron'],
      ['This box is [heavier] than that one.', 'This box is heavy than that one', '틀림 word.comp'],
      ['This box is [heavier] than that one.', 'This box is more heavier than that one', '틀림 word.comp'],
      ['I was [bored] by the film.', 'I was boring by the film', '틀림 word.feel'],
    ])
  })
  it('설명에 I 를 대문자로 보여 준다', () => {
    const g = gradeWrite(item('I [bought] a new bag.'), 'my bought a new bag', lex, 'I [bought] a new bag.')
    expect(g.diffs[0]).toMatchObject({ gp: 'word', sub: 'pron', want: 'I', got: 'my' })
  })
  it('its 와 it’s, your 와 you’re', () => {
    rows([
      ['She has lost its [value].', "She has lost it's value", '틀림 word.its'],
      ['They finished their [work].', "They finished they're work", '틀림 word.its'],
      ["It's a [good] idea.", 'It is a good idea', '맞음'],
    ])
  })
  it('수에 맞추는 말과 셀 수 없는 말', () => {
    rows([
      ['These [questions] are hard.', 'This questions are hard', '틀림 num.det'],
      ['We need the [information] today.', 'We need the informations today', '틀림 num.mass'],
      ['The children [played] outside.', 'The childs played outside', '틀림 num.irr'],
      ['He packed for the three-day [trip].', 'He packed for the three-days trip', '틀림 num.adj'],
      ['The arena can [seat] twenty thousand people.', 'The arena can seat twenty thousands people', '틀림 num.unit'],
      ['Are there any cookies [left]?', 'Are there any cookie left?', '틀림 num.pl'],
    ])
  })
})

describe('써도 되고 빼도 되는 말', () => {
  it('that, which, who', () => {
    rows([
      ['He told me that it was [late].', 'He told me it was late', '맞음 word.that'],
      ['This is the [book] I bought.', 'This is the book that I bought', '맞음 word.that'],
      ['This is the [book] I bought.', 'This is the book who I bought', '틀림 etc.etc'],
      ['He is a man who [tells] the truth.', 'He is a man that tells the truth', '맞음 word.relok'],
      ['He is a man who [tells] the truth.', 'He is a man which tells the truth', '틀림 word.rel'],
      ['The idea that he [left] is wrong.', 'The idea which he left is wrong', '틀림 etc.etc'],
      ['Last year we [moved] to Seoul.', 'Last year that we moved to Seoul', '틀림 etc.etc'],
      ["Don't wake the [baby]. She just fell asleep.", "Don't wake the baby that she just fell asleep", '틀림 etc.etc'],
      ['She [saw] that film last night.', 'She saw film last night', '틀림 etc.etc'],
    ])
  })
  it('이음말을 둘 쓴 것과 주어 자리의 who 를 뺀 것', () => {
    rows([
      ['Although it was [cold], we went out.', 'Although it was cold, but we went out', '틀림 word.conj'],
      ['Because it [rained], we stayed home.', 'Because it rained, so we stayed home', '틀림 word.conj'],
      ['The people who live [here] are kind.', 'The people live here are kind', '틀림 word.reldrop'],
      ['This is [better] than that.', 'This is more better than that', '틀림 word.comp'],
      ['I enjoy reading [novels].', 'I enjoy read novels', '틀림 form.to'],
    ])
  })
  it('help 뒤의 to, begin 뒤의 to 와 -ing, 보고 듣는 동사 뒤', () => {
    rows([
      ['This app helps students [edit] videos.', 'This app helps students to edit videos', '맞음 form.either'],
      ['It started to [rain] at night.', 'It started raining at night', '맞음 form.either'],
      ['It started to [rain] at night.', 'It started rain at night', '틀림 form.to'],
      ['We heard the band [play] in the rain.', 'We heard the band playing in the rain', '맞음 form.either'],
      ['The joke made me [laugh] again.', 'The joke made me to laugh again', '틀림 form.base'],
    ])
  })
})

describe('빠뜨리거나 더한 be 와 주어', () => {
  it('갈래를 짚어 준다', () => {
    rows([
      ['I am [happy] with it.', 'I happy with it', '틀림 tense.be'],
      ['I [agree] with it.', 'I am agree with it', '틀림 tense.noBe'],
      ['Boil the [water] before you add salt.', 'Boil the water before add salt', '틀림 subj.drop'],
    ])
  })
})

describe('주어와 동사를 함께 바꾼 것', () => {
  it('둘 다 바꾸면 맞고 하나만 바꾸면 틀린다', () => {
    rows([
      ['The dog in the [park] is barking.', 'The dogs in the park are barking', '맞음 num.either'],
      ['The dog in the [park] is barking.', 'The dogs in the park is barking', '틀림 num.sg'],
      ['The [dog] barks at night.', 'The dogs bark at night', '맞음 num.either'],
      ['The [dog] barks at night.', 'The dog bark at night', '틀림 agr.agr'],
    ])
    // 한국어에 「들」이 있으면 여럿이라고 알려 준 것이다
    expect(check('The [dogs] are barking.', 'The dog is barking', '개들이 짖고 있다.')).toMatch(/^틀림/)
  })
  it('If you was 는 틀리고 If he was 는 받는다', () => {
    rows([
      ['If you were [tired], you should rest.', 'If you was tired, you should rest', '틀림 agr.agr'],
      ['If he were [rich], he would travel.', 'If he was rich, he would travel', '맞음 agr.either'],
    ])
  })
})

describe('순서와 전치사', () => {
  it('순서를 바꿔도 되는 말', () => {
    rows([
      ['The [company] grew quickly after the war.', 'The company quickly grew after the war', '맞음 order.either'],
      ['She quickly [closed] the door.', 'She closed quickly the door', '틀림 order.near'],
      ['Few plants live in a hot and dry [desert].', 'Few plants live in a dry and hot desert', '맞음 order.either'],
    ])
  })
  it('뜻이 같은 전치사만 받는다', () => {
    rows([
      ['He put the [coin] in the box.', 'He put the coin into the box', '맞음 prep.either'],
      ['The [film] was shot in a village.', 'The film was shot into a village', '틀림 prep.swap'],
      ['I looked at the [school].', 'I looked in the school', '틀림 prep.swap'],
      ['They trained for six [months].', 'They trained to six months', '틀림 prep.swap'],
      ['Many professors [retire], although some continue.', 'Many professors retire, though some continue', '맞음 word.syn'],
      ['They go to school by [bus].', 'They go to educate by bus', '틀림 word.word'],
      ['Each of the [rooms] has a bed.', 'Every of the rooms has a bed', '틀림 word.word'],
      ['She walked towards the [gate].', 'She walked toward the gate', '맞음'],
    ])
  })
})

describe('숫자와 빈칸', () => {
  it('소수점과 21th', () => {
    expect(check('The [package] weighs 1.5kg.', 'The package weighs 15kg')).not.toBe('맞음')
    expect(check('She [finished] twenty-first.', 'She finished 21st')).toBe('맞음')
    expect(check('She [finished] twenty-first.', 'She finished 21th')).toMatch(/^틀림/)
  })
  it('빈칸에 여러 낱말을 쓰면 첫 낱말만 보고 받지 않는다', () => {
    const t = item('The manager made a [decision] to move the meeting.', '뜻', 4)
    const s = t.slots.find((x) => x.kind === 'type')!
    const right = Object.fromEntries(t.slots.map((x) => [x.id, x.answer]))
    expect(gradeSlots(t, right, lex).res).toBe('ok')
    expect(gradeSlots(t, { ...right, [s.id]: `${s.answer}s are good` }, lex).res).not.toMatch(/ok|soft/)
  })
})
