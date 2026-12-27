import { db } from '@/db/db'
import { markTarget } from '@/data/load'
import type { Word } from '@/data/types'
import { startOfToday } from '@/lib/utils'
import { knowState, type KnowKey } from '@/srs/progress'
import { reviveCard } from '@/srs/scheduler'
import { flipDecision, introduceWord, restoreSnapshot, takeSnapshot, type UndoSnapshot } from '@/srs/session'
import { isSnoozed, unsnoozeWord } from '@/srs/snooze'
import { recordNewWord, unrecordNewWord } from '@/srs/streak'
import type { TodayItem } from './todayData'

/*
 * 「몇 년 전 오늘」 영어 문장의 단어를 내 단어장과 잇는다 (12/23).
 * 문장에서 만난 단어를 그 자리에서 담거나, 안다고 해 둔 단어를 모르는 단어로 되돌린다.
 */
export type TodayWord = TodayItem['w'][number]

/** out = 단어장에 없는 단어 (전체 1,238칸 가운데 263칸) */
export interface Met {
  word: Word | null
  know: KnowKey | 'out'
  /** 뜻 카드가 이미 오늘 복습에 들어 있다 */
  dueNow: boolean
}

/** 담기를 되돌릴 때 쓴다. how: intro = 새로 외우기 시작, pull = 배우던 단어를 오늘 복습으로 당김 */
export interface MetUndo {
  how: 'intro' | 'pull'
  snap: UndoSnapshot
}

/**
 * 자료에는 품사가 없어 뜻으로 어림한다: 「~다」 동사, 「~으로」와 영어 -ly 부사, 「~한, ~의」 형용사, 두 낱말이 넘으면 구.
 * 같은 철자에 줄이 여럿일 때(feature 명사와 동사) 맞는 줄을 고르고, 단어장에 없는 단어를 넣을 때 쓴다
 */
export function guessPos({ w, ko }: TodayWord): string {
  const en = w.trim().toLowerCase()
  if (en.includes(' ')) return 'phr'
  if (/[a-z]{2}ly$/.test(en)) return 'adv'
  const k = ko.replace(/\([^)]*\)/g, '').split(/[,;]/)[0].trim()
  if (k.endsWith('다')) return 'v'
  if (/(하게|으로|하여|타고|탑승해)$/.test(k)) return 'adv'
  // 「정상 회의」는 명사, 「미래 사회의」는 형용사
  if (/[한된인운는은든큰린찬딴의]$/.test(k) && !/(^| )회의$/.test(k)) return 'adj'
  return 'n'
}

/** 예문의 단어에 [ ] 를 씌운다. 두 낱말 표현은 앞 낱말이 바뀐 꼴도 찾는다 (tune in → were [tuned in]) */
export function markMet(sentence: string, lemma: string): string {
  const marked = markTarget(sentence, lemma)
  const [head, ...rest] = lemma.split(' ')
  if (marked !== sentence || !rest.length) return marked
  const tail = rest.join(' ')
  const part = markTarget(sentence, head)
  const joined = part.replace(`] ${tail}`, ` ${tail}]`)
  return joined !== part ? joined : sentence
}

async function findWord(x: TodayWord): Promise<Word | null> {
  const rows = await db.words.where('lemma').equals(x.w.trim().toLowerCase()).toArray()
  const pos = guessPos(x)
  return rows.find((r) => r.pos === pos) ?? rows.find((r) => r.posList?.includes(pos)) ?? rows.find((r) => r.ko) ?? rows[0] ?? null
}

export async function meet(x: TodayWord, now = Date.now()): Promise<Met> {
  const word = await findWord(x)
  if (!word) return { word, know: 'out', dueNow: false }
  const card = await db.cards.get(`${word.id}|meaning`)
  return { word, know: knowState(word, card), dueNow: word.status === 'learning' && !!card && card.due <= now }
}

/**
 * 「외울게요」: 모르는 단어로 담는다.
 * - 단어장에 없으면 새로 넣고, 만난 문장을 예문으로 (직접 넣기와 같은 규칙)
 * - 안 배운 단어는 처음부터 외운다. 안다고 해 둔 단어는 고른 단어 화면에서 「외울게요로」 바꾸는 것과 같다:
 *   복습한 적이 있으면 쌓인 기억을 그대로 두고, 없거나 확인만 맞혔으면 처음부터 (12/27: 늘 카드를 새로 만들었다)
 * - 배우던 단어는 쌓인 기억을 지우지 않고 뜻 카드만 오늘 복습으로 당긴다
 */
export async function saveMet(x: TodayWord, from: Pick<TodayItem, 'en' | 'enKo'>, now = new Date()): Promise<MetUndo> {
  const found = await findWord(x)
  const lemma = x.w.trim().toLowerCase()
  const pos = guessPos(x)
  const word: Word = found ?? {
    id: `${lemma}#${pos}`,
    lemma,
    pos,
    level: null,
    ko: x.ko,
    examples: [{ en: markMet(from.en, lemma), ko: from.enKo, user: true }],
    source: 'user',
    status: 'new',
    priority: -now.getTime(),
    addedAt: now.getTime(),
  }
  const snap = await takeSnapshot(word.id)
  // 미뤄 둔 단어면 빈칸, 듣기 카드도 원래 복습일로 (아래에서 뜻 카드만 오늘로 당긴다)
  if (isSnoozed(found ?? undefined, now.getTime())) await unsnoozeWord(word.id, now.getTime())
  if (!found) await db.words.add(word)
  else if (!found.ko || found.snoozeUntil || found.suspendedFrom) await db.words.update(word.id, { ko: found.ko || x.ko, snoozeUntil: undefined, suspendedFrom: undefined })

  const card = snap.cards.find((c) => c.skill === 'meaning')
  if (card && (word.status === 'learning' || word.status === 'suspended')) {
    const today0 = startOfToday()
    await db.transaction('rw', db.words, db.cards, async () => {
      if (card.due > today0) await db.cards.put({ ...card, due: today0, fsrs: { ...reviveCard(card.fsrs), dueAt: new Date(today0) } })
      await db.words.update(word.id, { status: 'learning' })
    })
    return { how: 'pull', snap }
  }
  if (word.status === 'known' && !(await flipDecision(word, 'learn', now, 'today'))) return { how: 'pull', snap }
  if (word.status !== 'known') await introduceWord(word, { now, via: 'today' })
  await recordNewWord()
  return { how: 'intro', snap }
}

export async function undoMet({ how, snap }: MetUndo): Promise<void> {
  await restoreSnapshot(snap)
  // 이번에 새로 넣은 단어였으면 단어도 뺀다
  if (!snap.word) await db.words.delete(snap.wordId)
  if (how === 'intro') await unrecordNewWord()
}
