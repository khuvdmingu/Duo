import { db, getKV, setKV } from '@/db/db'
import type { CardRow, LogRow, Word } from '@/data/types'
import { startOfDayOffset } from '@/lib/utils'
import type { Grade } from './scheduler'
import { DEEP_ASK_PER_DAY, POS_ASK_PER_DAY, pickPosAsk, ripeForAsk, withPosAsk, type PosAsk } from './pos'
import { addSenseCard, applyReview, introduceWord, takeSnapshot, type UndoSnapshot } from './session'
import { dayKey } from './streak'

/*
 * 다른 품사 한 번 묻기: DB 를 읽고 쓰는 쪽 (12/23, 규칙은 pos.ts, 인계 문서 docs/handoff/pos-senses.md)
 *
 * - 대표 뜻이 단단해진 복습 바로 뒤에, 그 단어의 다른 품사를 하나만 묻는다 (학습 화면 Study.tsx)
 * - 12/31 「대표 뜻 먼저」: 뜻(sense)은 나머지 뜻을 배우는 때(srs/depth.ts 의 2단계)에만 묻는다. 그 전에는 아래 twin 만
 * - 뜻이 다른 다른 품사 뜻(sense): 모르면 그 뜻만 묻는 「다른 뜻」 카드를 만든다(내일부터). 알면 기록만 남긴다
 * - 뜻 줄기가 같은 다른 품사 줄(twin): 알면 그 단어를 「알아요」로 빼고 확인까지 맞힌 것으로 친다(한 달 뒤 재확인).
 *   모르면 그대로 둔다. 차례가 되면 새 단어로 나온다 (목표 수준을 하나씩 여는 순서를 건너뛰지 않는다)
 * - 답 기록(logs)에는 새 꼴을 만들지 않는다. twin 을 맞혔을 때만 그 단어의 뜻 카드 첫 답이 남는다
 */

interface DayCount {
  day: string
  n: number
}

/** 오늘 더 물어도 되는 수. deep: 나머지 뜻을 배우는 때 (12/31, srs/depth.ts) */
export async function posAskLeft(now = new Date(), deep = false): Promise<number> {
  const c = await getKV<DayCount | null>('posAskDay', null)
  return (deep ? DEEP_ASK_PER_DAY : POS_ASK_PER_DAY) - (c?.day === dayKey(now) ? c.n : 0)
}

/**
 * 방금 답한 뜻 카드(card = 답한 뒤의 카드)에서 물어볼 것. 아직 덜 단단하거나, 오늘 몫을 다 썼거나, 물을 것이 없으면 null.
 * senses: 나머지 뜻도 묻나 (2단계). 아니면 품사만 다른 같은 뜻의 줄만 묻는다 (기본값은 묻지 않는 쪽: 부르는 곳이 단계를 넘겨야 뜻을 묻는다)
 */
export async function findPosAsk(wordId: string, card: CardRow, now = new Date(), senses = false): Promise<{ word: Word; ask: PosAsk } | null> {
  if (!ripeForAsk(card) || (await posAskLeft(now, senses)) <= 0) return null
  const word = await db.words.get(wordId)
  if (!word) return null
  const [siblings, cards] = await Promise.all([
    db.words.where('lemma').equals(word.lemma).toArray(),
    db.cards.where('wordId').equals(word.id).and((c) => c.skill === 'sense').toArray(),
  ])
  const ask = pickPosAsk(word, siblings, cards.map((c) => c.sense ?? -1), { senses })
  return ask ? { word, ask } : null
}

/** 되돌린 물음은 오늘 몫에서 뺀다 (되돌리고 다시 답하면 두 번 센다) */
export async function uncountPosAsk(now = new Date()): Promise<void> {
  const c = await getKV<DayCount | null>('posAskDay', null)
  if (c?.day === dayKey(now) && c.n > 0) await setKV('posAskDay', { day: c.day, n: c.n - 1 })
}

export interface PosAnswer {
  /** 알았음 이상으로 답했나 (겨우 떠올림은 모르는 쪽) */
  ok: boolean
  grade: Grade
  ms: number
  sess?: number
  /** 답 기록에 같이 남길 것: 보여 준 예문, 접는 폰의 화면 꼴, 답하는 사이 접거나 폈나 (학습 화면의 다른 답과 같게) */
  log?: Pick<LogRow, 'ex' | 'win' | 'turned'>
}

/**
 * 물음에 답한 결과를 적는다.
 * 돌려주는 snap: 다른 단어(twin)를 건드렸을 때 그 단어의 답하기 전 모습 (되돌리기, 저장하지 않고 나가기용).
 * 묻는 단어 쪽 변화는 방금 한 복습의 되돌리기 자료가 이미 덮는다
 */
export async function answerPosAsk(word: Word, ask: PosAsk, a: PosAnswer, now = new Date()): Promise<{ snap?: UndoSnapshot }> {
  let snap: UndoSnapshot | undefined
  if (ask.kind === 'sense') {
    // 모르면 그 뜻 카드를 내일부터 (방금 답을 봤으니 오늘 다시 내면 헛맞힘이다)
    if (!a.ok) await addSenseCard(word, ask.sense, startOfDayOffset(1, now))
  } else if (a.ok) {
    const twin = await db.words.get(ask.word.id)
    // 그사이 다른 화면에서 배우기 시작했으면 건드리지 않는다
    if (twin?.status === 'new') {
      snap = await takeSnapshot(twin.id)
      const card = await introduceWord(twin, { asKnown: true, checkInDays: 0, via: 'pos', now })
      await applyReview(card, a.grade, true, a.ms, now, undefined, undefined, undefined, { fmt: 'card', sess: a.sess, ...a.log })
    }
  }
  const fresh = (await db.words.get(word.id)) ?? word
  await db.words.update(word.id, { posAsk: withPosAsk(fresh, ask.key, a.ok, now.getTime()) })
  const day = dayKey(now)
  const c = await getKV<DayCount | null>('posAskDay', null)
  await setKV('posAskDay', { day, n: (c?.day === day ? c.n : 0) + 1 })
  return { snap }
}
