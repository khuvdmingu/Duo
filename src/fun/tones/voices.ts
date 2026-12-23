import type { Pools, TonePack, Voice } from './types'

export const POOL_NAMES = [
  'correct', 'fast', 'hard', 'high', 'combo', 'betWin', 'betLose', 'comeback', 'known', 'learn', 'reveal',
  'tease', 'defend', 'wrong', 'support', 'gold', 'shine', 'done', 'donate', 'donateWrong',
] as const satisfies readonly (keyof Pools)[]

/**
 * 말하는 사람이 정해진 대사를 한 벌로 합친다 (12/22): 캐스터는 중계만, 관중은 함성만, INFP 는 INFP 말만.
 * 대사 고르기(hype.ts)는 그대로 한 묶음에서 뽑고, 뽑힌 줄의 주인을 speaker 로 찾아 닉네임과 딱지를 붙인다.
 */
export function withVoices(base: Omit<TonePack, keyof Pools> & Partial<Pools>, voices: readonly Voice[]): TonePack {
  const owner = new Map<string, Voice>()
  const main: Voice = { nicks: base.nicks, lines: {} }
  const pools = {} as Record<keyof Pools, string[]>
  for (const name of POOL_NAMES) {
    pools[name] = [...(base[name] ?? [])]
    for (const v of voices)
      for (const line of v.lines[name] ?? []) {
        pools[name].push(line)
        owner.set(line, v)
      }
  }
  for (const v of voices) for (const line of v.extra ?? []) owner.set(line, v)
  return {
    ...base,
    ...pools,
    nicks: [...new Set([...base.nicks, ...voices.flatMap((v) => v.nicks)])],
    speaker: (line) => owner.get(line) ?? main,
  }
}
