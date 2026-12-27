/*
 * 웹판 새 버전 넣기 (12/28 Duet B8). 웹(PWA)만: 안드로이드 앱은 서비스 워커를 쓰지 않는다.
 * 예전엔 새 버전을 받는 대로 페이지를 새로 고쳐서, 학습 중이면 되돌리기와 「저장하지 않고 나가기」가 사라졌다.
 * 이제는 받아만 두고, 잃을 것이 없는 때(탭 첫 화면, 열린 창 없음, 라디오를 틀지 않음)에 새로 고친다.
 */
let apply: (() => void) | null = null
let calm: () => boolean = () => false

function tryApply(): void {
  if (!apply || !calm()) return
  const go = apply
  apply = null
  go()
}

/** 새 버전을 다 받았다 (main.tsx) */
export function updateReady(go: () => void): void {
  apply = go
  tryApply()
}

/** 지금 새로 고쳐도 되는지 알려 준다. 돌려준 함수를 부르면 그만 본다 (App.tsx) */
export function watchCalm(isCalm: () => boolean): () => void {
  calm = isCalm
  tryApply()
  const t = setInterval(tryApply, 20_000)
  return () => {
    clearInterval(t)
    calm = () => false
  }
}

/** 화면이 바뀌었다: 기다리던 새 버전이 있으면 넣어 본다 */
export const onScreenChange = tryApply
