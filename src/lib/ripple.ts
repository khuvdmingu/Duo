/*
 * 누름 리플 (12/19 사용자: 「iOS HIG 나 Material 가이드대로, 리플 효과 같은 것」).
 * Material 3 상태 층처럼: 누른 자리에서 원이 퍼지고(0.3~0.55초), 손을 떼면 옅어진다. 색은 단추 글자색, 짙기 0.14.
 * 단추마다 고치지 않고 문서에 한 번 건다 (main.tsx 의 installRipple).
 *  - 눌린 단추 안 맨 앞에 잠깐 층(<duo-ripple>)을 넣어 그 안에서만 그린다 (둥근 모서리 그대로 잘림, 눌림 효과도 따라감).
 *    맨 앞에 넣는 까닭: Tailwind 4 의 space-y 가 :not(:last-child) 라 맨 뒤에 넣으면 진짜 마지막 줄이 들썩인다.
 *  - 단추가 position: static 이면 그동안만 relative 로 두었다가 되돌린다.
 *  - 화면 대부분을 덮는 큰 칸, 끈 단추, data-no-ripple 안쪽은 건너뛴다.
 *  - 움직임 줄이기면 퍼지지 않고 옅게 깜빡이기만.
 *
 * iOS 화면 모양(12/25, lib/uiLook.ts)에서는 리플을 그리지 않는다. 애플 화면에는 물결이 없고, 누르는 동안 단추가 옅어졌다가
 * 손을 떼면 돌아온다. 눌린 단추에 data-press 를 달았다 떼고, 모양은 src/hig.css 가 그린다 (목록 줄은 옅어지는 대신 바탕이 밝아진다).
 */
const SEL = 'button, a[href], [role="button"], [role="tab"], [role="switch"], [role="menuitem"], [role="option"]'
const ALPHA = 0.14
let installed = false

export function installRipple() {
  if (installed || typeof document === 'undefined') return
  installed = true
  document.addEventListener('pointerdown', onDown, { capture: true, passive: true })
}

/** 단추마다 몇 번째 누름인지 (빠르게 두 번 누르면 앞 누름의 늦은 타이머가 새 누름을 풀지 않게) */
const pressGen = new WeakMap<HTMLElement, number>()

/** iOS 모양의 누름: 누르는 동안 down, 손을 떼면 up 으로 0.26초 동안 돌아온 뒤 지운다 */
function pressDim(el: HTMLElement) {
  const gen = (pressGen.get(el) ?? 0) + 1
  pressGen.set(el, gen)
  el.dataset.press = 'down'
  let done = false
  const release = () => {
    if (done) return
    done = true
    window.removeEventListener('pointerup', release, true)
    window.removeEventListener('pointercancel', release, true)
    // 짧게 톡 눌러도 눌린 것이 보이게 조금 둔다
    window.setTimeout(() => {
      // 그 사이 다시 눌렀으면 새 누름이 맡는다 (12/26 코덱스 검토: 0.06초 안에 다시 누르면 눌린 모양이 먼저 풀렸다)
      if (pressGen.get(el) !== gen) return
      el.dataset.press = 'up'
      window.setTimeout(() => {
        if (pressGen.get(el) === gen && el.dataset.press === 'up') delete el.dataset.press
      }, 260)
    }, 60)
  }
  window.addEventListener('pointerup', release, true)
  window.addEventListener('pointercancel', release, true)
  window.setTimeout(release, 2500)
}

function onDown(e: PointerEvent) {
  if (e.button !== 0 || !e.isPrimary) return
  const el = (e.target as Element | null)?.closest?.(SEL) as HTMLElement | null
  if (!el || el.closest('[data-no-ripple]')) return
  if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return
  const r = el.getBoundingClientRect()
  if (r.width < 12 || r.height < 12 || r.width * r.height > window.innerWidth * window.innerHeight * 0.6) return
  const cs = getComputedStyle(el)
  if (cs.display === 'contents' || cs.display === 'inline') return
  if (document.documentElement.dataset.ui === 'ios') return pressDim(el)
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  const restorePos = cs.position === 'static' ? el.style.position : null
  if (restorePos !== null) el.style.position = 'relative'

  const host = document.createElement('duo-ripple')
  host.setAttribute('aria-hidden', 'true')
  host.dataset.ripple = ''
  host.style.cssText = `display:block;position:absolute;inset:0;overflow:hidden;pointer-events:none;border-radius:inherit;z-index:0;transition:opacity 240ms linear`
  const x = e.clientX - r.left
  const y = e.clientY - r.top
  // 단추 크기 기준 좌표 (눌림 효과로 작아진 단추도 비율로 맞춤)
  const sx = el.offsetWidth / r.width || 1
  const sy = el.offsetHeight / r.height || 1
  const R = Math.hypot(Math.max(x, r.width - x) * sx, Math.max(y, r.height - y) * sy)
  const dot = document.createElement('span')
  dot.style.cssText = `position:absolute;left:${x * sx - R}px;top:${y * sy - R}px;width:${R * 2}px;height:${R * 2}px;border-radius:50%;background:${cs.color};opacity:${ALPHA};pointer-events:none`
  host.appendChild(dot)
  el.insertBefore(host, el.firstChild)

  const spread = reduce ? 0 : Math.min(550, 300 + R)
  const t0 = performance.now()
  if (!reduce) dot.animate([{ transform: 'scale(0.15)' }, { transform: 'scale(1)' }], { duration: spread, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'forwards' })
  else dot.animate([{ opacity: 0 }, { opacity: ALPHA }], { duration: 90, fill: 'forwards' })

  let done = false
  const release = () => {
    if (done) return
    done = true
    window.removeEventListener('pointerup', release, true)
    window.removeEventListener('pointercancel', release, true)
    // 퍼지는 중에 손을 떼도 조금은 보이게 한 뒤 옅어진다
    const wait = Math.max(0, Math.min(spread, 180) - (performance.now() - t0))
    window.setTimeout(() => {
      host.style.opacity = '0'
      window.setTimeout(() => {
        host.remove()
        if (restorePos !== null && !el.querySelector(':scope > [data-ripple]')) el.style.position = restorePos
      }, 260)
    }, wait)
  }
  window.addEventListener('pointerup', release, true)
  window.addEventListener('pointercancel', release, true)
  // 길게 눌러 손 떼기 소식이 안 와도 남지 않게
  window.setTimeout(release, 2500)
}
