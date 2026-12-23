import { useEffect } from 'react'

/*
 * 하던 연습 지키기 (12/24): 답을 화면에만 들고 있는 연습은 앱이 다시 켜지면 통째로 사라졌다.
 * 접을 때 화면이 꺼진 사이 폰이 앱을 정리하는 일이 있어서, 답할 때마다 여기에 적어 두고 다시 켜졌을 때 이어서 한다.
 * - 화면을 제대로 나가면 지운다. 남아 있다는 것은 앱이 도중에 꺼졌다는 뜻이다.
 * - KV(IndexedDB)가 아니라 localStorage: 백업 파일에 들어가지 않고, 화면이 꺼지는 순간에도 바로 적힌다.
 */
export type DraftScreen = 'placement' | 'compose' | 'translate'
interface Stored {
  v: 1
  at: number
  screen: DraftScreen
  data: unknown
}

const KEY = 'duo-draft'
/** 방금 꺼진 것이면 묻지 않고 그 자리로 (접었다 편 것과 같다) */
export const RESUME_NOW_MS = 2 * 60_000
/** 이보다 오래된 것은 버린다: 한참 지난 어휘량 재기를 이어 하면 결과가 흔들린다 */
export const DRAFT_MAX_MS = 60 * 60_000

export function draftState(at: number, now: number): 'now' | 'ask' | 'old' {
  const age = now - at
  if (age < 0 || age > DRAFT_MAX_MS) return 'old'
  return age <= RESUME_NOW_MS ? 'now' : 'ask'
}

function read(): Stored | null {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Stored | null
    return d?.v === 1 && d.data ? d : null
  } catch {
    return null
  }
}
function write(d: Stored) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d))
  } catch {
    // 저장 공간이 없으면 이어 하기만 안 될 뿐 연습은 그대로 된다
  }
}
export function clearDraft() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // 위와 같다
  }
}

/** 앱을 켤 때: 이어 할 것이 있나. 오래된 것은 지운다 */
export function findDraft(now = Date.now()): { screen: DraftScreen; how: 'now' | 'ask' } | null {
  const d = read()
  if (!d) return null
  const how = draftState(d.at, now)
  if (how !== 'old') return { screen: d.screen, how }
  clearDraft()
  return null
}

// 이어 하기로 연 화면만 적어 둔 것을 꺼내 쓴다. 메뉴로 들어가면 늘 새 판이다
let wanted: { screen: DraftScreen; data: unknown } | null = null
export function resumeDraft(screen: DraftScreen) {
  const d = read()
  wanted = d?.screen === screen ? { screen, data: d.data } : null
}
export const stopResume = () => {
  wanted = null
}
export const resumed = <T,>(screen: DraftScreen): T | null => (wanted?.screen === screen ? (wanted.data as T) : null)

/** 연습 화면에서: data 가 있으면 적어 두고, 없거나(끝남) 화면을 나가면 지운다 */
export function useDraft(screen: DraftScreen, data: unknown, on = true) {
  const json = on && data ? JSON.stringify(data) : ''
  useEffect(() => {
    if (!on) return
    if (!json) return clearDraft()
    write({ v: 1, at: Date.now(), screen, data: JSON.parse(json) })
    // 떠난 때를 기준으로 「방금」을 세게, 앱이 가려질 때 시각을 새로 적는다
    const onHide = () => {
      const d = document.hidden ? read() : null
      if (d) write({ ...d, at: Date.now() })
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [screen, json, on])
  useEffect(
    () => () => {
      stopResume()
      if (on) clearDraft()
    },
    [on],
  )
}
