import { describe, expect, it } from 'vitest'
import { askMade, fillSenses, koStem, pickPosAsk, posFront, ripeForAsk, sameStem, senseKey, twinKey, withPosAsk, withPosLearned } from './pos'
import { word } from './testkit'

/* 품사가 여러 개인 단어 (12/23): 앞면 품사 표시, 한 번 묻기, 빈칸 문장 돌려 내기의 규칙 */

describe('뜻 줄기 견주기', () => {
  it('끝말을 떼되 두 글자는 남긴다', () => {
    expect(koStem('대답하다')).toBe('대답')
    expect(koStem('성인의')).toBe('성인')
    expect(koStem('정의')).toBe('정의') // 「의」를 떼면 한 글자라 그대로
    expect(koStem('효과적인')).toBe('효과')
  })
  it('품사만 바꾼 같은 뜻은 같다', () => {
    expect(sameStem('대답', '대답하다')).toBe(true)
    expect(sameStem('확인하다', '확인, 수표')).toBe(true)
    expect(sameStem('체포하다', '체포')).toBe(true)
    expect(sameStem('도전', '도전하다, 이의를 제기하다')).toBe(true)
  })
  it('뜻이 다르면 다르다', () => {
    expect(sameStem('요금', '청구하다')).toBe(false)
    expect(sameStem('주소', '다루다, 연설하다')).toBe(false)
    expect(sameStem('어른', '성인의')).toBe(false)
    expect(sameStem('팔', '무장시키다')).toBe(false)
  })
  it('괄호 안 풀이와 가운뎃점은 견주지 않는다', () => {
    expect(sameStem('고려하다(~로)', '고려')).toBe(true)
    expect(sameStem('사랑·애정', '사랑하다')).toBe(true)
  })
})

describe('① 앞면 품사 표시', () => {
  it('품사가 하나뿐이면 보이지 않는다', () => {
    expect(posFront(word({ pos: 'v' }))).toBeNull()
    expect(posFront(word({ pos: 'v', posList: ['v'], moreSenses: [{ ko: '포기하다' }] }))).toBeNull()
  })
  it('품사 목록, 다른 품사 뜻, 같은 표제어의 다른 줄 가운데 하나라도 있으면 보인다', () => {
    expect(posFront(word({ pos: 'n', posList: ['n', 'v'] }))).toEqual({ pos: 'n', others: ['v'] })
    expect(posFront(word({ pos: 'n', moreSenses: [{ ko: '청구하다', pos: 'v' }] }))?.others).toEqual(['v'])
    expect(posFront(word({ pos: 'n' }), ['v', 'adj'])?.others).toEqual(['v', 'adj'])
  })
  it('같은 품사는 한 번만, 품사를 모르는 단어(x)는 빼고', () => {
    expect(posFront(word({ pos: 'n', posList: ['n', 'v'], moreSenses: [{ ko: '청구하다', pos: 'v' }] }), ['v'])?.others).toEqual(['v'])
    expect(posFront(word({ pos: 'x', posList: ['x', 'n'] }))).toBeNull()
    expect(posFront(word({ pos: 'n', posList: ['n', 'x'] }))).toBeNull()
  })
})

