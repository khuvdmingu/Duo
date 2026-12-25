import { listTitle, sortEpisodes, type Episode } from './episodes'
import { heardRatio, type RadioPosMap } from './radioStore'

/*
 * 라디오 서가 (12/25): 회차를 카테고리 → 묶음으로 나누고, 줄마다 서로 다른 점(번호, 접사, 소리)을 앞세운다.
 * 전에는 편성 차례 한 줄에 68편이 섞여 화면 11장이었고, 단어 회차는 제목이 모두 「B2 단어 10개」로 시작했다.
 * 묶음은 id, 제목, words 에서 저절로 나온다 → 매일 들어오는 회차도 따로 적을 것 없이 제자리에 들어간다.
 * 새 카테고리는 episodes.json 의 categories 에 이름과 아이콘만 있으면 보인다. 짧은 이름과 색은 LOOKS 에 한 줄 더한다.
 */

export interface CatLook {
  /** 아래 탭 이름 (두세 글자) */
  short: string
  /** 서가 칸 아래 한 줄 */
  desc: string
  /** 서가 칸 그림으로 쓸 회차 (없으면 그 카테고리 첫 회차) */
  cover?: string
  /** 색 (radio.css 의 rc-*) */
  tone: string
}

const LOOKS: Record<string, CatLook> = {
  words: { short: '단어', desc: '열 단어씩, 어원과 함께', cover: 'ep001-ko', tone: 'rc-words' },
  affix: { short: '접사', desc: '앞뒤 조각으로 뜻 짐작하기', cover: 'ep002-ko', tone: 'rc-affix' },
  pron: { short: '발음', desc: '헷갈리는 소리와 리듬', cover: 'ep003-ko', tone: 'rc-pron' },
  test: { short: '유형', desc: '시험 문제 유형마다 푸는 법', cover: 't-rac', tone: 'rc-test' },
  speak: { short: '표현', desc: '말하고 쓸 때 꺼내 쓰는 틀', tone: 'rc-speak' },
}

export const lookOf = (key: string, label = key): CatLook => LOOKS[key] ?? { short: label.slice(0, 3).trim(), desc: '', tone: 'rc-etc' }

/** 단어 회차 번호: w012 → 12 (아니면 null) */
export function episodeNo(e: Pick<Episode, 'id'>): number | null {
  const m = /^w0*(\d+)$/.exec(e.id)
  return m ? Number(m[1]) : null
}

/** 접사 회차의 접사: 「접미사 -able, -ible - 철자와 뜻」 → ['-able', '-ible']. 제목에 없으면 id 로 (a-dis → 'dis-') */
export function affixMarks(e: Pick<Episode, 'id' | 'title'>): string[] {
  const head = listTitle({ title: e.title, summary: '' }).head
  const found = head.match(/(?<![a-z])-[a-z]+(?![a-z-])|(?<![a-z-])[a-z]+-(?![a-z])/g)
  if (found) return [...new Set(found)]
  const suffix = /접미사/.test(e.title)
  const base = /접[두미]사 ([a-z]+)/.exec(e.title)?.[1] ?? /^a-([a-z]+)$/.exec(e.id)?.[1]
  return base ? [suffix ? `-${base}` : `${base}-`] : []
}

export interface RowText {
  /** 굵은 첫 줄 */
  main: string
  /** 아랫줄 */
  sub: string
  /** 첫 줄이 영어인가 (글꼴과 화면 읽기) */
  en: boolean
}

