import { createContext, useContext, useEffect } from 'react'
import type { Answered } from './ComposeScreen'

/*
 * 문항 화면(조각 놓기, 빈칸 여럿, 직접 쓰기, 듣고 쓰기, 고치기)이 문장 만들기 화면과 주고받는 것 (12/24 QA)
 * - covered: 「여기서 멈출까요?」 창이 문항을 덮었다 → 문항 시계를 세운다
 *   (전에는 창을 읽는 동안에도 시간이 흘러, 「빠르게 다시」는 한도를 넘긴 답으로 남았다)
 * - pending: 「확인」으로 채점까지 했지만 「다음」은 아직 누르지 않은 답. 이때 나가면 이 답도 남긴다
 *   (전에는 채점 결과를 보고 나가면 그 문항만 기록에서 빠졌다)
 */
export const PlayCtx = createContext<{ covered: boolean; pending: { current: (() => Answered) | null } }>({ covered: false, pending: { current: null } })

export const usePlayCovered = () => useContext(PlayCtx).covered

/** 채점한 답을 알린다. get 이 돌려주는 값은 「다음」을 눌렀을 때 넘기는 답과 같다. 채점 전이면 null */
export function usePendingAnswer(get: (() => Answered) | null) {
  const { pending } = useContext(PlayCtx)
  useEffect(() => {
    pending.current = get
    return () => {
      pending.current = null
    }
  })
}
