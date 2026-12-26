import type { Word } from './types'
import { koParts } from './senses'

/**
 * 뜻 고르기(4지선다)에서 서로의 틀린 보기로 쓰면 안 되는 짝 (12/27).
 * 유의어 칸(syn)에 없고 뜻 토막도 글자가 다르지만, 뜻을 아는 사람이 골라도 틀렸다고 하기 어려운 것들이다
 * (equal 의 보기로 「똑같은, 동일한」이 나오면 정답이 둘이다).
 *
 * 고른 방법: 가까운 단어(nn) 짝 가운데 유의어를 같이 가졌거나 영영 풀이에 서로가 나오는 638짝과,
 * 보기를 단어마다 네 번씩 뽑아 정답과 앞 두 글자가 같게 나온 379짝을 모두 읽고 골랐다.
 * 반대말(agree 와 disagree)과 헷갈려야 배우는 짝(remind 와 recall, actor 와 acting)은 일부러 넣지 않았다.
 * 한 줄 = 단어 둘. 품사는 같은 것끼리만 보기로 나오니 적지 않는다.
 */
const PAIRS = `
base basis|battle warfare|profit proceeds|relation relevance|therapy remedy|choice option|option selection|fund funding|finance fund
rent rental|plan planning|scheme planning|initiative planning|cinema film|cinema movie|college university|quota allocation|residence housing
hub core|horror panic|approach means|conflict confrontation|making manufacturing|equity equality|workforce personnel|consciousness realization
sympathy mercy|master specialist|master professional|wage earnings|zone territory|fraction proportion|interval divide|divide inequality|count sum
duty accountability|high summit|disruption interference|administrator supervisor|adolescent youngster|attorney solicitor|merchant vendor|outlook prediction
produce yield|examination screening
nothing none|but besides|whereas whilst
giant vast|massive vast|glad thrilled|overall entire|actual authentic|sincere authentic|apparent visible|stark apparent|equal identical
determined decisive|plain straightforward|powerful intense|principal prominent|central primary|central chief|senior upper|superior upper|marginal minimal
outstanding super|super exceptional|superb terrific|fabulous superb|glorious terrific|extraordinary astonishing|stunning astonishing|spectacular stunning
dynamic vibrant|miserable tragic|adverse damaging|acute grave|brutal severe|forthcoming imminent|imminent upcoming|marine offshore|continuous persistent
notable prominent|prominent renowned|prestigious renowned|prestigious prominent|legendary prominent|pronounced striking|ambitious enthusiastic|unnecessary useless
highly terribly|deeply terribly|incredibly terribly|simply solely|merely purely|specifically notably|accordingly consequently|closely thoroughly
quit cease|terminate cease|acknowledge confess|concede confess|alter amend|shift alter|transform alter|transform modify|amount total|capture grab|explode pop
grant permit|grant authorize|grant license|entitle authorize|manifest exhibit|manifest demonstrate|manifest illustrate|indicate illustrate|disclose announce
expose disclose|investigate inspect|launch embark|undertake commence|mitigate lower|roll rotate|elect select|opt elect|assist back|suspect speculate
estimate speculate|reckon speculate|figure reckon|convey transmit|cope handle|crack smash|delete eliminate|abolish eliminate|fulfil accomplish|trigger induce
administer oversee|assemble compile|enhance strengthen|heighten boost|inhibit suppress|recount detail|set position|interpret grasp
`

const key = (a: string, b: string) => (a < b ? `${a} ${b}` : `${b} ${a}`)
export const SAME_MEANING: ReadonlySet<string> = new Set(
  PAIRS.split(/[|\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => key(...(s.split(' ') as [string, string]))),
)

const NEGATIVE = /않|없|못/
const bare = (k: string) => k.replace(/[~\s]/g, '')

/** 두 뜻 토막이 같은 말의 활용일까: 「관련된」과 「관련 있는」, 「정확하게」와 「정확히」. 「동의하다」와 「동의하지 않다」처럼 한쪽만 부정이면 아니다 */
function sameStem(a: string, b: string): boolean {
  const [x, y] = [bare(a), bare(b)]
  if (!x || !y) return false
  // 한쪽이 다른 쪽의 앞부분 그대로: 「아무도」와 「아무도 ~않다」 (nobody 와 anyone)
  if (x.startsWith(y) || y.startsWith(x)) return true
  return x.slice(0, 2) === y.slice(0, 2) && NEGATIVE.test(x) === NEGATIVE.test(y)
}

/**
 * 뜻이 사실상 같아서 틀린 보기로 쓰면 안 되는 짝인가.
 * 명사는 목록만 본다: 「요리」와 「요리사」, 「범죄」와 「범죄자」처럼 앞 글자가 같아도 다른 뜻이 많고 좋은 보기가 된다.
 */
export function sameMeaning(w: Pick<Word, 'lemma' | 'pos' | 'ko'>, p: Pick<Word, 'lemma' | 'pos' | 'ko'>): boolean {
  if (SAME_MEANING.has(key(w.lemma, p.lemma))) return true
  if (w.pos !== p.pos || w.pos === 'n' || w.pos === 'num') return false
  const mine = koParts(w.ko)
  return koParts(p.ko).some((k) => mine.some((m) => sameStem(k, m)))
}
