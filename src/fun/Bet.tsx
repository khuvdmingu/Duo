import { Target } from 'lucide-react'
import { getKV, setKV } from '@/db/db'
import { cn } from '@/lib/utils'
import './fine/fine.css'
import { fineMotion } from './lab'

/*
 * 실험실 「확신 걸기」(12/8). 근거: 리서치-2026-12-08.md 카드게임 표(마블 스냅 「스냅」) + 과잉수정 효과
 * (Butterfield & Metcalfe 2001: 확신하고 틀린 답은 정답을 보여 주면 오히려 더 잘 고쳐진다).
 * - 복습 카드를 건드리기 전에만 건다 (뜻 카드는 뒤집은 뒤 걸면 의미가 없으니, 카드를 누르는 순간 잠근다)
 * - 맞히면 이번 판 점수 두 배, 틀리면 정답을 크게 다시 보여 주고 그 단어를 「확신하고 틀린 카드」로 남긴다
 * - 기록: KV bets (최근 500번) → 끝 화면에 「확신했을 때 정답률」
 */
export interface BetRec {
  at: number
  wordId: string
  ok: boolean
}

export async function recordBet(wordId: string, ok: boolean) {
  const all = await getKV<BetRec[]>('bets', [])
  all.push({ at: Date.now(), wordId, ok })
  await setKV('bets', all.slice(-500))
  const miss = await getKV<Record<string, number>>('betMiss', {})
  if (!ok) miss[wordId] = Date.now()
  else delete miss[wordId]
  await setKV('betMiss', miss)
}

/** 확신 기록 보관본: 되돌리기와 「저장하지 않고 나가기」에서 답하기 전으로 돌린다
 *  (12/24 QA: 되돌린 답이 「확신했을 때 정답률」에 남고, 그 단어가 「확신하고 틀린 단어」로 보스 차례 맨 앞에 섰다) */
export interface BetSnap {
  bets: BetRec[]
  miss: Record<string, number>
}
export const takeBets = async (): Promise<BetSnap> => ({ bets: await getKV<BetRec[]>('bets', []), miss: await getKV<Record<string, number>>('betMiss', {}) })
export async function restoreBets(s: BetSnap) {
  await setKV('bets', s.bets)
  await setKV('betMiss', s.miss)
}

/** 확신하고 틀린 단어가 나중에 (걸지 않고) 맞으면 표시를 지운다 */
export async function clearBetMiss(wordId: string) {
  const miss = await getKV<Record<string, number>>('betMiss', {})
  if (!(wordId in miss)) return
  delete miss[wordId]
  await setKV('betMiss', miss)
}

/** 최근 n번 걸었을 때 정답률 (보정: 내 확신이 얼마나 맞는지) */
export async function betAccuracy(n = 50): Promise<{ n: number; ok: number } | null> {
  const all = (await getKV<BetRec[]>('bets', [])).slice(-n)
  if (all.length < 5) return null
  return { n: all.length, ok: all.filter((b) => b.ok).length }
}

/** 카드 위 오른쪽 「확신 걸기」 단추 */
export function BetChip({ on, locked, onToggle }: { on: boolean; locked: boolean; onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      disabled={locked}
      data-coach="bet-chip"
      aria-pressed={on}
      aria-label={on ? '확신 두 배 걸었어요' : locked ? '확신 걸기, 뜻 보기 전에만 걸 수 있어요' : '확신 걸기'}
      className={cn(
        'tap-44 ml-auto flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-cap font-bold whitespace-nowrap transition-colors',
        on ? 'border-warning bg-warning text-background' : 'text-muted-foreground',
        // 거는 순간 (12/27): 단추가 통 튀고 과녁이 돌아 들어온다
        on && fineMotion() && 'fx-bet',
        locked && !on && 'opacity-35',
      )}
    >
      {on && fineMotion() && <span aria-hidden className="fx-bet-ring" />}
      <Target className="size-3.5" aria-hidden />
      {/* 짧게 둔다: 왼쪽 「6번째 복습 ★★★★ 틀림」이 두 줄로 밀렸다 (12/22). 잠기면 흐려진다 */}
      {on ? '확신 ×2' : '확신 걸기'}
    </button>
  )
}
