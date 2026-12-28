import { allWords, db, getKV } from '@/db/db'
import type { Word } from '@/data/types'
import { recallNow } from '@/srs/rank'
import { getSettings } from '@/srs/session'
import { topicOf, type Rarity } from './Pack'

/*
 * 실험실 「단어 카드 도감」(12/8). 근거: 리서치-2026-12-08.md 카드게임 표(수집 연구 Reimann 2025, Seed 단어 앱).
 * - 배운 단어(뜻 카드를 한 번 이상 복습)가 카드로 쌓인다. 주제마다 12칸씩 쪽을 채운다 → 「다음 쪽까지 3장」
 * - 카드의 빛 = 지금 떠올릴 확률(FSRS 기억 곡선). 복습할 때가 되면(due) 빛이 바래고, 복습하면 다시 반짝 → 도감이 곧 복습 지도
 * - 「모아 놓고 잊는다」를 막으려고 바랜 카드 닦기(= 복습) 단추를 맨 위에 둔다
 */
export const PAGE = 12

export interface DexCard {
  word: Word
  /** 발견 번호: 처음 배운 순서 (1부터) */
  no: number
  topic: string
  /** 지금 떠올릴 확률 0~1 */
  recall: number
  /** 복습할 때가 됨 → 바랜 카드 */
  faded: boolean
  /** 오늘 복습했거나 기억이 아주 단단함 → 반짝 */
  bright: boolean
  rarity: Rarity
  /** 확신하고 틀린 카드 (실험실 「확신 걸기」) */
  betMiss: boolean
  /** 다음 복습까지 남은 날 (지났으면 0) */
  dueIn: number
}

export interface DexTopic {
  topic: string
  cards: DexCard[]
  /** 목표 수준 단어 중 이 주제 단어 수 */
  goalTotal: number
  /** 모은 카드 중 목표 수준 단어 수 (12/28: 목표가 아닌 단어까지 세어 「9개 중 57개 모음」이 나왔다) */
  goalGot: number
}

export interface Dex {
  cards: DexCard[]
  topics: DexTopic[]
  faded: number
  bright: number
}

export async function loadDex(now = Date.now()): Promise<Dex> {
  const s = await getSettings()
  const recall = await recallNow()
  const rarity = await getKV<Record<string, Rarity>>('cardRarity', {})
  const betMiss = await getKV<Record<string, number>>('betMiss', {})
  const meaning = (await db.cards.where('skill').equals('meaning').toArray()).filter((c) => c.fsrs.reps >= 1)
  const words = new Map((await db.words.bulkGet(meaning.map((c) => c.wordId))).filter((w): w is Word => !!w).map((w) => [w.id, w]))
  const dayStart = new Date(now)
  dayStart.setHours(0, 0, 0, 0)
  const raw = meaning.flatMap((c) => {
    const w = words.get(c.wordId)
    // 학습에서 뺀 단어는 닦기(1분 퀴즈)로 안 나오니 도감에서도 뺀다 (Duet X9: 「바랜 카드 N장」이 영영 줄지 않았다)
    if (!w || w.status === 'suspended') return []
    const r = recall(c.fsrs)
    const last = c.fsrs.lastReviewAt ? new Date(c.fsrs.lastReviewAt).getTime() : 0
    return [
      {
        word: w,
        no: 0,
        topic: topicOf(w),
        recall: r,
        faded: c.due <= now,
        bright: last >= dayStart.getTime() || r >= 0.97,
        rarity: rarity[w.id] ?? 'plain',
        betMiss: w.id in betMiss,
        dueIn: Math.max(0, Math.ceil((c.due - now) / 86_400_000)),
        at: w.introducedAt ?? last,
      },
    ]
  })
  raw.sort((a, b) => a.at - b.at)
  const cards: DexCard[] = raw.map(({ at: _at, ...c }, i) => ({ ...c, no: i + 1 }))
  // 주제별 목표 수 (목표 수준 단어 중 그 주제)
  const goal = new Map<string, number>()
  for (const w of await allWords()) {
    if (!w.level || !s.goalLevels.includes(w.level)) continue
    const t = topicOf(w)
    goal.set(t, (goal.get(t) ?? 0) + 1)
  }
  const byTopic = new Map<string, DexCard[]>()
  for (const c of cards) byTopic.set(c.topic, [...(byTopic.get(c.topic) ?? []), c])
  const topics = [...byTopic.entries()].map(([topic, cs]) => ({ topic, cards: cs, goalTotal: goal.get(topic) ?? 0, goalGot: cs.filter((c) => c.word.level && s.goalLevels.includes(c.word.level)).length })).sort((a, b) => b.cards.length - a.cards.length)
  return { cards, topics, faded: cards.filter((c) => c.faded).length, bright: cards.filter((c) => c.bright && !c.faded).length }
}

/** 홈 단추에 쓸 짧은 수 (도감 전체를 읽지 않고) */
export async function dexSummary(now = Date.now()): Promise<{ total: number; faded: number }> {
  const all = (await db.cards.where('skill').equals('meaning').toArray()).filter((c) => c.fsrs.reps >= 1)
  // 뺀 단어는 세지 않는다 (Duet X9, loadDex 와 같게)
  const ws = await db.words.bulkGet(all.map((c) => c.wordId))
  const meaning = all.filter((_, i) => ws[i] && ws[i]!.status !== 'suspended')
  return { total: meaning.length, faded: meaning.filter((c) => c.due <= now).length }
}
