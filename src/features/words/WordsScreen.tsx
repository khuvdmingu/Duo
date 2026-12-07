import { useEffect, useMemo, useState } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { lines } from '@/components/Lines'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { TopBar } from '@/components/TopBar'
import { db } from '@/db/db'
import { originalOf, parseSenses, plainExample } from '@/data/load'
import { askClaude, buildQuestion } from '@/lib/askClaude'
import { LEVELS, KNOWN_STABILITY_DAYS, type CardRow, type Level, type Word } from '@/data/types'
import { cn } from '@/lib/utils'
import { introduceWord } from '@/srs/session'
import { KNOW_LABEL, knowState, type KnowKey } from '@/srs/progress'
import { POS_KO, PosTag, SpeakButton, WordDetail } from '@/features/study/WordDetail'
import tagDefs from '../../../data/lexicon/tags.json'
import { fitWord } from '@/lib/fitWord'

const TAGS: { key: string; ko: string }[] = [...tagDefs.topics, ...tagDefs.traits]
const TAG_KO = Object.fromEntries(TAGS.map((t) => [t.key, t.ko]))
type PosFilter = 'n' | 'v' | 'adj' | 'adv' | 'etc'
const POS_FILTERS: PosFilter[] = ['n', 'v', 'adj', 'adv', 'etc']
const MAIN_POS = ['n', 'v', 'adj', 'adv']
const SKILL_KO = { meaning: '뜻', spelling: '빈칸', listening: '듣기', sense: '다른 뜻' } as const
const STATE_KO = ['새 카드', '배우는 중', '복습', '다시 배우는 중']
const fmtDate = (d: Date | number | null | undefined) => (d ? new Date(d).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' }) : '–')

/*
 * 단어장 (Anki 의 Browse): 찾아보기, 뜻·예문 고치기, 아는 단어로 표시, 다시 배우기, 학습에서 빼기
 */

/** 상태 거르기: 원래 앎과 배워서 익힌 단어를 나눠 본다 */
type StateFilter = 'all' | 'original' | 'learned' | 'learning' | 'retry' | 'snoozed' | 'irregular' | 'new' | 'user' | 'suspended'
const STATE_FILTERS: { key: StateFilter; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'original', label: '원래 앎' },
  { key: 'learned', label: '익힘' },
  { key: 'learning', label: '배우는 중' },
  { key: 'retry', label: '재도전' },
  { key: 'snoozed', label: '당분간 안 봄' },
  { key: 'irregular', label: '불규칙 변화' },
  { key: 'new', label: '안 배움' },
  { key: 'user', label: '직접 넣음' },
  { key: 'suspended', label: '뺀 단어' },
]
/** 재도전: 복습일(오늘 이전)을 지나친 단어 · 당분간 안 봄: 미룬 날짜가 아직 안 옴 */
const todayStart = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime()
const inState = (f: StateFilter, k: KnowKey, w: Word, due?: number) =>
  f === 'all' ||
  (f === 'retry' && due !== undefined && due < todayStart() && k !== 'suspended' && k !== 'new') ||
  (f === 'snoozed' && (w.snoozeUntil ?? 0) > Date.now()) ||
  (f === 'irregular' && !!w.irr) ||
  (f === 'original' && (k === 'original' || k === 'original-pending')) ||
  (f === 'learned' && k === 'learned') ||
  (f === 'learning' && (k === 'learning' || k === 'relearning')) ||
  (f === 'new' && k === 'new') ||
  (f === 'suspended' && k === 'suspended') ||
  (f === 'user' && w.source === 'user')

/** 상태 알약 색 */
const KNOW_TONE: Record<KnowKey, string> = {
  'original-pending': 'border border-dashed border-primary/50 text-secondary-foreground',
  original: 'bg-secondary text-secondary-foreground',
  learned: 'bg-success-soft text-success',
  learning: 'bg-warning/15 text-warning',
  relearning: 'bg-danger-soft text-danger',
  new: 'bg-muted text-muted-foreground',
  suspended: 'bg-muted text-muted-foreground line-through',
}
const KNOW_HELP: Record<KnowKey, string> = {
  'original-pending': '처음 볼 때 「알아요」로 고른 단어예요. 며칠 뒤 뜻 카드로 한 번 확인해요.',
  original: '처음부터 알던 단어예요. 확인 카드도 맞혔어요.',
  learned: '「외울게요」로 배워서 익힌 단어예요. 뜻 기억이 7일 넘게 버텼어요.',
  learning: '배우고 있는 단어예요. 뜻 기억이 7일을 넘기면 「익힘」이 돼요.',
  relearning: '「알아요」로 골랐지만 확인 카드에서 틀려서 다시 배우는 단어예요.',
  new: '아직 학습에 나오지 않은 단어예요.',
  suspended: '학습과 목표 계산에서 뺀 단어예요.',
}
const KNOW_SHORT: Record<KnowKey, string> = { ...KNOW_LABEL, 'original-pending': '원래 앎 · 확인 전', relearning: '다시 배움' }