describe('②④ 한 번 묻기', () => {
  const charge = word({ lemma: 'charge', pos: 'n', ko: '요금', moreSenses: [{ ko: '책임' }, { ko: '청구하다', pos: 'v' }, { ko: '충전하다', pos: 'v' }] })

  it('나머지 뜻을 앞에서부터 하나, 같은 품사의 다른 뜻도 묻는다 (12/31)', () => {
    expect(pickPosAsk(charge, [])).toEqual({ kind: 'sense', key: 's:책임', sense: 0, pos: 'n', ko: '책임', same: true })
    expect(pickPosAsk(charge, [], [0])).toEqual({ kind: 'sense', key: 's:청구하다', sense: 1, pos: 'v', ko: '청구하다' })
  })
  it('한 번 물은 뜻, 이미 카드가 있는 뜻은 건너뛴다', () => {
    const asked = { ...charge, posAsk: withPosAsk(charge, senseKey('청구하다'), false, 1) }
    expect(pickPosAsk(asked, [], [0])).toMatchObject({ sense: 2 })
    expect(pickPosAsk(charge, [], [0, 1])).toMatchObject({ sense: 2 })
    expect(pickPosAsk(charge, [], [0, 1, 2])).toBeNull()
  })
  it('목표 전(1단계)에는 뜻을 묻지 않고 품사만 다른 짝만 묻는다 (12/31)', () => {
    expect(pickPosAsk(charge, [], [], { senses: false })).toBeNull()
    const verb = word({ lemma: 'check', pos: 'v', ko: '확인하다', moreSenses: [{ ko: '저지하다' }] })
    const noun = word({ lemma: 'check', pos: 'n', ko: '확인, 수표' })
    expect(pickPosAsk(verb, [verb, noun], [], { senses: false })).toEqual({ kind: 'twin', key: twinKey('check#n'), word: noun })
  })
  it('자주 쓰는 뜻부터 묻고, 드문 뜻은 묻지 않는다 (12/31)', () => {
    const bank = word({ lemma: 'bank', pos: 'n', ko: '은행', moreSenses: [{ ko: '비탈', f: 3 }, { ko: '둑', f: 2 }, { ko: '저장고' }, { ko: '예금하다', pos: 'v', f: 1 }] })
    expect(pickPosAsk(bank, [])).toMatchObject({ sense: 3, ko: '예금하다' })
    // 등급이 같으면 적힌 순서. 등급이 없는 뜻은 「가끔」으로 본다
    expect(pickPosAsk(bank, [], [3])).toMatchObject({ sense: 1, same: true })
    expect(pickPosAsk(bank, [], [3, 1])).toMatchObject({ sense: 2 })
    expect(pickPosAsk(bank, [], [3, 1, 2])).toBeNull()
  })
  it('물어서 만든 카드와 직접 고른 카드를 가른다 (12/31)', () => {
    const k = senseKey('청구하다')
    expect(askMade(charge, 1)).toBe(false)
    expect(askMade({ ...charge, posAsk: [{ k, at: 1, ok: false }] }, 1)).toBe(true)
    // 물어서 만든 카드가 자리 잡은 것 (okAt)
    expect(askMade({ ...charge, posAsk: [{ k, at: 1, ok: true, okAt: 9 }] }, 1)).toBe(true)
    // 물었을 때 안 뜻, 직접 고른 카드가 자리 잡은 것은 카드를 물어서 만든 것이 아니다
    expect(askMade({ ...charge, posAsk: [{ k, at: 1, ok: true }] }, 1)).toBe(false)
    expect(askMade({ ...charge, posAsk: [{ k, at: 1, ok: false }] }, 0)).toBe(false)
    expect(askMade(undefined, 0)).toBe(false)
  })
  it('품사만 바꾼 같은 뜻은 묻지 않는다', () => {
    const answer = word({ lemma: 'answer', pos: 'n', ko: '대답', moreSenses: [{ ko: '대답하다', pos: 'v' }] })
    expect(pickPosAsk(answer, [])).toBeNull()
  })
  it('대표 뜻이 아닌 같은 품사 뜻과만 줄기가 같으면 한 번 묻는다 (12/25 결정)', () => {
    // 같은 품사의 다른 뜻(확인하다)을 안다고 그 명사 뜻까지 아는 것으로 치지 않는다. 12/31 부터는 같은 품사의 다른 뜻도 따로 묻는다
    const check = word({ lemma: 'check', pos: 'v', ko: '살펴보다', moreSenses: [{ ko: '확인하다' }, { ko: '확인', pos: 'n' }] })
    expect(pickPosAsk(check, [])).toMatchObject({ sense: 0, ko: '확인하다', same: true })
    expect(pickPosAsk(check, [], [0])).toEqual({ kind: 'sense', key: senseKey('확인'), sense: 1, pos: 'n', ko: '확인' })
    expect(pickPosAsk({ ...check, posAsk: withPosAsk(check, senseKey('확인'), true, 1) }, [], [0])).toBeNull()
  })
  it('그 품사가 따로 줄로 있으면 그 줄이 맡는다', () => {
    const noun = word({ lemma: 'address', pos: 'n', ko: '주소', moreSenses: [{ ko: '다루다', pos: 'v' }] })
    const verb = word({ lemma: 'address', pos: 'v', ko: '다루다, 연설하다' })
    expect(pickPosAsk(noun, [noun, verb])).toBeNull()
  })
  it('뜻 줄기가 같은 다른 품사 줄은 아직 안 배웠을 때 한 번 묻는다', () => {
    const verb = word({ lemma: 'check', pos: 'v', ko: '확인하다' })
    const noun = word({ lemma: 'check', pos: 'n', ko: '확인, 수표' })
    expect(pickPosAsk(verb, [verb, noun])).toEqual({ kind: 'twin', key: twinKey('check#n'), word: noun })
    expect(pickPosAsk(verb, [verb, { ...noun, status: 'learning' }])).toBeNull()
    expect(pickPosAsk({ ...verb, posAsk: withPosAsk(verb, twinKey('check#n'), false, 1) }, [verb, noun])).toBeNull()
  })
  it('뜻이 다른 줄은 묻지 않는다 (차례가 되면 새 단어로 배운다)', () => {
    const noun = word({ lemma: 'arm', pos: 'n', ko: '팔' })
    const verb = word({ lemma: 'arm', pos: 'v', ko: '무장시키다' })
    expect(pickPosAsk(noun, [noun, verb])).toBeNull()
  })
  it('겹쳐서 빼 둔 시작용 단어는 줄로 치지 않는다', () => {
    const noun = word({ lemma: 'force', pos: 'n', ko: '힘', moreSenses: [{ ko: '강요하다', pos: 'v' }] })
    const seed = word({ lemma: 'force', pos: 'v', ko: '강요하다', source: 'seed', status: 'suspended' })
    expect(pickPosAsk(noun, [noun, seed])).toMatchObject({ kind: 'sense', sense: 0 })
  })
  it('물을 만큼 단단한가: 두 번 넘게 답했고 7일 이상, 졸업한 확인 카드는 바로', () => {
    const c = (reps: number, stability: number, grad?: number) => ({ skill: 'meaning' as const, grad, fsrs: { reps, stability } as never })
    expect(ripeForAsk(c(2, 7))).toBe(true)
    expect(ripeForAsk(c(2, 6.9))).toBe(false)
    expect(ripeForAsk(c(1, 12))).toBe(false)
    expect(ripeForAsk(c(1, 33, 1))).toBe(true)
    expect(ripeForAsk({ ...c(5, 30), skill: 'sense' })).toBe(false)
  })
  it('같은 것을 다시 적으면 새 기록으로 바꾼다', () => {
    const a = withPosAsk({ posAsk: [{ k: 's:청구하다', at: 1, ok: false }] }, 's:청구하다', true, 2)
    expect(a).toEqual([{ k: 's:청구하다', at: 2, ok: true }])
  })
  it('카드가 자리 잡으면: 몰라서 만든 카드는 물은 시각을 두고 자리 잡은 시각을 더한다 (12/25)', () => {
    expect(withPosLearned({ posAsk: [{ k: 's:돌격', at: 3, ok: false }, { k: 's:청구하다', at: 1, ok: false }] }, 's:청구하다', 9)).toEqual([
      { k: 's:돌격', at: 3, ok: false },
      { k: 's:청구하다', at: 1, ok: true, okAt: 9 },
    ])
    // 물은 적 없이 직접 만든 카드는 자리 잡은 시각으로 적는다 (물어서 만든 카드가 아니라는 표시: okAt 없음)
    expect(withPosLearned({}, 's:청구하다', 9)).toEqual([{ k: 's:청구하다', at: 9, ok: true }])
  })
})

