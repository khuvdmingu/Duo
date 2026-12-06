import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { TopBar } from '@/components/TopBar'
import { db } from '@/db/db'
import { parseSenses, plainExample } from '@/data/load'
import { LEVELS, KNOWN_STABILITY_DAYS, type CardRow, type Level, type Word, type WordStatus } from '@/data/types'
import { cn } from '@/lib/utils'
import { introduceWord } from '@/srs/session'
import { isKnown } from '@/srs/progress'
import { POS_KO, PosTag, SpeakButton, WordDetail } from '@/features/study/WordDetail'
import tagDefs from '../../../data/lexicon/tags.json'

const TAGS: { key: string; ko: string }[] = [...tagDefs.topics, ...tagDefs.traits]
const TAG_KO = Object.fromEntries(TAGS.map((t) => [t.key, t.ko]))
type PosFilter = 'n' | 'v' | 'adj' | 'adv' | 'etc'
const POS_FILTERS: PosFilter[] = ['n', 'v', 'adj', 'adv', 'etc']
const MAIN_POS = ['n', 'v', 'adj', 'adv']
const SKILL_KO = { meaning: '뜻', spelling: '빈칸', listening: '듣기' } as const
const STATE_KO = ['새 카드', '배우는 중', '복습', '다시 배우는 중']
const fmtDate = (d: Date | number | null | undefined) => (d ? new Date(d).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' }) : '–')

/*
 * 단어장 (Anki 의 Browse): 찾아보기, 뜻·예문 고치기, 아는 단어로 표시, 다시 배우기, 학습에서 빼기
 */

type Filter = 'all' | 'learning' | 'known' | 'new' | 'user' | 'suspended'
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'learning', label: '배우는 중' },
  { key: 'known', label: '아는 단어' },
  { key: 'new', label: '아직 안 배움' },
  { key: 'user', label: '직접 넣음' },
  { key: 'suspended', label: '뺀 단어' },
]
const STATUS_KO: Record<WordStatus, string> = { new: '안 배움', learning: '배우는 중', known: '앎', suspended: '뺌' }
const PAGE = 80
const SKILL_ORDER = ['meaning', 'spelling', 'listening']