const PAGE = 80
const SKILL_ORDER = ['meaning', 'sense', 'spelling', 'listening']

export function WordsScreen({ onExit }: { onExit: () => void }) {
  const [words, setWords] = useState<Word[] | null>(null)
  const [meaning, setMeaning] = useState<Map<string, CardRow>>(new Map())
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<StateFilter>('all')
  const [level, setLevel] = useState<Level | null>(null)
  const [pos, setPos] = useState<PosFilter | null>(null)
  const [tag, setTag] = useState<string | null>(null)
  const [limit, setLimit] = useState(PAGE)
  const [open, setOpen] = useState<Word | null>(null)
  const [sheet, setSheet] = useState(false)

  const load = async () => {
    setWords(await db.words.toArray())
    setMeaning(new Map((await db.cards.where('skill').equals('meaning').toArray()).map((c) => [c.wordId, c])))
  }
  useEffect(() => {
    void load()
  }, [])

  const states = useMemo(() => new Map((words ?? []).map((w) => [w.id, knowState(w, meaning.get(w.id))])), [words, meaning])
  const counts = useMemo(() => {
    const c: Partial<Record<StateFilter, number>> = {}
    for (const w of words ?? []) for (const f of STATE_FILTERS) if (f.key !== 'all' && inState(f.key, states.get(w.id)!, w, meaning.get(w.id)?.due)) c[f.key] = (c[f.key] ?? 0) + 1
    return c
  }, [words, states])

  const list = useMemo(() => {
    if (!words) return []
    const t = q.trim().toLowerCase()
    return words
      .filter((w) => {
        if (level && w.level !== level) return false
        if (pos && (pos === 'etc' ? MAIN_POS.includes(w.pos) : w.pos !== pos)) return false
        if (tag && !(w.tags ?? []).includes(tag)) return false
        if (!inState(filter, states.get(w.id)!, w, meaning.get(w.id)?.due)) return false
        if (!t) return true
        return w.lemma.toLowerCase().includes(t) || w.ko.includes(t) || (w.moreSenses ?? []).some((s) => s.ko.includes(t))
      })
      .sort((a, b) => {
        // 찾을 때는 앞이 맞는 단어 먼저, 아니면 최근에 배운 순
        if (t) return Number(!a.lemma.toLowerCase().startsWith(t)) - Number(!b.lemma.toLowerCase().startsWith(t)) || a.lemma.localeCompare(b.lemma)
        return (b.introducedAt ?? b.decision?.at ?? 0) - (a.introducedAt ?? a.decision?.at ?? 0) || a.lemma.localeCompare(b.lemma)
      })
  }, [words, states, q, filter, level, pos, tag])

  if (open) return <WordSheet word={open} card={meaning.get(open.id)} onClose={async () => { setOpen(null); await load() }} />

  // 고른 조건 (줄바꿈되는 칩, 눌러서 빼기)
  const active: { label: string; clear: () => void }[] = [
    ...(filter !== 'all' ? [{ label: STATE_FILTERS.find((f) => f.key === filter)!.label, clear: () => setFilter('all') }] : []),
    ...(level ? [{ label: level, clear: () => setLevel(null) }] : []),
    ...(pos ? [{ label: pos === 'etc' ? '그 밖의 품사' : POS_KO[pos], clear: () => setPos(null) }] : []),
    ...(tag ? [{ label: `#${TAG_KO[tag] ?? tag}`, clear: () => setTag(null) }] : []),
  ]

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="단어장" onBack={onExit} right={<span className="pr-3 text-sm tabular-nums text-muted-foreground">{list.length.toLocaleString()}개</span>} />
      <div className="flex flex-col gap-3 px-4 pb-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setLimit(PAGE)
              }}
              placeholder="영어 단어나 한글 뜻으로 찾기"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="pl-10"
            />
          </div>
          <Button variant="outline" className="relative shrink-0 pr-4 pl-3" onClick={() => setSheet(true)} aria-label="필터">
            <SlidersHorizontal />
            필터
            {active.length > 0 && <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">{active.length}</span>}
          </Button>
        </div>
        {active.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {active.map((a) => (
              <button key={a.label} onClick={() => { a.clear(); setLimit(PAGE) }} className="flex h-8 items-center gap-1 rounded-full bg-secondary px-3 text-sm text-secondary-foreground">
                {a.label} <X className="size-4" />
              </button>
            ))}
            <button onClick={() => { setFilter('all'); setLevel(null); setPos(null); setTag(null); setLimit(PAGE) }} className="h-8 px-2 text-sm text-muted-foreground">
              모두 지우기
            </button>
          </div>
        )}
        {words && (
          <p className="text-[13px] text-muted-foreground">
            원래 앎 <b className="text-foreground tabular-nums">{counts.original ?? 0}</b> · 익힘 <b className="text-success tabular-nums">{counts.learned ?? 0}</b> · 배우는 중{' '}
            <b className="text-warning tabular-nums">{counts.learning ?? 0}</b>
          </p>
        )}
      </div>

      {!words && <p className="p-8 text-center text-muted-foreground">불러오는 중…</p>}
      <div className="flex flex-col gap-3 px-4 pb-8">
        {list.length > 0 && (
          <ul className="overflow-hidden rounded-2xl border bg-card">
            {list.slice(0, limit).map((w) => {
              const k = states.get(w.id)!
              const m = meaning.get(w.id)
              return (
                <li key={w.id} className="border-b last:border-b-0">
                  <button onClick={() => setOpen(w)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-muted">
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <span className="font-word text-[17px] font-semibold">{w.lemma}</span>
                        <PosTag pos={w.pos} />
                        {w.level && <span className="text-xs text-muted-foreground">{w.level}</span>}
                      </div>
                      <p className="truncate text-sm text-muted-foreground">{w.ko || '뜻 없음'}</p>
                      {((w.tags?.length ?? 0) > 0 || m) && (
                        <p className="truncate text-xs text-muted-foreground/80">
                          {(w.tags ?? []).slice(0, 3).map((t) => `#${TAG_KO[t] ?? t}`).join(' ')}
                          {m && ` · 다음 복습 ${fmtDate(m.due)}`}
                        </p>
                      )}
                    </div>
                    <span className={cn('shrink-0 rounded-full px-3 py-1 text-xs font-semibold', KNOW_TONE[k])}>{KNOW_SHORT[k]}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {list.length > limit && (
          <Button variant="ghost" onClick={() => setLimit(limit + PAGE)}>
            더 보기 ({(list.length - limit).toLocaleString()}개 남음)
          </Button>
        )}
        {words && list.length === 0 && <p className="py-12 text-center text-sm text-muted-foreground">맞는 단어가 없어요.</p>}
      </div>

      {sheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px]" onClick={() => setSheet(false)}>
          <div
            role="dialog"
            aria-label="필터"
            className="sheet-in flex max-h-[85vh] w-full max-w-[440px] flex-col gap-5 overflow-y-auto rounded-t-[38px] border-t bg-card px-4 pt-6 pb-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold">필터</h2>
            <FilterGroup title="상태">
              {STATE_FILTERS.map((f) => (
                <Chip key={f.key} on={filter === f.key} onClick={() => { setFilter(f.key); setLimit(PAGE) }}>
                  {f.label}
                  {f.key !== 'all' && <span className="ml-1 tabular-nums opacity-70">{counts[f.key] ?? 0}</span>}
                </Chip>
              ))}
            </FilterGroup>
            <FilterGroup title="수준">
              {LEVELS.map((l) => (
                <Chip key={l} on={level === l} onClick={() => setLevel(level === l ? null : l)}>
                  {l}
                </Chip>
              ))}
            </FilterGroup>
            <FilterGroup title="품사">
              {POS_FILTERS.map((p) => (
                <Chip key={p} on={pos === p} onClick={() => setPos(pos === p ? null : p)}>
                  {p === 'etc' ? '그 밖의 품사' : POS_KO[p]}
                </Chip>
              ))}
            </FilterGroup>
            <FilterGroup title="주제">
              {TAGS.map((t) => (
                <Chip key={t.key} on={tag === t.key} onClick={() => setTag(tag === t.key ? null : t.key)}>
                  #{t.ko}
                </Chip>
              ))}
            </FilterGroup>
            <div className="grid grid-cols-2 gap-2">
              <Button size="lg" variant="outline" className="rounded-full" onClick={() => { setFilter('all'); setLevel(null); setPos(null); setTag(null) }}>
                초기화
              </Button>
              <Button size="lg" className="rounded-full" onClick={() => setSheet(false)}>
                {list.length.toLocaleString()}개 보기
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-muted-foreground">{title}</h3>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn('h-9 shrink-0 rounded-full border px-4 text-sm', on ? 'border-primary bg-secondary font-semibold text-secondary-foreground' : 'text-muted-foreground')}
    >
      {children}
    </button>
  )
}

/** 단어 하나: 자세히 보기 + 고치기 + 상태 바꾸기 */
function WordSheet({ word, card, onClose }: { word: Word; card?: CardRow; onClose: () => void }) {
  const [w, setW] = useState(word)
  const [editing, setEditing] = useState(false)
  const sensesText = [w.ko, ...(w.moreSenses ?? []).map((s) => (s.pos ? `${s.pos}:` : '') + s.ko)].filter(Boolean).join('; ')
  const [senses, setSenses] = useState(sensesText)
  const [ex, setEx] = useState(w.examples[0]?.en ?? '')
  const [exKo, setExKo] = useState(w.examples[0]?.ko ?? '')
  const [msg, setMsg] = useState('')

  async function save() {
    const parsed = parseSenses(senses, w.pos)
    const examples = ex.trim() ? [{ en: ex.trim(), ko: exKo.trim() || undefined }, ...w.examples.slice(1)] : w.examples.slice(1)
    const next = { ...w, ...parsed, examples, userEdited: true }
    await db.words.put(next)
    setW(next)
    setEditing(false)
    setMsg('고쳤어요. 단어 데이터를 다시 넣어도 고친 내용은 그대로 남아요.')
  }

  async function setStatus(kind: 'known' | 'relearn' | 'suspend' | 'unsuspend') {
    if (kind === 'known') {
      if (w.status === 'new') await introduceWord(w, { asKnown: true, checkInDays: 7, via: 'words' })
      else await db.words.update(w.id, { status: 'known', decision: { kind: 'known', at: Date.now(), via: 'words' } })
      setMsg('아는 단어로 표시했어요. 7일 뒤 뜻 카드로 한 번 확인해요.')
    }
    if (kind === 'relearn') {
      if (!window.confirm(`「${w.lemma}」의 복습 기록을 지우고 처음부터 다시 배울까요?`)) return
      await db.transaction('rw', db.cards, db.words, async () => {
        await db.cards.where('wordId').equals(w.id).delete()
        await db.words.update(w.id, { status: 'new', introducedAt: undefined, decision: undefined, priority: -Date.now() })
      })
      setMsg('다음 학습에서 새 단어로 먼저 나와요.')
    }
    if (kind === 'suspend') {
      await db.words.update(w.id, { status: 'suspended' })
      setMsg('학습과 목표 계산에서 뺐어요.')
    }
    if (kind === 'unsuspend') {
      const hasCards = (await db.cards.where('wordId').equals(w.id).count()) > 0
      await db.words.update(w.id, { status: hasCards ? 'learning' : 'new' })
      setMsg('다시 학습에 넣었어요.')
    }
    setW((await db.words.get(w.id)) ?? w)
  }

  /** 직접 고친 뜻·예문을 원래대로 (복습 기록은 그대로) */
  async function revert() {
    const o = await originalOf(w.id)
    if (!o) {
      setMsg('원본이 없는 단어예요 (직접 넣은 단어).')
      return
    }
    if (!window.confirm(`「${w.lemma}」의 뜻·예문을 원래대로 되돌릴까요?
고친 내용은 사라져요.`)) return
    const next = { ...w, ...o, userEdited: false }
    await db.words.put(next)
    setW(next)
    setSenses([o.ko, ...(o.moreSenses ?? []).map((s) => (s.pos ? `${s.pos}:` : '') + s.ko)].filter(Boolean).join('; '))
    setEx(o.examples[0]?.en ?? '')
    setExKo(o.examples[0]?.ko ?? '')
    setMsg('원래 뜻·예문으로 되돌렸어요.')
  }

  /** 당분간 안 보기 (말해보카 「당분간 복습하지 않기」): 열린 카드의 다음 복습만 뒤로 미룬다. 기억 기록은 그대로 */
  async function snooze(days: number, label: string) {
    const until = Date.now() + days * 86_400_000
    const cs = await db.cards.where('wordId').equals(w.id).toArray()
    await db.cards.bulkPut(cs.map((c) => (c.unlocked === 1 && c.due < until ? { ...c, due: until } : c)))
    await db.words.update(w.id, { snoozeUntil: until })
    setW({ ...w, snoozeUntil: until })
    setCards(cs.map((c) => (c.unlocked === 1 && c.due < until ? { ...c, due: until } : c)).sort((a, b) => SKILL_ORDER.indexOf(a.skill) - SKILL_ORDER.indexOf(b.skill)))
    setMsg(`${label} 동안 복습에 안 나와요. 기억 기록은 그대로예요.`)
  }

  /** 미룬 것 취소: 지금 바로 복습에 나오게 */
  async function unsnooze() {
    const now = Date.now()
    const cs = await db.cards.where('wordId').equals(w.id).toArray()
    const next = cs.map((c) => (c.unlocked === 1 && c.due > now ? { ...c, due: Math.min(c.due, new Date(c.fsrs.dueAt).getTime() || now) } : c))
    await db.cards.bulkPut(next)
    await db.words.update(w.id, { snoozeUntil: undefined })
    setW({ ...w, snoozeUntil: undefined })
    setCards(next.sort((a, b) => SKILL_ORDER.indexOf(a.skill) - SKILL_ORDER.indexOf(b.skill)))
    setMsg('다시 원래 복습 일정대로 나와요.')
  }

  const k = knowState(w, card)
  const [cards, setCards] = useState<CardRow[]>([])
  useEffect(() => {
    void db.cards.where('wordId').equals(w.id).toArray().then((cs) => setCards(cs.sort((a, b) => SKILL_ORDER.indexOf(a.skill) - SKILL_ORDER.indexOf(b.skill))))
  }, [w.id, w.status])
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="단어" onBack={onClose} />
      <div className="flex flex-1 flex-col gap-5 px-4 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-word text-4xl font-bold" style={fitWord(w.lemma, 36, 48)}>{w.lemma}</h2>
          <SpeakButton text={w.lemma} />
          {w.level && <span className="text-sm text-muted-foreground">{w.level}</span>}
        </div>
        {((w.posList?.length ?? 0) > 1 || (w.tags?.length ?? 0) > 0) && (
          <div className="-mt-2 flex flex-wrap gap-2">
            {(w.posList ?? []).slice(1).map((p) => (
              <PosTag key={p} pos={p} className="opacity-80" />
            ))}
            {(w.tags ?? []).map((t) => (
              <span key={t} className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                #{TAG_KO[t] ?? t}
              </span>
            ))}
          </div>
        )}

        {!editing ? (
          <WordDetail word={w} allExamples />
        ) : (
          <div className="flex flex-col gap-2">
            <label className="text-sm font-semibold">뜻 (자주 쓰는 뜻부터 ;로 구분, 다른 품사는 앞에 n: v: adj:)</label>
            <Textarea value={senses} onChange={(e) => setSenses(e.target.value)} className="min-h-20" />
            <label className="text-sm font-semibold">예문 (단어는 [대괄호]로 감싸기)</label>
            <Textarea value={ex} onChange={(e) => setEx(e.target.value)} className="font-word" />
            <label className="text-sm font-semibold">예문 해석</label>
            <Textarea value={exKo} onChange={(e) => setExKo(e.target.value)} />
            {ex && !/\[.+\]/.test(ex) && <p className="text-xs text-warning">{lines('빈칸 문장 카드에 쓰려면 단어를 [대괄호]로 감싸 주세요.')}<br />예: {plainExample(ex).split(' ')[0]} …</p>}
          </div>
        )}

        <div className="rounded-2xl border bg-card p-4 text-sm leading-relaxed">
          <p className="flex flex-wrap items-center gap-2">
            상태 <span className={cn('rounded-full px-3 py-1 text-xs font-semibold', KNOW_TONE[k])}>{KNOW_LABEL[k]}</span>
            {w.userEdited && (
              <>
                <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">직접 고침</span>
                <button className="text-xs font-semibold text-primary underline-offset-4 hover:underline" onClick={() => void revert()}>
                  원본으로 되돌리기
                </button>
              </>
            )}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{lines(KNOW_HELP[k])}</p>
          {cards.length > 0 && (
            <table className="mt-2 w-full text-xs tabular-nums">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="py-1 text-left font-normal">카드</th>
                  <th className="py-1 text-left font-normal">단계</th>
                  <th className="py-1 text-right font-normal">다음 복습</th>
                  <th className="py-1 text-right font-normal">안정도</th>
                  <th className="py-1 text-right font-normal">난이도</th>
                  <th className="py-1 text-right font-normal">복습·잊음</th>
                </tr>
              </thead>
              <tbody>
                {cards.map((c) => (
                  <tr key={c.id} className="border-t">
                    <td className="py-2">{SKILL_KO[c.skill]}</td>
                    <td className="py-2">{c.unlocked ? STATE_KO[c.fsrs.state] ?? '-' : '잠김'}</td>
                    <td className="py-2 text-right">{c.unlocked ? fmtDate(c.due) : '–'}</td>
                    <td className="py-2 text-right">{c.fsrs.stability ? `${c.fsrs.stability.toFixed(1)}일` : '–'}</td>
                    <td className="py-2 text-right">{c.fsrs.difficulty ? c.fsrs.difficulty.toFixed(1) : '–'}</td>
                    <td className="py-2 text-right">
                      {c.fsrs.reps}·{c.fsrs.lapses}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {card && (
            <p className="mt-1 text-xs text-muted-foreground">
              뜻 카드 안정도가 {KNOWN_STABILITY_DAYS}일을 넘으면 아는 단어로 쳐요.
              <br />
              마지막 복습 {fmtDate(card.fsrs.lastReviewAt)}
            </p>
          )}
          {cards.some((c) => c.unlocked === 1) && w.status !== 'suspended' && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {(w.snoozeUntil ?? 0) > Date.now() ? `${fmtDate(w.snoozeUntil)}까지 안 봐요 · 더 미루기` : '당분간 안 보기'}
              </span>
              {([
                [7, '1주'],
                [30, '1달'],
                [90, '3달'],
              ] as const).map(([d, label]) => (
                <button key={d} className="rounded-full border px-3 py-1 text-xs font-semibold active:bg-muted" onClick={() => void snooze(d, label)}>
                  {label}
                </button>
              ))}
              {(w.snoozeUntil ?? 0) > Date.now() && (
                <button className="rounded-full border border-primary/50 px-3 py-1 text-xs font-semibold text-primary active:bg-muted" onClick={() => void unsnooze()}>
                  다시 보기
                </button>
              )}
            </div>
          )}
        </div>

        {msg && <p className="text-sm text-success">{lines(msg)}</p>}
      </div>
      <div className="action-bar flex flex-col gap-2">
        {editing ? (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => setEditing(false)}>
              취소
            </Button>
            <Button onClick={save}>저장</Button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => setEditing(true)}>
                뜻·예문 고치기
              </Button>
              <Button
                variant="outline"
                onClick={() => void askClaude(buildQuestion(w)).then((how) => setMsg(how === 'copied' ? '질문을 복사했어요. Claude 앱에 붙여 넣어 보내 보세요.' : ''))}
              >
                Claude 에게 묻기
              </Button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Button variant="outline" size="sm" disabled={w.status === 'known' || w.status === 'suspended'} onClick={() => setStatus('known')}>
                아는 단어로
              </Button>
              <Button variant="outline" size="sm" disabled={w.status === 'new'} onClick={() => setStatus('relearn')}>
                다시 배우기
              </Button>
              {w.status === 'suspended' ? (
                <Button variant="outline" size="sm" onClick={() => setStatus('unsuspend')}>
                  다시 넣기
                </Button>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setStatus('suspend')}>
                  학습에서 빼기
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
