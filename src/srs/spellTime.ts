/*
 * 빈칸 쓰기 시간 (12/19 접근성 T2). DET 「Fill in the Blanks」처럼 기본 20초.
 * 손이 느리거나 천천히 하고 싶으면 설정에서 40초로 늘리거나 끈다. getSettings 가 지금 값을 담는다.
 */
export type SpellTime = 'normal' | 'long' | 'off'
export const SPELL_LIMIT = 20_000
let limit = SPELL_LIMIT

export function setSpellTime(m?: SpellTime) {
  limit = m === 'off' ? 0 : m === 'long' ? SPELL_LIMIT * 2 : SPELL_LIMIT
}

/** 0 이면 시간 제한 없음 */
export function spellLimit() {
  return limit
}
