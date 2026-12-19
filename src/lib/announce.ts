/*
 * 화면 읽기(TalkBack) 알림 (12/19 접근성 A1).
 * 정답·오답·한 판 끝처럼 소리·진동·반짝임으로만 알리던 것을 화면 읽기에도 읽힌다.
 * 화면엔 안 보이는 알림 칸 하나를 body 에 두고 글을 바꿔 넣는다 (같은 글이 이어져도 다시 읽게 한 번 비운다).
 */
let box: HTMLDivElement | null = null
let t: ReturnType<typeof setTimeout> | undefined

function region(): HTMLDivElement | null {
  if (typeof document === 'undefined') return null
  if (box && document.body.contains(box)) return box
  box = document.createElement('div')
  box.setAttribute('aria-live', 'polite')
  box.setAttribute('aria-atomic', 'true')
  box.className = 'sr-only'
  document.body.appendChild(box)
  return box
}

/** 화면 읽기가 켜져 있으면 읽힌다 (켜져 있지 않으면 아무 일도 없다) */
export function announce(text: string) {
  const el = region()
  if (!el) return
  el.textContent = ''
  clearTimeout(t)
  t = setTimeout(() => {
    el.textContent = text
  }, 60)
}
