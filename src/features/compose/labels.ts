import { stick } from '@/components/Lines'
import type { Mode } from './items'
import type { GP } from './tokens'

/*
 * 화면에 뜨는 지점 이름과 갈래별 한 줄 설명 (문서 5.2 · 부록 C). 해요체, 꾸짖지 않는 글로.
 * 글을 늘리거나 고칠 때는 문서 1장의 문법 거리 표를 먼저 본다.
 */

export const GP_NAME: Record<GP, string> = {
  art: '관사',
  num: '복수',
  prep: '전치사',
  tense: '시제와 동사 꼴',
  agr: '수 일치',
  order: '어순',
  subj: '주어',
  verb: '동사 고르기',
  form: 'to / -ing',
  spell: '철자',
  word: '낱말',
  etc: '기타',
}

/** 문법 거리 한 줄 (통계 카드에서 지점 이름 옆) */
export const GP_DISTANCE: Partial<Record<GP, string>> = {
  art: '한국어에 없는 것이라 오래 걸려요',
  num: '「들」을 빼도 되는 한국어와 달라요',
  prep: '조사와 하나씩 맞지 않아요',
  tense: '완료, 진행의 쓰임이 한국어와 달라요',
  agr: '한국어에 없는 규칙이에요',
  order: '동사 자리가 한국어와 반대예요',
  subj: '한국어는 주어를 빼도 돼요',
  verb: '「하다」 하나가 여럿으로 갈려요',
}

/** 갈래 키 → [화면 이름, 한 줄 설명] */
const SUB: Record<string, [string, string]> = {
  'art.drop': ['관사 / 빠뜨림', '셀 수 있는 것 하나를 말할 땐 a/an이나 the가 꼭 붙어요. 한국어에 없는 말이라 가장 오래 걸리는 곳이에요.'],
  'art.add': ['관사 / 필요 없는 자리', '셀 수 없는 것, 여럿을 두루 말할 땐 관사 없이 써요.'],
  'art.addthe': ['관사 / 이 문장에선 관사 없이', '틀린 건 아니에요. 서로 아는 그들을 가리킬 땐 the, 처음 꺼내는 여럿은 관사 없이 써요.'],
  'art.aan': ['관사 / a/an', '다음 말이 모음 소리로 시작하면 an이에요. 글자가 아니라 소리로 정해요(an hour, a university).'],
  'art.the': ['관사 / 이 문장에선 the', '틀린 건 아니에요. 서로 아는 그것을 가리킬 땐 the, 처음 꺼내는 하나는 a예요.'],
  'art.a': ['관사 / 이 문장에선 a', '틀린 건 아니에요. 처음 꺼내는 하나는 a, 서로 아는 그것을 가리킬 땐 the예요.'],
  'art.theonly': ['관사 / the만 되는 자리', 'same, only, first, 최상급 앞이나, 하나뿐인 것(the sun, the world) 앞에는 the만 써요.'],
  'prep.swap': ['전치사', '조사와 하나씩 맞지 않아요. 앞 낱말과 덩어리로 외우는 게 빨라요.'],
  'prep.either': ['전치사 / 둘 다 돼요', '이 자리에는 둘 다 쓸 수 있어요. 이 문장에서는 이 말을 썼어요.'],
  'prep.drop': ['전치사 / 빠뜨림', '이 말은 뒤에 전치사가 꼭 붙어요(listen to, wait for). 덩어리로 외워요.'],
  'prep.direct': ['전치사 / 이 동사는 바로 목적어', '한국어로는 「~에 대해」가 붙지만 이 동사는 뒤에 바로 목적어가 와요.'],
  'prep.add': ['전치사 / 필요 없는 자리', '이 자리엔 전치사 없이 바로 이어져요.'],
  'num.pl': ['복수', '여럿이면 -s를 꼭 붙여요. 한국어 「들」은 빼도 되지만 영어는 안 돼요.'],
  'num.either': ['단수와 복수 / 둘 다 돼요', '한국어 뜻만으로는 하나인지 여럿인지 알 수 없어요. 이 문장에서는 이 꼴을 썼어요.'],
  'num.sg': ['복수 / 하나인 자리', '이 자리는 하나예요. a, one, each, every 뒤나 하나를 가리킬 땐 -s 없이 써요.'],
  'agr.either': ['수 일치 / 둘 다 돼요', 'team, family, staff처럼 하나로도 여럿으로도 보는 말 뒤나 If I were you 같은 가정에서는 둘 다 써요.'],
  'agr.agr': ['수 일치', '주어가 하나(he, she, it, 단수 명사)면 동사에 -s가 붙고, I, you나 여럿이면 붙지 않아요.'],
  'tense.form': ['시제 / 동사 꼴', '언제 일인지를 동사 꼴로 나타내요. 해석의 「~했다 / ~해 왔다 / ~하고 있다」를 다시 봐요.'],
  'order.near': ['어순', '낱말은 맞고, 이웃한 두 낱말의 차례만 바뀌었어요.'],
  'order.move': ['어순', '영어는 주어 다음에 바로 동사가 와요. 꾸미는 말은 그 뒤로 가요.'],
  'subj.drop': ['주어', '영어 문장은 주어가 꼭 있어요. 가리킬 것이 없으면 it이나 there를 세워요.'],
  'form.to': ['to / -ing', '전치사 뒤엔 -ing, 「~하려고, ~하기를」은 to + 원형이에요.'],
  'form.base': ['동사 원형', 'to나 can, will, did 뒤에는 동사를 -s나 과거형 없이 원래 꼴로 써요(didn\'t go, can help).'],
  'verb.either': ['동사 고르기 / 둘 다 돼요', '이 말과는 두 동사가 다 어울려요. 여기서는 이 동사를 썼어요.'],
  'verb.light': ['동사 고르기', '「하다」가 영어에선 make, do, take, have로 갈려요. 명사와 짝으로 외워요.'],
  'spell.spell': ['철자', '뜻은 맞았어요. 철자만 한 번 더 봐요.'],
  'spell.apos': ['줄임말', '줄임말은 빠진 글자 자리에 작은따옴표를 넣어요(is\u00a0not\u00a0→\u00a0isn\'t).'],
  'word.syn': ['다른 말', '뜻은 통해요. 이 문장에서는 이 단어를 썼어요.'],
  'word.word': ['낱말', '이 자리엔 다른 낱말이 와요. 한글 뜻을 다시 봐요.'],
  'word.drop': ['낱말 / 빠뜨림', '빠진 낱말이 있어요. 한글 뜻의 말을 하나씩 짚어 봐요.'],
  'etc.etc': ['기타', '정답 문장과 한 번 견주어 봐요.'],
}