export function WordsScreen({ onExit }: { onExit: () => void }) {
  const [words, setWords] = useState<Word[] | null>(null)
  const [meaning, setMeaning] = useState<Map<string, CardRow>>(new Map())
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [level, setLevel] = useState<Level | null>(null)
  const [pos, setPos] = useState<PosFilter | null>(null)
  const [tag, setTag] = useState<string | null>(null)
  const [limit, setLimit] = useState(PAGE)
  const [open, setOpen] = useState<Word | null>(null)

  const load = async () => {
    setWords(await db.words.toArray())
    setMeaning(new Map((await db.cards.where('skill').equals('meaning').toArray()).map((c) => [c.wordId, c])))
  }
  useEffect(() => {
    void load()
  }, [])

  const list = useMemo(() => {
    if (!words) return []
    const t = q.trim().toLowerCase()
    return words
      .filter((w) => {
        if (level && w.level !== level) return false
        if (pos && (pos === 'etc' ? MAIN_POS.includes(w.pos) : w.pos !== pos)) return false
        if (tag && !(w.tags ?? []).includes(tag)) return false
        if (filter === 'user' && w.source !== 'user') return false
        if (filter === 'known' && !isKnown(w, meaning.get(w.id))) return false
        if (filter === 'learning' && !(w.status === 'learning' && !isKnown(w, meaning.get(w.id)))) return false
        if (filter === 'new' && w.status !== 'new') return false
        if (filter === 'suspended' && w.status !== 'suspended') return false
        if (!t) return true
        return w.lemma.toLowerCase().includes(t) || w.ko.includes(t) || (w.moreSenses ?? []).some((s) => s.ko.includes(t))
      })
      .sort((a, b) => {
        // 찾을 때는 앞이 맞는 단어 먼저, 아니면 최근에 배운 순
        if (t) return Number(!a.lemma.toLowerCase().startsWith(t)) - Number(!b.lemma.toLowerCase().startsWith(t)) || a.lemma.localeCompare(b.lemma)
        return (b.introducedAt ?? 0) - (a.introducedAt ?? 0) || a.lemma.localeCompare(b.lemma)
      })
  }, [words, meaning, q, filter, level, pos, tag])

  if (open) return <WordSheet word={open} card={meaning.get(open.id)} onClose={async () => { setOpen(null); await load() }} />

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="단어장" onBack={onExit} right={<span className="pr-3 text-sm tabular-nums text-muted-foreground">{list.length}개</span>} />
      <div className="flex flex-col gap-2 px-4 pb-2">
        <div className="relative">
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
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {FILTERS.map((f) => (
            <Chip key={f.key} on={filter === f.key} onClick={() => { setFilter(f.key); setLimit(PAGE) }}>
              {f.label}
            </Chip>
          ))}
        </div>
        <div className="flex gap-2">
          {LEVELS.map((l) => (
            <Chip key={l} on={level === l} onClick={() => setLevel(level === l ? null : l)}>
              {l}
            </Chip>
          ))}
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {POS_FILTERS.map((p) => (
            <Chip key={p} on={pos === p} onClick={() => setPos(pos === p ? null : p)}>
              {p === 'etc' ? '그 밖의 품사' : POS_KO[p]}
            </Chip>
          ))}
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {TAGS.map((t) => (
            <Chip key={t.key} on={tag === t.key} onClick={() => setTag(tag === t.key ? null : t.key)}>
              #{t.ko}
            </Chip>
          ))}
        </div>
      </div>
      {!words && <p className="p-8 text-center text-muted-foreground">불러오는 중…</p>}
      <ul className="flex flex-col px-4 pb-8">
        {list.slice(0, limit).map((w) => (
          <li key={w.id}>
            <button onClick={() => setOpen(w)} className="flex w-full items-center gap-3 border-b py-3 text-left active:bg-muted">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-word text-lg font-semibold">{w.lemma}</span>
                  <PosTag pos={w.pos} />
                  {w.level && <span className="text-xs text-muted-foreground">{w.level}</span>}
                </div>
                <p className="truncate text-sm text-muted-foreground">{w.ko || '뜻 없음'}</p>
                {(w.tags?.length || meaning.get(w.id)) && (
                  <p className="mt-1 truncate text-[11px] text-muted-foreground/80">
                    {(w.tags ?? []).slice(0, 3).map((t) => `#${TAG_KO[t] ?? t}`).join(' ')}
                    {meaning.get(w.id) && ` · 다음 복습 ${fmtDate(meaning.get(w.id)!.due)}`}
                  </p>
                )}
              </div>
              <span className={cn('shrink-0 text-xs', isKnown(w, meaning.get(w.id)) ? 'text-success' : 'text-muted-foreground')}>
                {isKnown(w, meaning.get(w.id)) ? '앎' : STATUS_KO[w.status]}
              </span>
            </button>
          </li>
        ))}
        {list.length > limit && (
          <Button variant="ghost" className="mt-2" onClick={() => setLimit(limit + PAGE)}>
            더 보기 ({list.length - limit}개 남음)
          </Button>
        )}
        {words && list.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">맞는 단어가 없습니다.</p>}
      </ul>
    </div>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn('h-8 shrink-0 rounded-full border px-3 text-sm', on ? 'border-primary bg-secondary font-semibold text-secondary-foreground' : 'text-muted-foreground')}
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
    setMsg('고쳤습니다. 단어 데이터를 다시 넣어도 이 내용은 그대로 둡니다.')
  }

  async function setStatus(kind: 'known' | 'relearn' | 'suspend' | 'unsuspend') {
    if (kind === 'known') {
      if (w.status === 'new') await introduceWord(w, { asKnown: true, checkInDays: 7, via: 'words' })
      else await db.words.update(w.id, { status: 'known', decision: { kind: 'known', at: Date.now(), via: 'words' } })
      setMsg('아는 단어로 표시했습니다. 7일 뒤 뜻 카드로 한 번 확인합니다.')
    }
    if (kind === 'relearn') {
      if (!window.confirm(`「${w.lemma}」의 복습 기록을 지우고 처음부터 다시 배울까요?`)) return
      await db.transaction('rw', db.cards, db.words, async () => {
        await db.cards.where('wordId').equals(w.id).delete()
        await db.words.update(w.id, { status: 'new', introducedAt: undefined, decision: undefined, priority: -Date.now() })
      })
      setMsg('다음 학습에서 새 단어로 먼저 나옵니다.')
    }
    if (kind === 'suspend') {
      await db.words.update(w.id, { status: 'suspended' })
      setMsg('학습과 목표 계산에서 뺐습니다.')
    }
    if (kind === 'unsuspend') {
      const hasCards = (await db.cards.where('wordId').equals(w.id).count()) > 0
      await db.words.update(w.id, { status: hasCards ? 'learning' : 'new' })
      setMsg('다시 학습에 넣었습니다.')
    }
    setW((await db.words.get(w.id)) ?? w)
  }

  const known = isKnown(w, card)
  const [cards, setCards] = useState<CardRow[]>([])
  useEffect(() => {
    void db.cards.where('wordId').equals(w.id).toArray().then((cs) => setCards(cs.sort((a, b) => SKILL_ORDER.indexOf(a.skill) - SKILL_ORDER.indexOf(b.skill))))
  }, [w.id, w.status])
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="단어" onBack={onClose} />
      <div className="flex flex-1 flex-col gap-5 px-4 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-word text-4xl font-bold">{w.lemma}</h2>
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
            <label className="text-sm font-semibold">뜻 (많이 쓰는 뜻부터, ; 로 나눔, 다른 품사는 n: v: adj: 를 앞에)</label>
            <Textarea value={senses} onChange={(e) => setSenses(e.target.value)} className="min-h-20" />
            <label className="text-sm font-semibold">예문 (단어를 [대괄호]로)</label>
            <Textarea value={ex} onChange={(e) => setEx(e.target.value)} className="font-word" />
            <label className="text-sm font-semibold">예문 해석</label>
            <Textarea value={exKo} onChange={(e) => setExKo(e.target.value)} />
            {ex && !/\[.+\]/.test(ex) && <p className="text-xs text-warning">철자 카드에 쓰려면 단어를 [대괄호]로 감싸 주세요. 예: {plainExample(ex).split(' ')[0]} …</p>}
          </div>
        )}

        <div className="rounded-md border bg-card p-3 text-sm leading-relaxed">
          <p>
            상태: <b className={known ? 'text-success' : ''}>{known ? '앎' : STATUS_KO[w.status]}</b>
            {w.userEdited && <span className="ml-2 text-xs text-muted-foreground">(직접 고침)</span>}
          </p>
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
              뜻 카드 안정도가 {KNOWN_STABILITY_DAYS}일을 넘으면 "앎"으로 셉니다. 마지막 복습 {fmtDate(card.fsrs.lastReviewAt)}
            </p>
          )}
        </div>

        {msg && <p className="text-sm text-success">{msg}</p>}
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
            <Button variant="outline" onClick={() => setEditing(true)}>
              뜻·예문 고치기
            </Button>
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
