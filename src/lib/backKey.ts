import { useEffect, useRef } from 'react'

/*
 * 휴대폰 뒤로 키 (12/14 U1). 화면의 「뒤로」와 같은 일을 하게 한 곳에서 받는다.
 *
 * 예전: 화면마다 history 에 한 칸씩 쌓고 popstate 를 따로 들었다. 지킴이가 없는 화면(설정 · 단어장 · 통계 · 지문 · 도감 …)에서는
 * 뒤로 키가 아무 일도 안 하거나 앱이 내려갔고, 쌓인 칸은 빠지지 않아 홈에서 뒤로 키가 여러 번 헛돌았다.
 *
 * 지금: history 에는 표식 한 칸만 둔다. 뒤로 키(popstate)가 오면 맨 위에 등록된 화면의 「뒤로」를 부르고 표식을 다시 건다.
 * 등록된 화면이 없으면(홈) 그대로 둔다 → 한 번 더 누르면 앱이 닫힌다.
 * 윗줄(TopBar)이 onBack 을 저절로 등록하므로, 윗줄이 있는 화면은 따로 부르지 않아도 된다.
 * 나갈지 묻는 화면은 useBackGuard(leave) 를 직접 부른다 — 화면의 effect 가 윗줄보다 나중에 돌아 맨 위에 올라간다.
 */
const stack: { current: () => void }[] = []
let armed = false

function arm() {
  if (armed || typeof window === 'undefined') return
  window.history.pushState({ duoBack: true }, '')
  armed = true
}

// 스크롤 자리는 앱이 다룬다 (scrollMemory.ts, 설정 메뉴). 그냥 두면 뒤로 키 뒤에 브라우저가 옛 자리(대개 맨 위)로 다시 옮긴다 (12/23)
if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) window.history.scrollRestoration = 'manual'

if (typeof window !== 'undefined')
  window.addEventListener('popstate', () => {
    armed = false
    const top = stack.at(-1)
    if (!top) return
    arm()
    top.current()
  })

/** 이 화면이 떠 있는 동안 휴대폰 뒤로 키를 onBack 으로 받는다. onBack 이 없으면 아무것도 안 한다 */
export function useBackGuard(onBack?: () => void) {
  const ref = useRef(onBack)
  ref.current = onBack
  const has = !!onBack
  useEffect(() => {
    if (!has) return
    const h = { current: () => ref.current?.() }
    stack.push(h)
    arm()
    return () => {
      const i = stack.indexOf(h)
      if (i >= 0) stack.splice(i, 1)
    }
  }, [has])
}
