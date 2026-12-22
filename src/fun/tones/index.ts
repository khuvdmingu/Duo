import { COURT } from './court'
import { FAN } from './fan'
import { LIVE } from './live'
import { MBTI } from './mbti'
import { SHOPPING } from './shopping'
import { SOCCER } from './soccer'
import type { ToneKey, TonePack } from './types'

export type { Tag, ToneKey, TonePack } from './types'

/** 설정에 나오는 순서 */
export const TONES: readonly TonePack[] = [LIVE, MBTI, FAN, SOCCER, COURT, SHOPPING]

/** 고른 말투들. 저장된 값이 없거나 모르는 값뿐이면 인방 */
export function tonesOf(keys?: readonly ToneKey[]): readonly TonePack[] {
  const on = TONES.filter((t) => keys?.includes(t.key))
  return on.length ? on : [LIVE]
}

/** 칩을 눌렀을 때 새 목록. 마지막 하나는 끌 수 없다 */
export function toggleTone(keys: readonly ToneKey[] | undefined, key: ToneKey): ToneKey[] {
  const now = tonesOf(keys).map((t) => t.key)
  if (!now.includes(key)) return [...now, key]
  return now.length > 1 ? now.filter((k) => k !== key) : now
}
