import { useEffect, useState } from 'react'
import { Coach, useCoach, type CoachStep } from '@/fun/Coach'
import { TOUR, tourCovers, type TourId } from './tourScripts'

/** 화면이 다 뜨고 이만큼 조용하면 안내를 띄운다 (출석 도장 같은 창이 먼저 뜨게) */
const SETTLE_MS = 900

/**
 * 이 자리 안내를 처음 한 번만. when = 자료가 다 떴고 다른 창이 없을 때.
 * 화면에 놓기만 하면 된다: <TourCoach id="tour-hear" when />
 */
export function TourCoach({ id, when, steps }: { id: TourId; when: boolean; steps?: CoachStep[] }) {
  const [calm, setCalm] = useState(false)
  useEffect(() => {
    setCalm(false)
    if (!when) return
    // 그 화면 안에서 연 창(「오늘의 역사」 같은)이 떠 있으면 닫힐 때까지 기다린다 (12/24 QA V7: 창 위에 안내가 겹쳤다)
    let t = 0
    const tryCalm = () => {
      if (document.querySelector('[role="dialog"]')) t = window.setTimeout(tryCalm, 1000)
      else setCalm(true)
    }
    t = window.setTimeout(tryCalm, SETTLE_MS)
    return () => clearTimeout(t)
  }, [when, id])
  const [show, close] = useCoach(id, calm, tourCovers(id))
  return show && when ? <Coach steps={steps ?? TOUR[id]} onDone={close} /> : null
}
