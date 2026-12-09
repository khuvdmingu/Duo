import { getKV, setKV } from '@/db/db'

/*
 * 헷갈린 뜻 (12/10 사용자 요청): 뜻을 고르는 곳에서 다른 단어 뜻을 고른 기록. 오답노트 뜻 칸에 「○○를 △△로 헷갈림」으로 보인다.
 * - 4지선다 뜻 확인 (MeaningCheck: 어휘량 재기 · 거르기 · 고른 단어 확인): 고른 틀린 보기
 * - 「비슷한 뜻」 연습 (ConfuseScreen meaning, 채점 없음): 문장에 넣으려고 고른 다른 단어
 * 채점 · 복습 날짜와는 상관없이 오답노트에만 쓴다 (kv 「meaningMix」, 최근 300개). 판 올리기 없이 kv 한 칸만 쓴다
 */
export interface MeaningMix {
  wordId: string
  /** 고른 다른 뜻 (한국어) */
  ko: string
  /** 그 뜻의 단어 (알면) */
  lemma?: string
  at: number
  src: 'check' | 'similar'
}

const KEY = 'meaningMix'
const MAX = 300

export async function recordMeaningMix(m: MeaningMix): Promise<void> {
  const all = await getKV<MeaningMix[]>(KEY, [])
  await setKV(KEY, [...all, m].slice(-MAX))
}

export async function meaningMixSince(since: number): Promise<MeaningMix[]> {
  return (await getKV<MeaningMix[]>(KEY, [])).filter((m) => m.at >= since)
}
