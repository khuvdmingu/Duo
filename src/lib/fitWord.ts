import type { CSSProperties } from 'react'

/**
 * 긴 단어(administration 등)가 카드 밖으로 잘리지 않게 글자 수에 맞춰 글자 크기를 줄인다 (12/7).
 * - 짧은 단어는 maxPx 그대로, 긴 단어만 작아진다
 * - pad = 화면 폭에서 빼야 할 좌우 여백 합(px)
 * - 띄어쓰기가 있는 구는 줄이 바뀔 수 있으니 가장 긴 낱말 길이로 잰다
 * - 글자 폭은 Atkinson Hyperlegible 굵은 글씨(조금 넓은 자간 포함) 평균 약 0.51em, m·w 같은 넓은 글자를 생각해 0.56em
 */
// 여백(pad)도 rem: 설정 「글자 크기」로 카드 여백이 같이 커지니, 남는 폭도 그만큼 줄여 잰다 (12/19)
// 폭은 100vw 가 아니라 실제로 쓰는 칸으로 잰다 (12/24 QA): 접은 아이폰 듀오는 카메라 자리(84px)만큼 좁고,
// 펼친 화면은 칸이 600 에서 멈춰서, 100vw 로 재면 긴 단어가 줄지 않고 낱말 가운데에서 끊겼다
export function fitWord(text: string, maxPx: number, pad = 96): CSSProperties {
  const n = Math.max(1, ...text.split(/\s+/).map((t) => t.length))
  // 그래도 넘치면(넓은 글자만 잔뜩) 잘리지 말고 줄을 바꾼다
  return { fontSize: `min(${maxPx / 16}rem, calc((min(var(--free, 100vw), var(--col, 100vw)) - ${pad / 16}rem) / ${(n * 0.56).toFixed(2)}))`, maxWidth: '100%', overflowWrap: 'anywhere' }
}