/** 목록 한 줄의 글. 단어 회차는 제목 대신 단어를, 접사 회차는 뜻을 앞세운다 (접사는 왼쪽 칸에 크게) */
export function rowText(e: Episode): RowText {
  const t = listTitle(e)
  if (e.category === 'words' && e.words.length > 3) {
    // 제목에 단어가 있으면 그 단어를 먼저 (홈, 알림, 플레이어에 보이는 제목과 같은 말로 시작하게)
    const named = t.head !== e.title ? t.head.split(/, */).filter((w) => e.words.includes(w)) : []
    const ws = [...named, ...e.words.filter((w) => !named.includes(w))]
    return { main: ws.slice(0, 3).join(', '), sub: ws.slice(3).join(', '), en: true }
  }
  if (e.category === 'affix' && affixMarks(e).length) {
    const split = t.head !== e.title
    return { main: split ? t.sub : t.head.replace(/^접[두미]사 /, ''), sub: e.words.length ? e.words.join(', ') : e.summary, en: false }
  }
  return { main: t.head, sub: t.sub, en: /^[\x20-\x7e]+$/.test(t.head) }
}

/** 왼쪽 칸(번호, 접사 글자)이 없는 자리에 쓸 한 줄 제목: 막대와 다음 회차. 「re- 다시, 뒤로」, 「swear, wealth, wise」 */
export function shortTitle(e: Episode): { mark: string; text: string; en: boolean } {
  const t = rowText(e)
  return { mark: e.category === 'affix' ? (affixMarks(e)[0] ?? '') : '', text: t.main, en: t.en }
}

export interface ShelfGroup {
  key: string
  label: string
  eps: Episode[]
}

/** 단어 회차를 이만큼씩 묶는다 (1~10회, 11~20회 …) */
const CHUNK = 10

const PRON_VOWEL = /모음/
const PRON_FLOW = /연음|이어|리듬|강세|강약|억양|약화|청크|박자|숫자/

/** 시험 유형은 id 로 안다 (사진 묘사가 쓰기에도 말하기에도 있어 제목만으로는 못 가른다). 모르는 것은 제목으로 */
const TEST_SKILL: Record<string, string> = {
  't-fib': 'read', 't-rac': 'read', 't-rs': 'read', 't-ir': 'read',
  't-lt': 'hear', 't-il': 'hear',
  't-iw': 'write', 't-wap': 'write',
  't-is': 'speak', 't-rts': 'speak', 't-sap': 'speak', 't-samp': 'speak',
}
const testSkill = (e: Episode): string => TEST_SKILL[e.id] ?? (/듣기|받아쓰기/.test(e.title) ? 'hear' : /말하기|스피킹/.test(e.title) ? 'speak' : /쓰기|영작|라이팅/.test(e.title) ? 'write' : 'read')

/** 회차가 들어갈 묶음 (order: 묶음 차례) */
function groupOf(e: Episode): { key: string; label: string; order: number } {
  // 영어 진행은 카테고리 안에서 맨 아래 따로 (68편 가운데 한 편이라 고르기 줄을 두지 않는다)
  if (e.lang === 'en') return { key: 'en', label: '영어로 진행, 어려움', order: 900 }
  if (e.category === 'words') {
    const level = /\b(A1|A2|B1|B2|C1|C2)\b/.exec(e.title)?.[1]
    const no = episodeNo(e)
    if (no == null) return { key: `level-${level ?? ''}`, label: level ? `${level} 단어` : '그 밖의 단어', order: 500 }
    const n = Math.floor((no - 1) / CHUNK)
    return { key: `no-${n}`, label: `${n * CHUNK + 1}~${(n + 1) * CHUNK}회`, order: n }
  }
  if (e.category === 'affix') {
    const m = affixMarks(e)[0]
    if (!m) return { key: 'etc', label: '그 밖의 접사', order: 800 }
    return m.startsWith('-') ? { key: 'suffix', label: '뒤에 붙는 말, 접미사', order: 1 } : { key: 'prefix', label: '앞에 붙는 말, 접두사', order: 0 }
  }
  if (e.category === 'pron') {
    if (PRON_VOWEL.test(e.title)) return { key: 'vowel', label: '모음 소리', order: 1 }
    if (PRON_FLOW.test(e.title)) return { key: 'flow', label: '이어 말하기와 리듬', order: 2 }
    return { key: 'cons', label: '자음 소리', order: 0 }
  }
  if (e.category === 'test') {
    const k = testSkill(e)
    const at = ['read', 'hear', 'speak', 'write'].indexOf(k)
    return { key: k, label: ['읽기', '듣기', '말하기', '쓰기'][at], order: at }
  }
  if (e.category === 'speak') return e.id.startsWith('wr-') ? { key: 'write', label: '쓰기', order: 1 } : { key: 'speak', label: '말하기', order: 0 }
  return { key: 'all', label: '', order: 0 }
}

