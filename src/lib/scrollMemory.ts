import { useEffect, useLayoutEffect } from 'react'

/*
 * 화면 스크롤 자리 (12/19 접근성 S4). 화면을 오갈 때 스크롤을 다루는 곳이 없어,
 * 새 화면이 중간부터 보이거나 홈이 엉뚱한 자리에 떴다.
 * - 탭 첫 화면(오늘·연습·듣기·기록)은 떠날 때 자리를 적어 두고, 다시 오면 내용이 그려진 뒤 그 자리로
 * - 다른 화면은 늘 맨 위부터 (App 이 화면을 바꿀 때 scrollTop())
 */
const saved = new Map<string, number>()

export function scrollTop() {
  if (typeof window !== 'undefined') window.scrollTo(0, 0)
}

/** 탭 첫 화면에서: ready(내용을 다 그림)가 되면 적어 둔 자리로, 화면을 떠날 때 자리를 적는다 */
export function useScrollMemory(key: string, ready: boolean) {
  useLayoutEffect(() => {
    if (!ready) return
    window.scrollTo(0, saved.get(key) ?? 0)
  }, [key, ready])
  useEffect(() => {
    const save = () => saved.set(key, window.scrollY)
    window.addEventListener('scroll', save, { passive: true })
    return () => window.removeEventListener('scroll', save)
  }, [key])
}

/** 이 화면이 뜰 때 맨 위에서 시작한다. 앞 화면에서 내려 둔 만큼이 남으면 채점 결과가 위로 가려진다 (12/27, 큰 글자) */
export function useStartAtTop() {
  useLayoutEffect(scrollTop, [])
}
