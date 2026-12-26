import { shownWords, sortEpisodes, type Episode, type IndexEntry } from './episodes'
import { affixMarks } from './shelf'

/*
 * 라디오 회차 찾기 (12/25): 단어, 한글 뜻, 접사, 주제(제목과 요약)로 찾는다.
 * 단어와 접사는 그 말을 다루는 회차가 위로, 제목과 요약에만 있는 회차는 아래로 온다.
 * 뜻은 회차 자료에 없어서 단어 DB 에서 받아 넘긴다 (ko). 연음 회차는 단어 대신 구절(pick it up)이 스크립트 인덱스에만 있어 phrases 로 받는다
 */
export interface Hit {
  ep: Episode
  /** 찾은 말 (많아도 세 개). 제목이나 요약으로만 걸렸으면 빈 배열 */
  terms: { term: string; ko?: string }[]
}

const MAX_TERMS = 3

/** 이 말이 찾는 말과 얼마나 가까운가 (작을수록 가깝다, null = 아님) */
function near(term: string, ko: string | undefined, q: string): number | null {
  const t = term.toLowerCase()
  if (t === q) return 0
  if (ko?.split(/[,;/]\s*/).some((x) => x.trim() === q)) return 1
  if (t.startsWith(q)) return 2
  // wealthy 를 넣어도 wealth 회차가 나오게 (짧은 꼬리만)
  if (t.length >= 4 && q.startsWith(t) && q.length - t.length <= 3) return 2
  if (ko?.includes(q)) return 3
  // 구절의 둘째 말부터 (check it out 을 out 으로)
  if (t.split(' ').includes(q)) return 3
  return null
}

export function searchEpisodes(eps: Episode[], query: string, ko: Record<string, string> = {}, phrases: Record<string, IndexEntry[]> = {}): Hit[] {
  const q = query.trim().toLowerCase().replace(/\s+/g, ' ')
  const bare = q.replace(/^-+|-+$/g, '')
  const affixOnly = bare !== q
  // 영어 한 글자는 거의 모두 걸려서 두 글자부터. 줄표를 붙인 접사(e-)는 그 접사 회차만 찾으므로 한 글자도 받는다 (12/26 코덱스 검토)
  if (!bare || (!affixOnly && /^[a-z]$/.test(bare))) return []
  const out: (Hit & { rank: number })[] = []
  for (const ep of sortEpisodes(eps)) {
    const mark = affixMarks(ep).find((m) => (affixOnly ? m === q : m.replace(/-/g, '') === bare))
    if (ep.category === 'affix' && mark) {
      out.push({ ep, terms: [], rank: 0 })
      continue
    }
    if (affixOnly) continue
    const found: { term: string; ko?: string; rank: number }[] = []
    const all = [...shownWords(ep).map((w) => ({ term: w, ko: ko[w.toLowerCase()] })), ...(phrases[ep.id] ?? []).map((x) => ({ term: x.term, ko: x.ko }))]
    for (const x of all) {
      const rank = near(x.term, x.ko, q)
      if (rank != null) found.push({ ...x, rank })
    }
    if (found.length) {
      found.sort((a, b) => a.rank - b.rank)
      // 똑같은 단어가 있으면 비슷한 단어는 덧붙이지 않는다
      const best = found[0].rank === 0 ? found.slice(0, 1) : found.slice(0, MAX_TERMS)
      out.push({ ep, terms: best.map(({ term, ko: k }) => (k ? { term, ko: k } : { term })), rank: found[0].rank })
    } else if (`${ep.title} ${ep.summary}`.toLowerCase().includes(q)) out.push({ ep, terms: [], rank: 4 })
  }
  // 같은 가까움이면 한국어 진행 먼저, 그다음은 편성 차례 그대로 (sort 는 차례를 지킨다)
  return out.sort((a, b) => a.rank - b.rank || Number(a.ep.lang === 'en') - Number(b.ep.lang === 'en')).map(({ ep, terms }) => ({ ep, terms }))
}
