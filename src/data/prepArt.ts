/*
 * 전치사 그림 (12/27): 고양이와 상자로 자리와 움직임을 보여 준다. 한국어 조사 「에, 에서, 로」 하나가 in, on, at, to, into 로 갈라져서
 * 글 설명만으로는 잘 안 남는다. 문장 만들기에서 곳을 말하는 전치사를 바꿔 썼을 때 내가 쓴 것과 정답을 나란히 보여 준다.
 * - 파일: public/img/preps/<전치사>.webp (정사각형 360px, 글자 없음). 원본과 지시문은 duo-assets/codex-2026-12-27/preps
 */
export const PREP_ART: readonly (readonly [prep: string, ko: string])[] = [
  ['in', '안에'],
  ['on', '위에 닿아서'],
  ['at', '한 지점에'],
  ['to', '~까지, ~로'],
  ['from', '~에서 떠나'],
  ['toward', '~ 쪽을 향해'],
  ['into', '안으로'],
  ['onto', '위로 올라가'],
  ['off', '떨어져 나와'],
  ['over', '위로 넘어'],
  ['under', '바로 아래에'],
  ['above', '위쪽에 떨어져'],
  ['below', '아래쪽에 떨어져'],
  ['between', '둘 사이에'],
  ['among', '여럿 사이에'],
  ['through', '속을 지나'],
  ['across', '가로질러'],
  ['along', '~을 따라'],
  ['around', '둘레를 돌아'],
  ['behind', '뒤에'],
  ['near', '가까이에'],
  ['against', '~에 기대어'],
  ['by', '바로 옆에'],
  ['beyond', '~ 너머에'],
  ['with', '함께'],
  ['without', '없이'],
  ['out of', '밖으로'],
]
const SAME: Record<string, string> = { towards: 'toward', upon: 'on', round: 'around' }
const KO = new Map(PREP_ART.map(([p, ko]) => [p, ko]))

/** 그림이 있는 전치사면 그 이름 (towards 는 toward 그림을 쓴다) */
export function prepArtOf(prep: string | undefined): string | null {
  const p = (prep ?? '').toLowerCase()
  const k = SAME[p] ?? p
  return KO.has(k) ? k : null
}
export const prepKo = (p: string) => KO.get(p) ?? ''
export const prepArtUrl = (p: string) => `${import.meta.env.BASE_URL}img/preps/${p.replace(' ', '-')}.webp`
