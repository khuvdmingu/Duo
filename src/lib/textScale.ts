/*
 * 앱 글자 크기 (12/19 접근성). 글자 크기를 모두 rem 단계(index.css --text-*)로 바꿔 두었으니,
 * html 글자 크기만 바꾸면 앱 전체 글이 같이 커진다(여백·단추도 rem 이라 같이 커짐).
 * 폰 설정의 글자 크기와는 따로다: 폰은 그대로 두고 이 앱만 크게 볼 때.
 *
 * 12/25: 화면 모양(lib/uiLook.ts)이 주는 배율(base)을 곱한다. 기본 모양은 1 이라 예전과 같다.
 * iOS 모양은 본문 17pt 기준(17/16)이고, 아이폰에서는 폰의 글자 크기 설정(Dynamic Type)까지 곱해진다.
 */
/** 12/20: 「작게」(90%) 더함 — 사용자 「글자가 작은 옵션도 넣자」. 가장 작은 글(0.75rem)이 약 11px 가 된다 */
export const TEXT_SCALES = [90, 100, 115, 130, 150] as const
export type TextScale = (typeof TEXT_SCALES)[number]

let scale = 100
let base = 1

/**
 * html 글자 크기(%). 화면을 확인해 둔 범위(85~160%) 안에서만 따라간다:
 * 폰 글자 크기를 가장 크게 하고 앱 글자도 150% 로 하면 곱이 200% 를 넘는데, 그 크기는 아직 화면을 다시 짜지 않았다
 */
export function rootFontPct(scalePct: number, b: number): number {
  return Math.round(Math.min(160, Math.max(85, scalePct * b)) * 100) / 100
}

function paint() {
  if (typeof document === 'undefined') return
  const pct = rootFontPct(scale, base)
  document.documentElement.style.fontSize = pct === 100 ? '' : `${pct}%`
}

export function applyTextScale(v?: number) {
  scale = v ?? 100
  paint()
}

/** 화면 모양이 주는 배율 (lib/uiLook.ts 만 부른다) */
export function setTextBase(b: number) {
  if (b === base) return
  base = b
  paint()
}
