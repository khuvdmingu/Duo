import type { Pair } from './pairArt'
import type { Word } from './types'

/**
 * 뜻이 가까운 짝 그림 (12/27): 「비슷한 뜻」에서 답을 고른 뒤 두 단어의 장면을 나란히 보여 준다 (ConfuseScreen).
 * glance 와 stare, leak 과 spill 처럼 뜻풀이만 읽어서는 덜 갈리는 짝을, 되도록 같은 사람과 같은 자리에서 뜻만 다르게 그렸다.
 * - 파일: public/img/near/<앞>-<뒤>-a.webp (앞 단어), <앞>-<뒤>-b.webp (뒤 단어). 600×450, 단어 그림과 같은 그림체이고 글자는 없다
 * - 그림은 대표 뜻을 그린다 (그림 아래에 대표 뜻이 적힌다)
 * - 짝을 더하려면: 그림 두 장을 넣고 아래 목록에 한 줄. 같은 품사이고 보기로 같이 나올 수 있는 짝만
 *   (유의어나 「둘 다 맞는 짝」이 아니고 뜻 토막이 안 겹친다). 자료의 가까운 단어(nn)에 없어도 된다: 화면이 짝을 바로 보기에 넣는다. 한 단어는 품사마다 한 짝에만. nearArt.test.ts 가 지킨다
 * - 원본과 지시문: work/duo-assets/near-2026-12-27 (near.tsv, 검사는 tools/check.mjs)
 * 철자가 헷갈리는 짝의 그림은 따로 있다 (pairArt.ts).
 */
export type NearPair = readonly [pos: string, a: string, b: string]

