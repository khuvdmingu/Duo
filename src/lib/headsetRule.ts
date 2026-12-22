import type { Settings } from '@/data/types'

/*
 * 「이어폰 없으면 소리 끄기」를 지금 지킬지 (12/22)
 * 저녁에 집에 있으면 이어폰 없이도 소리를 듣고 싶다: 「저녁에는 소리 켜 두기」를 켜면 고른 시각부터 다음 날 새벽 5시까지 끄지 않는다.
 * 학습 화면(시작할 때·카드마다)과 홈의 복습 수(dueCounts)가 같은 답을 쓰게 여기 한 곳에서 정한다.
 */
export const EVENING_HOURS = [18, 19, 20, 21, 22, 23] as const
/** 퇴근길(18~20시)이 끝나는 때 */
export const EVENING_DEFAULT = 20
/** 이 시각부터는 다시 낮처럼 이어폰을 본다 */
export const EVENING_END = 5

type HeadsetSettings = Pick<Partial<Settings>, 'soundByHeadset' | 'eveningSound' | 'eveningSoundFrom'>

/** 지금이 「저녁에는 소리 켜 두기」 시간인가 */
export function eveningSoundNow(s: HeadsetSettings, now = Date.now()): boolean {
  if (!s.eveningSound) return false
  const h = new Date(now).getHours()
  return h >= (s.eveningSoundFrom ?? EVENING_DEFAULT) || h < EVENING_END
}

/** 이어폰이 없을 때 소리를 끌 것인가 */
export const muteWithoutHeadset = (s: HeadsetSettings, now = Date.now()): boolean => s.soundByHeadset !== false && !eveningSoundNow(s, now)
