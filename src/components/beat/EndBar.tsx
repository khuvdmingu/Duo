import { useEffect, useRef, type ReactNode } from 'react'

/**
 * 한 판 끝의 아래 단추 줄 (12/28). 마지막 「다음」을 두 번 누르면 둘째 누름이 같은 자리에 뜬 「한 판 더」나 「나가기」로 들어가
 * 결과를 보지 못했다: 뜬 직후 0.3초의 누름은 받지 않는다
 */
export function EndBar({ children }: { children: ReactNode }) {
  const at = useRef(Infinity)
  useEffect(() => {
    at.current = performance.now()
  }, [])
  return (
    <div
      className="action-bar flex flex-col gap-2"
      onClickCapture={(e) => {
        if (performance.now() - at.current >= 300) return
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      {children}
    </div>
  )
}