/** 한 카테고리의 묶음들. 단어는 번호 차례, 접사는 abc 차례(찾기 쉽게), 나머지는 편성 차례 */
export function shelfGroups(eps: Episode[]): ShelfGroup[] {
  const by = new Map<string, ShelfGroup & { order: number }>()
  for (const e of sortEpisodes(eps)) {
    const g = groupOf(e)
    const at = by.get(g.key)
    if (at) at.eps.push(e)
    else by.set(g.key, { ...g, eps: [e] })
  }
  const out = [...by.values()].sort((a, b) => a.order - b.order)
  for (const g of out) {
    if (g.key.startsWith('no-')) g.eps.sort((a, b) => episodeNo(a)! - episodeNo(b)!)
    if (g.key === 'prefix' || g.key === 'suffix') g.eps.sort((a, b) => affixMarks(a)[0].replace('-', '').localeCompare(affixMarks(b)[0].replace('-', ''), 'en'))
  }
  return out.map(({ key, label, eps: xs }) => ({ key, label, eps: xs }))
}

export const isHeard = (pos: RadioPosMap, e: Episode): boolean => heardRatio(pos[e.id], e.durationSec) >= 1

/** 아직 다 안 들은 회차를 편성 차례로 (「다음 차례」). 어려운 영어 진행은 맨 뒤로 */
export const upNext = (eps: Episode[], pos: RadioPosMap): Episode[] =>
  sortEpisodes(eps)
    .filter((e) => !isHeard(pos, e))
    .sort((a, b) => Number(a.lang === 'en') - Number(b.lang === 'en'))

/**
 * 이 회차가 끝나면 이어서 틀 차례 (12/25): 같은 카테고리에서 서가에 보이는 차례로 다음 것(끝까지 가면 앞에 남은 것),
 * 그다음 다른 카테고리의 「다음 차례」. 다 들은 회차는 빼고, 어려운 영어 진행은 맨 뒤.
 * 단어 12회를 들으면 13회가 나온다. 전에 위젯 ⏭ 는 중요도 차례였는데, 이 차례를 서비스에도 넘겨서 앱과 같게 맞춘다
 */
export function queueAfter(eps: Episode[], pos: RadioPosMap, id: string): Episode[] {
  const rest = upNext(eps, pos).filter((e) => e.id !== id)
  const cur = eps.find((e) => e.id === id)
  if (!cur) return rest
  const shelf = shelfGroups(eps.filter((e) => e.category === cur.category)).flatMap((g) => g.eps)
  const at = shelf.indexOf(cur)
  const same = [...shelf.slice(at + 1), ...shelf.slice(0, at)].filter((e) => e.lang !== 'en' && !isHeard(pos, e))
  return [...same, ...rest.filter((e) => !same.includes(e))]
}

const DAY = 86_400_000
/** 「새로 들어온 회차」로 칠 날 수 (앱에는 일주일에 한 번 모아 들어온다) */
export const FRESH_DAYS = 7

/** 앱에 들어온 지 이레가 안 됐고 아직 안 튼 회차, 새것부터. seen: 회차를 처음 본 때 (radioStore.noteEpisodes) */
export function freshEpisodes(eps: Episode[], pos: RadioPosMap, seen: Record<string, number>, now = Date.now()): Episode[] {
  const from = now - FRESH_DAYS * DAY
  return sortEpisodes(eps)
    .filter((e) => !pos[e.id] && (seen[e.id] ?? 0) >= from)
    .sort((a, b) => seen[b.id] - seen[a.id])
}
