import { useSyncExternalStore } from 'react'
import { setTextBase } from '@/lib/textScale'

/*
 * 화면 모양 (12/25 사용자: 「애플 버전도 생각해서, 설정에서 iOS HIG 를 고르면 GUI 가 바뀌게」).
 *  - 기본(duo): 지금까지의 모양. 아무것도 달라지지 않는다.
 *  - iOS(ios): html 에 data-ui="ios" 가 붙고 src/hig.css 가 색, 글자, 막대, 목록, 스위치, 창을 애플 화면 지침(HIG)에 맞춘다.
 *    누름 효과는 리플 대신 옅어짐(lib/ripple.ts), 글자는 본문 17pt 기준에 폰의 글자 크기 설정을 따른다.
 * 규칙과 점검 목록은 docs/hig.md. 새 화면은 공용 부품(ui/, TopBar, NavBar, Sheet, HubRow)을 쓰면 두 모양이 같이 맞는다.
 *
 * 주소에 ?ui=ios 나 ?ui=duo 를 붙이면 저장한 값과 상관없이 그 모양으로만 본다 (미리보기와 나란히 보기용).
 * 첫 그림이 깜빡이지 않게 기기에도 적어 둔다 (설정은 Dexie 라 읽는 데 한 박자 걸린다).
 */
export type UiLook = 'duo' | 'ios'
const KEY = 'duo-ui'

function forced(): UiLook | null {
  if (typeof location === 'undefined') return null
  const q = new URLSearchParams(location.search).get('ui')
  return q === 'ios' || q === 'duo' ? q : null
}

function stored(): UiLook {
  try {
    return localStorage.getItem(KEY) === 'ios' ? 'ios' : 'duo'
  } catch {
    return 'duo'
  }
}

let look: UiLook = forced() ?? stored()
const subs = new Set<() => void>()

/**
 * iOS 모양의 글자 배율. 아이폰이 알려 주는 본문 크기(기본 17, 폰 설정에 따라 14~23, 더 큰 접근성 크기는 23 으로 본다)를
 * 우리 기준 16 으로 나눈다. 값을 못 얻는 곳(안드로이드, PC)은 아이폰 기본값 17 로 본다
 */
export function iosTextBase(systemBodyPx?: number | null): number {
  const body = systemBodyPx && systemBodyPx > 0 ? systemBodyPx : 17
  return Math.min(23, Math.max(14, body)) / 16
}

/** 아이폰의 본문 글자 크기(px). 사파리와 아이폰 앱 안에서만 값이 나온다 */
function systemBodyPx(): number | null {
  if (typeof document === 'undefined' || !document.body || typeof CSS === 'undefined' || !CSS.supports?.('font', '-apple-system-body')) return null
  const el = document.createElement('span')
  el.style.cssText = 'font:-apple-system-body;position:absolute;visibility:hidden;pointer-events:none'
  document.body.appendChild(el)
  const px = parseFloat(getComputedStyle(el).fontSize)
  el.remove()
  return Number.isFinite(px) ? px : null
}

function paint() {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (look === 'ios') root.dataset.ui = 'ios'
  else delete root.dataset.ui
  setTextBase(look === 'ios' ? iosTextBase(systemBodyPx()) : 1)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', look === 'ios' ? '#000000' : '#0f1115')
}

/** 설정을 읽거나 바꿀 때 (srs/session.ts 의 getSettings, 설정 화면) */
export function setUiLook(v?: UiLook) {
  const next = forced() ?? (v === 'ios' ? 'ios' : 'duo')
  try {
    if (!forced()) localStorage.setItem(KEY, next)
  } catch {
    // 저장 못 해도 이번엔 그대로
  }
  if (next === look) return
  look = next
  paint()
  subs.forEach((f) => f())
}

export const uiLookNow = (): UiLook => look

export function useUiLook(): UiLook {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => look,
  )
}

/** 첫 그림 전에 한 번 (main.tsx). 폰 설정에서 글자 크기를 바꾸고 돌아오면 다시 잰다 */
export function installUiLook() {
  if (typeof document === 'undefined') return
  paint()
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && look === 'ios') paint()
  })
}
