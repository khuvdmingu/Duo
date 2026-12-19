/*
 * 앱 글자 크기 (12/19 접근성). 글자 크기를 모두 rem 단계(index.css --text-*)로 바꿔 두었으니,
 * html 글자 크기만 바꾸면 앱 전체 글이 같이 커진다(여백·단추도 rem 이라 같이 커짐).
 * 폰 설정의 글자 크기와는 따로다: 폰은 그대로 두고 이 앱만 크게 볼 때.
 */
/** 12/20: 「작게」(90%) 더함 — 사용자 「글자가 작은 옵션도 넣자」. 가장 작은 글(0.75rem)이 약 11px 가 된다 */
export const TEXT_SCALES = [90, 100, 115, 130, 150] as const
export type TextScale = (typeof TEXT_SCALES)[number]

export function applyTextScale(v?: number) {
  if (typeof document === 'undefined') return
  document.documentElement.style.fontSize = v && v !== 100 ? `${v}%` : ''
}
