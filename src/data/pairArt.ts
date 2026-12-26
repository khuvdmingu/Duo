/**
 * 헷갈리는 짝 그림 (12/26): 유명한 혼동 짝(scripts/build-words.mjs 의 CLASSIC_CONF)을 한 줄에 나란히 그린 그림.
 * - 파일: public/img/pairs/<앞>-<뒤>-a.webp (앞 단어), <앞>-<뒤>-b.webp (뒤 단어). 600×450, 단어 그림과 같은 그림체이고 글자는 없다
 * - 쓰는 곳: 「헷갈리는 철자」에서 답을 고른 뒤 (ConfuseScreen). 그림이 있는 짝은 한 판에 하나(짝이 열을 넘으면 둘)를 꼭 낸다:
 *   내 단어(배우는 중이거나 아는 단어)가 먼저이고, 내 단어에 없으면 아직 안 배운 단어에서 고른다
 * - 짝을 더하려면: 그림 두 장을 넣고 아래 목록에 한 줄 (pairArt.test.ts 가 빠진 그림과 남는 그림을 잡는다).
 *   두 단어가 모두 단어장에 있고 CLASSIC_CONF 에 있는 짝만 (그래야 보기에 짝이 같이 나온다)
 * - 원본과 지시문: work/duo-assets/codex-2026-12-26/pairs (스무 짝: 낮에 넷, 한도가 풀린 뒤 열여섯)
 */
export type Pair = readonly [string, string]

export const PAIR_ART: readonly Pair[] = [
  ['affect', 'effect'],
  ['accept', 'except'],
  ['adapt', 'adopt'],
  ['principal', 'principle'],
  ['lose', 'loose'],
  ['desert', 'dessert'],
  ['weather', 'whether'],
  ['personal', 'personnel'],
  ['conscious', 'conscience'],
  ['sensible', 'sensitive'],
  ['imply', 'infer'],
  ['raise', 'rise'],
  ['access', 'excess'],
  ['addition', 'edition'],
  ['device', 'devise'],
  ['precede', 'proceed'],
  ['wander', 'wonder'],
  ['assure', 'ensure'],
  ['breath', 'breathe'],
  ['thorough', 'through'],
]

/** 한 판(10문제)에 꼭 넣는 그림 있는 짝의 수: 짝이 적을 때는 같은 짝이 판마다 나오지 않게 하나만 */
export const PAIR_ART_PER_ROUND = PAIR_ART.length >= 10 ? 2 : 1

const BY = new Map<string, Pair[]>()
for (const p of PAIR_ART) for (const l of p) BY.set(l, [...(BY.get(l) ?? []), p])

/** 이 단어가 그림 있는 짝에 드는가 */
export const hasPairArt = (lemma: string) => BY.has(lemma)

/** word 와 others 가운데 하나가 그림 있는 짝이면 그 짝 (그림 순서 그대로: 앞 단어가 왼쪽) */
export function pairArtFor(word: string, others: readonly string[]): Pair | null {
  return BY.get(word)?.find((p) => others.includes(p[0] === word ? p[1] : p[0])) ?? null
}

/** 짝 그림 주소. side 0 = 앞 단어(왼쪽), 1 = 뒤 단어(오른쪽) */
export const pairArtUrl = (pair: Pair, side: 0 | 1) => `${import.meta.env.BASE_URL}img/pairs/${pair[0]}-${pair[1]}-${side ? 'b' : 'a'}.webp`

/**
 * 그림 있는 짝의 단어를 max 개까지 앞으로 당긴다 (한 짝에서는 하나만). 나머지 순서는 그대로.
 * 유명한 혼동 짝은 그림으로 나란히 보여 줄 수 있어서, 섞인 수백 개 가운데 묻히지 않게 한다.
 * ok 를 주면 그 조건에 맞는 단어만 당긴다 (문제로 만들 수 없는 단어를 당기면 그 판에 그림이 안 나온다). 안 맞는 단어는 제자리에 둔다
 */
export function pairArtFirst<T extends { lemma: string }>(words: readonly T[], max = PAIR_ART_PER_ROUND, ok: (w: T) => boolean = () => true): T[] {
  const front: T[] = []
  const rest: T[] = []
  const used = new Set<Pair>()
  for (const w of words) {
    const p = front.length < max ? BY.get(w.lemma)?.find((x) => !used.has(x)) : undefined
    if (p && ok(w)) {
      used.add(p)
      front.push(w)
    } else rest.push(w)
  }
  return [...front, ...rest]
}
