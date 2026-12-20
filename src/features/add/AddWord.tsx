import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { lines } from '@/components/Lines'
import { Input, Textarea } from '@/components/ui/input'
import { TopBar } from '@/components/TopBar'
import { LeaveSheet, useBackGuard } from '@/components/LeaveSheet'
import { db } from '@/db/db'
import { markTarget, parseSenses } from '@/data/load'
import { POS_KO } from '@/features/study/WordDetail'
import { cn } from '@/lib/utils'
import type { Word } from '@/data/types'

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
  const [recent, setRecent] = useState<Word[]>([])

  const loadRecent = async () =>
    setRecent((await db.words.where('source').equals('user').reverse().sortBy('addedAt')).slice(0, 15))

  useEffect(() => {
    void loadRecent()
  }, [])

  // 중간에 나가기 (12/10): 쓰던 게 있으면 저장할지 묻는다. 휴대폰 뒤로 가기도 같이
  const [ask, setAsk] = useState(false)
  const dirty = !!(lemma.trim() || ko.trim() || sentence.trim())
  const leave = () => (dirty ? setAsk(true) : onExit())
  useBackGuard(leave)

  async function save() {
    const l = lemma.trim().toLowerCase()
    if (!l) return
    const now = Date.now()
    const example = sentence.trim() ? [{ en: markTarget(sentence.trim(), l), user: true }] : []
    const senses = parseSenses(ko, pos)
    // 고른 품사 줄 먼저 (12/10 K2: 표제어만으로 찾아 account 를 동사로 넣어도 account#n 에 걸리던 것)
    const existing = (await db.words.get(`${l}#${pos}`)) ?? (await db.words.where('lemma').equals(l).first())
    if (existing) {
      // 카드 없는 「아는 단어」(빠른 거르기로 뺀 것)는 배우는 중으로만 바꾸면 복습에도 새 단어에도 안 나온다 (12/14 A4) → 새 단어 맨 앞으로
      const noCards = existing.status === 'known' && (await db.cards.where('wordId').equals(existing.id).count()) === 0
      await db.words.update(existing.id, {
        priority: -now,
        // 뜻을 적었으면 직접 고친 단어로 (12/10 K2: 다음 자료 갱신 때 앱 뜻으로 덮이던 것)
        ...(ko.trim() ? { ...senses, userEdited: true } : {}),
        examples: [...example, ...existing.examples],
        ...(noCards ? { status: 'new' as const, introducedAt: undefined, decision: undefined } : { status: existing.status === 'known' ? ('learning' as const) : existing.status }),
      })
      setMsg(`「${l}」은 이미 있는 단어예요. 맨 앞으로 옮기고 문장을 더했어요.`)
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
      setMsg(`「${l}」을 넣었어요. 다음 학습에서 먼저 나와요.`)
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
          summary={lemma.trim() ? `「${lemma.trim()}」을 쓰던 중이에요.` : '쓰던 뜻이나 문장이 있어요.'}
          canSave={!!lemma.trim()}
          note={lemma.trim() ? '저장하면 다음 학습에서 먼저 나와요.' : '영어 단어를 써야 저장할 수 있어요.'}
          confirmNote="저장하지 않으면 쓴 글이 사라져요."
          onSave={() => void save().then(onExit)}
          onDiscard={onExit}
          onStay={() => setAsk(false)}
        />
      )}
      <form
        className="flex flex-col gap-3 px-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <Input lang="en" autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="영어 단어" value={lemma} onChange={(e) => setLemma(e.target.value)} className="font-word text-lg" />
        <div className="flex flex-wrap gap-2">
          {(['n', 'v', 'adj', 'adv', 'phr'] as const).map((p) => (
            <button
              type="button"
              key={p}
              onClick={() => setPos(p)}
              aria-pressed={pos === p}
              className={cn('min-h-11 rounded-md border px-3 text-sm font-semibold', pos === p ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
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
        {msg && <p className="text-sm text-success">{lines(msg)}</p>}
      </form>
      <div className="mt-6 flex flex-col gap-2 px-4 pb-8">
        <p className="text-sm font-semibold text-muted-foreground">최근 넣은 단어</p>
        {recent.length === 0 && <p className="text-sm text-muted-foreground">아직 없어요.</p>}
        {recent.map((w) => (
          <div key={w.id} className="flex items-baseline justify-between gap-3 rounded-md border bg-card px-3 py-2">
            <span lang="en" className="font-word font-semibold">{w.lemma}</span>
            <span className="truncate text-sm text-muted-foreground">{w.ko || '뜻 없음'}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
