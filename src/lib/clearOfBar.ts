import { useEffect, type RefObject } from 'react'
import { scrollTop } from './scrollMemory'

/** 얼마나 올릴까 (px). bar = 보기 줄의 위 끝, head = 제목 줄의 아래 끝. 가리지 않으면 0, 올려도 문장 첫 줄이 제목 줄 밑으로 들어가지는 않게 */
export function liftBy(text: { top: number; bottom: number }, bar: number, head: number): number {
  const over = text.bottom + 12 - bar
  if (over <= 0) return 0
  return Math.max(0, Math.min(over, text.top - head - 8))
}

/**
 * 아래에 붙은 보기 줄(.action-bar)이 문장을 가리면 가린 만큼만 화면을 올린다 (12/27).
 * 글자를 「아주 크게」로 두거나 화면이 낮으면 보기 넷이 문장을 통째로 덮어 빈칸이 안 보였다.
 * 보통 글자에서는 가리지 않으니 움직이지 않는다. ready 는 문장과 보기가 다 그려졌을 때 바뀌는 값.
 */
export function useClearOfBar(ref: RefObject<HTMLElement | null>, ready: unknown) {
  useEffect(() => {
    if (!ready) return
    const id = requestAnimationFrame(() => {
      // 새 문제는 맨 위에서 시작한다 (앞 문제에서 내려 둔 만큼이 남아 있지 않게)
      scrollTop()
      const el = ref.current
      const bar = [...document.querySelectorAll('.action-bar')].pop()
      if (!el || !bar) return
      const head = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
      const by = liftBy(el.getBoundingClientRect(), bar.getBoundingClientRect().top, head)
      if (by > 0) window.scrollBy(0, by)
    })
    return () => cancelAnimationFrame(id)
  }, [ref, ready])
}
