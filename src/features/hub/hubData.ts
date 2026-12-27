import { allWords, getKV } from '@/db/db'
import type { PlacementResult, Settings } from '@/data/types'
import { screenable } from '@/features/check/yesno'
import { nextReading, readingProgress } from '@/features/reading/ReadingScreen'
import { READINGS, type Reading } from '@/data/readings'
import { freshState, type ComposeState } from '@/features/compose/skill'
import { composeMinutes } from '@/features/compose/round'
import { dayKey } from '@/srs/streak'
import { mistakeCounts } from '@/srs/mistakes'
import { labOn } from '@/fun/lab'
import { dexSummary } from '@/fun/dex'
import { riddleToday, type RiddleToday } from '@/fun/riddle'

/*
 * 「연습」·「기록」 탭이 보여 줄 한 줄 숫자들 (12/19). 예전엔 홈이 다 계산해 홈 아래 카드로 보였다.
 * 계산 방법은 홈(Home.tsx)과 같다.
 */
export interface HubInfo {
  s: Settings
  unscreened: number
  mine: number
  picked: { known: number; learn: number }
  lastPlacement: PlacementResult | null
  wrong7: number
  hot30: number
  compose: { today: number; lv: number; min: number }
  reading: { next: Reading; read: number; total: number }
  dex: { total: number; faded: number } | null
  /** 도파민 모드 「하루 한 단어」 (꺼져 있으면 null) */
  riddle: RiddleToday | null
}

export async function loadHubInfo(s: Settings): Promise<HubInfo> {
  const picked = { known: 0, learn: 0 }
  let unscreened = 0
  let mine = 0
  for (const w of await allWords()) {
    const k = w.decision?.kind ?? (w.status === 'known' ? 'known' : w.status === 'learning' && w.introducedAt ? 'learn' : null)
    if (k) picked[k]++
    if (screenable(w)) unscreened++
    if (w.source === 'user') mine++
  }
  const placements = await getKV<PlacementResult[]>('placements', [])
  // 오답노트의 「7일」「30일」과 같은 날 기준 (오늘까지 이레, 서른 날. srs/mistakes.ts recentMistakes, 12/25)
  const { wrong7, hot30 } = await mistakeCounts()
  const cs = { ...freshState(), ...(await getKV<Partial<ComposeState>>('composeState', {})) } as ComposeState
  const compose = { today: cs.day?.d === dayKey() ? cs.day.n : 0, lv: cs.lv, min: composeMinutes(cs) }
  const rd = await readingProgress()
  const reading = { next: nextReading(rd), read: Object.keys(rd).length, total: READINGS.length }
  const dex = labOn('dex', s) ? await dexSummary() : null
  const riddle = labOn('riddle', s) ? await riddleToday() : null
  return { s, unscreened, mine, picked, lastPlacement: placements.at(-1) ?? null, wrong7, hot30, compose, reading, dex, riddle }
}