export const NEAR_ART: readonly NearPair[] = [
  ['v', 'glance', 'stare'],
  ['v', 'leak', 'spill'],
  ['v', 'spin', 'twist'],
  ['v', 'kidnap', 'rob'],
  ['v', 'bounce', 'swing'],
  ['v', 'rub', 'scratch'],
  ['v', 'sweep', 'wipe'],
  ['v', 'punch', 'slap'],
  ['v', 'drown', 'sink'],
  ['v', 'bake', 'fry'],
  ['v', 'recall', 'remind'],
  ['v', 'evacuate', 'rescue'],
  ['v', 'shatter', 'snap'],
  ['v', 'elect', 'nominate'],
  ['v', 'crawl', 'slip'],
  ['v', 'stumble', 'wander'],
  ['v', 'apologize', 'forgive'],
  ['v', 'fire', 'resign'],
  ['v', 'inject', 'insert'],
  ['v', 'observe', 'supervise'],
  ['v', 'collapse', 'plunge'],
  ['v', 'drain', 'pour'],
  ['v', 'inspect', 'investigate'],
  ['v', 'float', 'slide'],
  ['v', 'bend', 'bow'],
  ['v', 'cheer', 'yell'],
  ['v', 'admire', 'impress'],
  ['v', 'narrow', 'shrink'],
  ['v', 'construct', 'manufacture'],
  ['v', 'borrow', 'lend'],
  ['v', 'chop', 'carve'],
  ['v', 'tap', 'toss'],
  ['v', 'arrest', 'prosecute'],
  ['v', 'obey', 'violate'],
  ['v', 'deposit', 'withdraw'],
  ['adj', 'annoyed', 'annoying'],
  ['adj', 'frightened', 'frightening'],
  ['adj', 'disappointed', 'disappointing'],
  ['adj', 'impressed', 'impressive'],
  ['adj', 'convinced', 'convincing'],
  ['adj', 'embarrassed', 'shy'],
  ['adj', 'hollow', 'shallow'],
  ['adj', 'steep', 'vertical'],
  ['adj', 'bent', 'flexible'],
  ['adj', 'loose', 'tight'],
  ['adj', 'coastal', 'offshore'],
  ['adj', 'indoor', 'inner'],
  ['adj', 'outdoor', 'outer'],
  ['adj', 'frequent', 'occasional'],
  ['adj', 'relaxing', 'relieved'],
  ['adj', 'lonely', 'solo'],
  ['adj', 'blind', 'invisible'],
  ['adj', 'rural', 'suburban'],
  ['adj', 'scattered', 'surrounding'],
  ['adj', 'costly', 'valuable'],
  ['n', 'cliff', 'slope'],
  ['n', 'cemetery', 'funeral'],
  ['n', 'gaze', 'glimpse'],
  ['n', 'champion', 'contender'],
  ['n', 'coin', 'currency'],
  ['n', 'clip', 'trailer'],
  ['n', 'donation', 'donor'],
  ['n', 'debt', 'loan'],
  ['n', 'elbow', 'wrist'],
  ['n', 'heel', 'toe'],
  ['n', 'herb', 'weed'],
  ['n', 'hostage', 'prisoner'],
  ['n', 'ancestor', 'predecessor'],
  ['n', 'burn', 'wound'],
  ['n', 'diagnosis', 'symptom'],
  ['n', 'certificate', 'receipt'],
  ['n', 'immunity', 'vaccine'],
  ['n', 'darkness', 'shade'],
  ['n', 'bride', 'spouse'],
  ['n', 'ecosystem', 'habitat'],
  ['n', 'accountant', 'taxpayer'],
  ['n', 'highway', 'lane'],
  ['n', 'flood', 'tide'],
  ['n', 'feather', 'fur'],
  ['adj', 'alcoholic', 'drunk'],
  ['v', 'freeze', 'melt'],
  ['v', 'drag', 'push'],
  ['v', 'bury', 'dig'],
  ['v', 'avoid', 'ignore'],
  ['v', 'aim', 'shoot'],
  ['v', 'attach', 'screw'],
  ['v', 'breathe', 'sigh'],
  ['v', 'chase', 'flee'],
  ['v', 'explore', 'navigate'],
  ['v', 'fasten', 'seal'],
  ['v', 'fear', 'scare'],
  ['v', 'flow', 'pump'],
  ['v', 'pray', 'whisper'],
  ['v', 'climb', 'descend'],
  ['v', 'threaten', 'warn'],
  ['v', 'carry', 'lift'],
  ['v', 'lock', 'shut'],
  ['v', 'pull', 'stretch'],
  ['v', 'roll', 'rotate'],
  ['v', 'bite', 'swallow'],
  ['v', 'merge', 'split'],
  ['v', 'ride', 'steer'],
  ['v', 'tear', 'cut'],
  ['v', 'hide', 'reveal'],
  ['v', 'concentrate', 'distract'],
  ['v', 'deliver', 'transport'],
  ['adj', 'shocked', 'shocking'],
  ['adj', 'depressed', 'depressing'],
  ['adj', 'amazed', 'amazing'],
  ['adj', 'broken', 'fragile'],
  ['adj', 'identical', 'similar'],
  ['adj', 'curious', 'suspicious'],
  ['adj', 'fresh', 'raw'],
  ['n', 'landlord', 'tenant'],
  ['n', 'immigrant', 'refugee'],
  ['n', 'victim', 'witness'],
  ['n', 'reflection', 'shadow'],
  ['n', 'ingredient', 'recipe'],
  ['n', 'landscape', 'portrait'],
  ['n', 'crowd', 'queue'],
  ['n', 'discount', 'refund'],
  ['n', 'factory', 'warehouse'],
  ['n', 'cave', 'tunnel'],
  ['n', 'ankle', 'knee'],
  ['n', 'bone', 'muscle'],
  ['n', 'coach', 'referee'],
  ['n', 'branch', 'root'],
  ['n', 'audience', 'jury'],
  ['n', 'rope', 'string'],
  ['n', 'fence', 'gate'],
  ['n', 'lake', 'pond'],
  ['adj', 'isolated', 'separate'],
]

/** 한 판(10문제)에 넣는 그림 있는 짝의 수. 나머지 문제는 지금처럼 고른다 */
export const NEAR_ART_PER_ROUND = 2

const BY = new Map<string, NearPair>()
for (const p of NEAR_ART) for (const l of [p[1], p[2]]) BY.set(`${l}#${p[0]}`, p)

const pairOf = (p: NearPair): Pair => [p[1], p[2]]

/** 이 단어와 그림으로 짝지은 단어의 철자 (품사는 같다) */
export function nearPartner(w: Pick<Word, 'lemma' | 'pos'>): string | undefined {
  const p = BY.get(`${w.lemma}#${w.pos}`)
  return p && (p[1] === w.lemma ? p[2] : p[1])
}

/** 보기에 짝이 같이 있으면 그 짝 (그림 순서 그대로: 앞 단어가 왼쪽). 보기는 모두 같은 품사다 */
export function nearArtFor(w: Pick<Word, 'lemma' | 'pos'>, others: readonly string[]): Pair | null {
  const mate = nearPartner(w)
  return mate && others.includes(mate) ? pairOf(BY.get(`${w.lemma}#${w.pos}`)!) : null
}

/** 짝 그림 주소. side 0 = 앞 단어(왼쪽), 1 = 뒤 단어(오른쪽) */
export const nearArtUrl = (pair: Pair, side: 0 | 1) => `${import.meta.env.BASE_URL}img/near/${pair[0]}-${pair[1]}-${side ? 'b' : 'a'}.webp`
