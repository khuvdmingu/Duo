import { useSyncExternalStore } from 'react'

/*
 * 아래 메뉴 이름표 (12/19 사용자: 「네비바 하단에 네임태그 껐다 켜는 기능」, 그날 밤 「기본은 이름 없는 걸로」 → 기본 끔).
 * 켜면 그림 아래 「오늘·연습·학습·듣기·기록」 글자, 끄면 그림만(메뉴가 조금 낮아짐).
 * 꺼도 화면 읽기는 이름을 그대로 읽는다. getSettings·설정 저장이 지금 값을 담는다.
 */
let labels = false
const subs = new Set<() => void>()

export function setNavLabels(on: boolean) {
  if (on === labels) return
  labels = on
  subs.forEach((f) => f())
}

export function useNavLabels(): boolean {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => labels,
  )
}