export function subName(gp: GP, sub: string): string {
  return SUB[`${gp}.${sub}`]?.[0] ?? GP_NAME[gp]
}

export function subExplain(gp: GP, sub: string): string {
  return stick(SUB[`${gp}.${sub}`]?.[1] ?? '')
}

/** 갈래 키 전부 (시험: 채점이 내는 갈래마다 글이 있는지) */
export const SUB_KEYS = Object.keys(SUB)

/** 단 이름 (문서 3.2) */
export const LV_NAME = ['덩어리', '뒷부분 놓기', '다 놓기', '함정 섞어 놓기', '빈칸 여럿', '직접 쓰기'] as const
export const LV_HOW = [
  '뜻에 맞는 덩어리를 조각으로 놓아요',
  '앞쪽은 놓여 있어요. 뒷부분만 순서대로 놓아요',
  '조각을 모두 순서대로 놓아요',
  '안 쓰는 조각이 두 개 섞여 있어요',
  '목표 단어는 직접 쓰고, 작은 말은 골라요',
  '한글 뜻만 보고 문장을 직접 써요',
] as const

/* ---------------- 연습 꼴 (12/12, docs/handoff/sentence-plus.md) ---------------- */

export const MODE_NAME: Record<Mode, string> = { dict: '듣고 쓰기', fix: '틀린 곳 고치기', fast: '빠르게 다시' }
/** 시작 창 첫 줄 */
export const MODE_INTRO: Record<Mode, string> = {
  dict: '문장을 듣고 그대로 받아써요. 약하게 들리는 a, the, -s까지 잡는 연습이에요.',
  fix: '한 군데가 틀린 문장이 나와요. 한글 뜻과 견주어 틀린 곳을 찾아 고쳐요.',
  fast: '전에 맞힌 문장을 시간 안에 다시 만들어요. 아는 문장을 빨리 꺼내는 연습이에요.',
}
export const MODE_HOW: Record<Mode, string> = {
  dict: '몇 번이든 다시 듣고, 천천히도 들을 수 있어요',
  fix: '틀린 낱말을 누르고, 바른 말을 고르거나 써요',
  fast: '위의 막대가 다 줄기 전에 조각을 모두 놓아요',
}
/** 듣고 쓰기에서 약하게 읽는 말을 놓쳤을 때 (채점 화면 한 줄) */
export const DICT_WEAK_NOTE = '관사, 전치사, -s, -ed는 약하게 읽어서 잘 안 들려요. 소리만으로는 어렵고, 문법으로 채워 넣어야 들려요.'
/** 고치기 힌트: 어느 쪽 문제인지 */
export const FIX_HINT: Partial<Record<GP, string>> = {
  art: '관사(a, an, the) 쪽이에요',
  prep: '전치사 쪽이에요',
  num: '하나인지 여럿인지를 봐요',
  agr: '주어와 동사의 수가 맞는지 봐요',
  tense: '동사 꼴을 봐요',
  form: 'to와 -ing를 봐요',
}
