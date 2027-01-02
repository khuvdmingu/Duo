import { getKV, setKV } from '@/db/db'
import type { CardRow, Settings, Word } from '@/data/types'
import { askMade } from './pos'
import { computeGoal } from './progress'

/*
 * 대표 뜻 먼저 (12/31, docs/handoff/core-first.md)
 *
 * 한 단어에 뜻이 여럿이어도 처음에는 대표 뜻 하나만 외운다 (1단계). 나머지 뜻은 목표 진도를 채운 뒤에 연다 (2단계).
 *  - 1단계: 「한 번 묻기」(srs/pos.ts)가 뜻을 묻지 않는다. 품사만 다른 같은 뜻의 줄을 「알아요」로 빼는 물음만 한다 (진도를 앞당기는 물음이라서).
 *           물어서 생긴 「다른 뜻」 카드는 쉰다 (session.ts selectDue). 직접 「+ 이 뜻도 외우기」로 만든 카드는 늘 나온다
 *  - 2단계: 나머지 뜻을 자주 쓰는 것부터 묻는다 (드문 뜻은 묻지 않는다). 그 카드의 복습은 하루 몫을 따로 두고 새 단어 몫을 줄이지 않는다
 *
 * 2단계가 열리는 때: 목표 수준 단어 중 「아는 단어」가 목표 수(목표 비율)에 닿았거나, 목표 수준에 안 배운 단어가 남지 않았을 때.
 * 한 번 열리면 닫히지 않는다 (복습이 밀려 「아는 단어」가 잠깐 줄어도 배우던 뜻이 사라지지 않게).
 * 설정 「나머지 뜻 물어보기」에서 「지금부터」로 바로 열거나 끌 수 있다
 */

/** goal = 목표를 채운 뒤에 (기본) · now = 지금부터 · off = 묻지 않음 */
export type SenseMode = 'goal' | 'now' | 'off'

/** 예전 설정 「다른 품사 물어보기」를 꺼 둔 사람은 off 로 읽는다 */
export const senseModeOf = (s: Pick<Partial<Settings>, 'senseMode' | 'posAsk'>): SenseMode => s.senseMode ?? (s.posAsk === false ? 'off' : 'goal')

export interface DeepStage {
  mode: SenseMode
  /** 나머지 뜻을 배우는 때인가 (2단계) */
  open: boolean
}

/** 물어서 생긴 「다른 뜻」 카드를 하루에 내는 수의 위 끝 (2단계). 새 단어 몫을 계산할 때는 이 카드를 세지 않는다 */
export const DEEP_REVIEWS_PER_DAY = 12

/** 닫혀 있다는 결과만 잠깐 기억한다: 목표 계산은 단어 전체를 읽어서, 복습을 고를 때마다 하면 홈이 느려진다. 늦게 열려도 잃는 것은 몇 분이다 */
const MEMO_MS = 5 * 60_000
let memo: { key: string; at: number } | null = null
let last = false

/** 마지막으로 본 결과 (카드 뒷면처럼 기다릴 수 없는 곳에서 쓴다. 학습 화면이 시작할 때 deepStage 를 먼저 부른다) */
export const deepOpenNow = (): boolean => last

/** 기억해 둔 결과를 잊는다 (시험, 기록을 되돌린 뒤) */
export function forgetDeep(): void {
  memo = null
  last = false
}

export async function deepStage(s: Settings, now = Date.now()): Promise<DeepStage> {
  const mode = senseModeOf(s)
  const out = (open: boolean): DeepStage => {
    last = open
    return { mode, open }
  }
  if (mode !== 'goal') return out(mode === 'now')
  if (await getKV<number>('deepOpenAt', 0)) return out(true)
  const key = `${s.goalLevels.join(',')}|${s.goalRatio}`
  if (memo && memo.key === key && Math.abs(now - memo.at) < MEMO_MS) return out(false)
  const g = await computeGoal(s)
  if (g.total > 0 && (g.known >= g.target || g.untouched === 0)) {
    memo = null
    await setKV('deepOpenAt', now)
    return out(true)
  }
  memo = { key, at: now }
  return out(false)
}

/**
 * 목표를 채워 2단계가 열렸다는 것을 아직 알리지 않았나. 부르면 알린 것으로 적는다 (학습 화면이 한 번 알린다).
 * 여는 일과 알리는 일을 따로 적는다 (1/2): 쉬는 카드가 있으면 홈이 복습 수를 세다가 먼저 열어서, 「방금 열렸나」로 보면 학습 화면은 알리지 못했다
 */
export async function takeDeepNews(): Promise<boolean> {
  const [at, told] = await Promise.all([getKV<number>('deepOpenAt', 0), getKV<number>('deepToldAt', 0)])
  if (!at || told >= at) return false
  await setKV('deepToldAt', at)
  return true
}

/**
 * 지금 쉬는 「다른 뜻」 카드인가: 물어서 생긴 카드이고, 나머지 뜻을 배우는 때가 아직 아니다.
 * 복습을 고르는 곳(session.ts selectDue) 말고도 카드를 직접 읽는 곳(1분 퀴즈, 통계 예보)은 이것으로 거른다 (1/1).
 * 2단계에서 하루 몫에 밀린 카드는 쉬는 것이 아니다 (다음 날 나온다)
 */
export async function restingSense(s: Settings, now = Date.now()): Promise<(c: Pick<CardRow, 'skill' | 'sense'>, w: Word | undefined) => boolean> {
  const { open } = await deepStage(s, now)
  return open ? () => false : (c, w) => c.skill === 'sense' && askMade(w, c.sense)
}
