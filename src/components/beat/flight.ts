import { reduced, seeded } from './cue'

/**
 * 원인에서 결과로 (12/28): 불씨 n 개가 from 에서 나와 휘어진 길로 to 에 들어간다. 첫 불씨가 닿을 때 onHit.
 * 화면 위에 잠깐 띄웠다 지운다. to 가 화면 밖(내려 본 홈)이면 날리지 않는다. 돌려준 함수를 부르면 그만둔다
 */
export function fly(from: Element, to: Element, onHit: () => void, n = 5): () => void {
  const a = from.getBoundingClientRect()
  const b = to.getBoundingClientRect()
  if (reduced() || b.bottom < 0 || b.top > window.innerHeight || a.bottom < 0 || a.top > window.innerHeight || !from.animate) return () => {}
  const x0 = a.left + a.width / 2
  const y0 = a.top + a.height / 2
  const dx = b.left + b.width / 2 - x0
  const dy = b.top + b.height / 2 - y0
  const box = document.createElement('div')
  box.setAttribute('aria-hidden', 'true')
  box.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:60;overflow:hidden'
  document.body.append(box)
  let left = n
  let hit = false
  const runs: Animation[] = []
  // 그만두면 닿았을 때의 소리도 내지 않는다 (12/28: 떼어 낸 불씨도 끝나면 onfinish 가 불려, 다른 화면에서 소리가 났다)
  const end = () => {
    for (const r of runs) {
      r.onfinish = null
      r.cancel()
    }
    box.remove()
  }
  for (let i = 0; i < n; i++) {
    const dot = document.createElement('i')
    const size = 7 + Math.round(seeded(5, i) * 4)
    dot.style.cssText = `position:absolute;left:${x0 - size / 2}px;top:${y0 - size / 2}px;width:${size}px;height:${size}px;border-radius:50%;background:var(--warning);opacity:0`
    box.append(dot)
    // 길의 가운데를 옆으로 밀어 휘게 한다. 불씨마다 조금씩 다르게
    const side = 34 + seeded(9, i) * 46
    const run = dot.animate(
      [
        { opacity: 0, transform: 'translate(0,0) scale(.4)' },
        { opacity: 1, transform: `translate(${-side * 0.5}px,${dy * 0.18}px) scale(1.15)`, offset: 0.25, easing: 'ease-in' },
        { opacity: 1, transform: `translate(${dx * 0.45 - side * 0.35}px,${dy * 0.62}px) scale(1)`, offset: 0.65 },
        { opacity: 0.9, transform: `translate(${dx}px,${dy}px) scale(.5)` },
      ],
      { duration: 620, delay: i * 70, easing: 'ease-out', fill: 'backwards' },
    )
    runs.push(run)
    run.onfinish = () => {
      dot.remove()
      if (!hit) {
        hit = true
        onHit()
      }
      if (--left === 0) end()
    }
  }
  return end
}
