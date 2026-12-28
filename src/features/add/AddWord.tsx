import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { lines } from '@/components/Lines'
import { SceneArt } from '@/components/SceneArt'
import { Input, Textarea } from '@/components/ui/input'
import { TopBar } from '@/components/TopBar'
import { LeaveSheet, useBackGuard } from '@/components/LeaveSheet'
import { allWords, db } from '@/db/db'
import { markTarget, originalOf, parseSenses } from '@/data/load'
import { addSenses, editSenses } from '@/data/senses'
import { POS_KO } from '@/features/study/WordDetail'
import { cn, startOfToday, plainDots } from '@/lib/utils'
import { buildFormIndex } from '@/lib/wordForms'
import { reviveCard } from '@/srs/scheduler'
import { moveSenseCards } from '@/srs/senseCards'
import { isSnoozed, unsnoozeWord } from '@/srs/snooze'
import type { Word } from '@/data/types'
import { knownAs } from './known'

/**
 * Arno 등에서 만난 단어를 바로 넣는다. 직접 넣은 단어는 다음 학습에서 가장 먼저 나온다.
 * 문장을 같이 넣으면 그 문장이 예문이 된다 (직접 만난 문맥이라 더 잘 기억된다).
 */
export function AddWord({ onExit }: { onExit: () => void }) {
  const [lemma, setLemma] = useState('')
  const [ko, setKo] = useState('')
  const [pos, setPos] = useState('v')
  const [sentence, setSentence] = useState('')
  const [msg, setMsg] = useState('')
  const [msgBad, setMsgBad] = useState(false)
  const [recent, setRecent] = useState<Word[]>([])

  const loadRecent = async () =>
    setRecent((await db.words.where('source').equals('user').reverse().sortBy('addedAt')).slice(0, 15))

  useEffect(() => {
    void loadRecent()
  }, [])

  // 치는 동안 이미 있는 단어인지 알려 준다 (known.ts, 12/27). 단어 목록은 치기 시작할 때와 하나 넣은 뒤에 읽는다
  const [words, setWords] = useState<Word[]>([])
  const index = useMemo(() => buildFormIndex(words), [words])
  const typing = !!lemma.trim()
  useEffect(() => {
    if (!typing) return
    let stale = false
    void allWords()
      .then((ws) => !stale && setWords(ws))
      .catch(() => undefined)
    return () => {
      stale = true
    }
  }, [typing])
  const known = useMemo(() => knownAs(lemma, words, index), [lemma, words, index])

  // 중간에 나가기 (12/10): 쓰던 게 있으면 저장할지 묻는다. 휴대폰 뒤로 가기도 같이
  const [ask, setAsk] = useState(false)
  const dirty = !!(lemma.trim() || ko.trim() || sentence.trim())
  const leave = () => (dirty ? setAsk(true) : onExit())
  useBackGuard(leave)

  // 저장 중 다시 누르기 막기 (12/20 D21: 엔터를 빠르게 두 번 누르면 save 가 겹쳐 같은 id 로 add 가 실패하거나 예문이 두 번 붙던 것)
  // 겹친 호출은 진행 중인 저장을 같이 기다린다 → 나가기 창의 「저장」도 첫 저장이 끝난 뒤에 나간다
  // 저장에 실패하면 false (나가기 창에서는 나가지 않고 쓴 글을 남긴다)
  const saving = useRef<Promise<boolean> | null>(null)
  function save(): Promise<boolean> {
    if (!saving.current) {
      saving.current = saveNow()
        .then(() => true)
        .catch(() => {
          setMsgBad(true)
          setMsg('저장하지 못했어요. 다시 눌러 주세요.')
          return false
        })
        .finally(() => {
          saving.current = null
        })
    }
    return saving.current
  }

  async function saveNow() {
    setMsgBad(false)
    setMsg('')
    const l = lemma.trim().toLowerCase()
    if (!l) return
    const now = Date.now()
    const example = sentence.trim() ? [{ en: markTarget(sentence.trim(), l), user: true }] : []
    const senses = parseSenses(ko, pos)
    // 고른 품사 줄 먼저 (12/10 K2: 표제어만으로 찾아 account 를 동사로 넣어도 account#n 에 걸리던 것)
    // 대소문자는 가리지 않는다 (12/28: December, AI 는 「이미 있는 단어」라고 안내하고도 december 를 따로 만들었다)
    const rows = await db.words.where('lemma').equalsIgnoreCase(l).toArray()
    // 친 글자와 대소문자까지 같은 단어가 먼저다 (12/28: March 「3월」을 넣으면 march 「행진」의 뜻이 바뀌었다)
    const same = rows.filter((r) => r.lemma === lemma.trim())
    const found = same.find((r) => r.pos === pos) ?? (ko.trim() || !same.length ? (rows.find((r) => r.id === `${l}#${pos}`) ?? rows.find((r) => r.pos === pos)) : undefined) ?? same[0] ?? rows[0]
    // 다른 품사 줄만 있는데 뜻을 적었으면 그 줄을 덮지 않고 새 줄로 넣는다 (Duet D21·T4: account 를 동사로 넣으면 account#n 대표 뜻이 바뀌던 것)
    // 뜻 없이 넣으면 지금처럼 있는 줄을 맨 앞으로만 옮긴다
    const existing = found && (found.pos === pos || !ko.trim()) ? found : undefined
    if (existing) {
      // 카드 없는 「아는 단어」(빠른 거르기로 뺀 것)는 배우는 중으로만 바꾸면 복습에도 새 단어에도 안 나온다 (12/14 A4) → 새 단어 맨 앞으로
      // 뺀 단어(suspended)도 같은 길로 살린다 (Duet D21·T4: 상태를 그대로 둬서 「맨 앞으로」 안내와 달리 학습에 안 나오던 것)
      const revive = existing.status === 'known' || existing.status === 'suspended'
      const noCards = revive && (await db.cards.where('wordId').equals(existing.id).count()) === 0
      // 적은 뜻이 대표 뜻이 되면 원래 뜻의 자리가 밀린다 → 그림·예문·「다른 뜻」 카드도 같이 옮긴다 (12/24 V1, data/senses.ts)
      const app = ko.trim() ? await originalOf(existing.id).catch(() => null) : null
      const edited = ko.trim() ? editSenses(existing, addSenses(existing, parseSenses(ko, existing.pos)), app ?? undefined) : null
      // 당분간 안 보기로 미룬 단어면 카드의 복습일도 원래대로 (12/27: 표시만 지워서 석 달 뒤 날짜가 그대로 남았다)
      const wasSnoozed = isSnoozed(existing, now)
      await db.transaction('rw', db.words, db.cards, db.logs, async () => {
        if (wasSnoozed) await unsnoozeWord(existing.id, now)
        if (edited) {
          await db.words.put(edited.word)
          await moveSenseCards(existing.id, edited.to)
        }
        await db.words.update(existing.id, {
          priority: -now,
          // 뜻을 적었으면 직접 고친 단어로 남는다 (editSenses, 12/10 K2: 다음 자료 갱신 때 앱 뜻으로 덮이던 것)
          examples: [...example, ...(edited?.word ?? existing).examples],
          ...(noCards ? { status: 'new' as const, introducedAt: undefined, decision: undefined } : { status: revive ? ('learning' as const) : existing.status }),
          ...(existing.status === 'suspended' ? { suspendedFrom: undefined } : {}),
          // 당분간 안 보기도 풀어야 「맨 앞으로」가 맞다 (Duet D21)
          snoozeUntil: undefined,
        })
        // 카드가 있는 「아는 단어」는 뜻 카드 복습일이 7일~수백 일 뒤라 「다음 학습에서 먼저」가 아니었다 (Duet T4) → 오늘로 당긴다
        // 배우던 단어도 복습일이 한참 뒤면 오늘로 (12/28: 「맨 앞으로 옮겼어요」라고 하고 그대로였다)
        if ((revive && !noCards) || existing.status === 'learning') {
          const card = await db.cards.get(`${existing.id}|meaning`)
          const today0 = startOfToday()
          if (card && card.unlocked === 1 && card.due > today0) await db.cards.put({ ...card, due: today0, fsrs: { ...reviveCard(card.fsrs), dueAt: new Date(today0) } })
        }
      })
      const did = [existing.status === 'suspended' ? '다시 학습에 넣고 맨 앞으로 옮겼어요' : wasSnoozed ? '「당분간 안 보기」를 풀고 맨 앞으로 옮겼어요' : '맨 앞으로 옮겼어요', example.length ? '문장을 더했어요' : ''].filter(Boolean).join('. ')
      setMsg(`「${existing.lemma}」 단어는 이미 있어요. ${did}.`)
    } else {
      await db.words.add({
        id: `${l}#${pos}`,
        lemma: l,
        pos,
        level: null,
        ...senses,
        examples: example,
        source: 'user',
        status: 'new',
        priority: -now,
        addedAt: now,
      })
      // 뜻이 없는 단어는 새 단어로 나오지 않는다 (session.ts: 뜻 없으면 건너뜀) → 안내를 맞춘다 (Duet T11)
      setMsg(
        !ko.trim()
          ? `「${l}」 단어를 넣었어요. 뜻을 적어야 학습에 나와요. 단어장에서 뜻을 넣어 주세요.`
          : found
            ? `「${l}」 단어를 ${POS_KO[pos] ?? pos} 뜻으로 따로 넣었어요. 다음 학습에서 먼저 나와요.`
            : `「${l}」 단어를 넣었어요. 다음 학습에서 먼저 나와요.`,
      )
    }
    setLemma('')
    setKo('')
    setSentence('')
    void loadRecent()
  }

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="단어 추가" onBack={leave} />
      {ask && (
        <LeaveSheet
          summary={lemma.trim() ? `「${lemma.trim()}」 단어를 쓰던 중이에요.` : '쓰던 뜻이나 문장이 있어요.'}
          canSave={!!lemma.trim()}
          once
          note={lemma.trim() ? '저장하면 다음 학습에서 먼저 나와요. 저장하지 않으면 쓴 글이 사라져요.' : '영어 단어를 써야 저장할 수 있어요. 지금 나가면 쓴 글이 사라져요.'}
          onSave={() => void save().then((ok) => (ok ? onExit() : setAsk(false)))}
          onDiscard={onExit}
          onStay={() => setAsk(false)}
        />
      )}
      <form
        className="flex flex-col gap-3 px-4 pt-2"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <Input lang="en" autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="영어 단어" value={lemma} onChange={(e) => setLemma(e.target.value)} className="font-word text-lg" />
        {known && 'same' in known && (
          <div role="status" className="flex flex-col gap-1 rounded-md bg-muted px-3 py-2 text-meta">
            <span className="text-muted-foreground">{lines('이미 있는 단어예요. 뜻을 비워 두고 넣으면 다음 학습 맨 앞으로 옮겨요.')}</span>
            {known.same.map((w) => (
              <span key={w.id} className="font-semibold">
                {POS_KO[w.pos] ?? w.pos} {plainDots(w.ko) || '뜻 없음'}
              </span>
            ))}
          </div>
        )}
        {known && 'from' in known && (
          <div role="status" className="flex items-center gap-3 rounded-md bg-muted px-3 py-2 text-meta">
            <span className="min-w-0 flex-1">
              <b lang="en" className="font-word">{known.from.lemma}</b>({plainDots(known.from.ko)})의 모양이 바뀐 말이에요.
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="tap-44 shrink-0"
              onClick={() => {
                setLemma(known.from.lemma)
                if (POS_KO[known.from.pos]) setPos(known.from.pos)
              }}
            >
              원래 단어로
            </Button>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {(['n', 'v', 'adj', 'adv', 'phr'] as const).map((p) => (
            <button
              type="button"
              key={p}
              onClick={() => setPos(p)}
              aria-pressed={pos === p}
              className={cn('min-h-11 min-w-11 rounded-md border px-3 text-sm font-semibold', pos === p ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
            >
              {POS_KO[p]}
            </button>
          ))}
        </div>
        <Input placeholder="한글 뜻 (자주 쓰는 뜻부터, ;로 구분)" value={ko} onChange={(e) => setKo(e.target.value)} />
        <Textarea lang="en" placeholder="만난 문장 (Arno 지문에서 복사해 붙여 넣기)" value={sentence} onChange={(e) => setSentence(e.target.value)} className="font-word" />
        <Button size="lg" type="submit" disabled={!lemma.trim()}>
          넣기
        </Button>
        {msg && <p className={cn('text-sm', msgBad ? 'text-danger' : 'text-success')}>{lines(msg)}</p>}
      </form>
      <div className="mt-6 flex flex-col gap-2 px-4 pb-8">
        <p className="text-sm font-semibold text-muted-foreground">최근 넣은 단어</p>
        {recent.length === 0 && (
          <>
            <SceneArt name="emptyadd" className="max-w-48 self-center" />
            <p className="text-sm text-muted-foreground">아직 없어요.</p>
          </>
        )}
        {recent.map((w) => (
          <div key={w.id} className="flex items-baseline justify-between gap-3 rounded-md border bg-card px-3 py-2">
            <span lang="en" className="font-word font-semibold">{w.lemma}</span>
            <span className="truncate text-sm text-muted-foreground">{plainDots(w.ko) || '뜻 없음'}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