describe('③ 빈칸 문장으로 낼 다른 품사 뜻', () => {
  it('품사만 바꾼 같은 뜻은 바로 낸다', () => {
    const answer = word({ lemma: 'answer', pos: 'n', ko: '대답', moreSenses: [{ ko: '해답' }, { ko: '대답하다', pos: 'v' }] })
    expect(fillSenses(answer)).toEqual([1])
  })
  it('뜻이 다른 것은 안다고 확인된 뒤에만', () => {
    const charge = word({ lemma: 'charge', pos: 'n', ko: '요금', moreSenses: [{ ko: '청구하다', pos: 'v' }] })
    expect(fillSenses(charge)).toEqual([])
    expect(fillSenses({ ...charge, posAsk: [{ k: 's:청구하다', at: 1, ok: false }] })).toEqual([])
    expect(fillSenses({ ...charge, posAsk: [{ k: 's:청구하다', at: 1, ok: true }] })).toEqual([0])
  })
  it('대표 뜻이 아닌 같은 품사 뜻과만 줄기가 같으면 확인된 뒤에만', () => {
    // 12/24: strike 를 「치다」로만 배웠는데 빈칸 카드가 「파업」을 단서로 냈다 (같은 품사의 다른 뜻 「파업하다」는 앱이 따로 묻지 않는다)
    const strike = word({ lemma: 'strike', pos: 'v', ko: '치다, 부딪치다', moreSenses: [{ ko: '파업하다' }, { ko: '파업', pos: 'n' }] })
    expect(fillSenses(strike)).toEqual([])
    expect(fillSenses({ ...strike, posAsk: [{ k: senseKey('파업'), at: 1, ok: true }] })).toEqual([1])
    // 대표 뜻과 줄기가 같은 것은 예전처럼 바로
    const request = word({ lemma: 'request', pos: 'n', ko: '요청', moreSenses: [{ ko: '부탁' }, { ko: '요청하다', pos: 'v' }] })
    expect(fillSenses(request)).toEqual([1])
  })
  it('그 품사가 따로 줄로 있으면 내지 않는다', () => {
    const answer = word({ lemma: 'answer', pos: 'n', ko: '대답', moreSenses: [{ ko: '대답하다', pos: 'v' }] })
    expect(fillSenses(answer, ['v'])).toEqual([])
  })
})
