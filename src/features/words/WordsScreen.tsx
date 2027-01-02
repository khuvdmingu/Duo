import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Sheet } from '@/components/ui/sheet'
import { SceneArt } from '@/components/SceneArt'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { lines } from '@/components/Lines'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { TopBar } from '@/components/TopBar'
import { allLogs, allWords, db } from '@/db/db'
import { originalOf, parseSenses, plainExample } from '@/data/load'
import { editSenses, revertSenses, type SlotMap } from '@/data/senses'
import { askClaude, buildQuestion } from '@/lib/askClaude'
import { LEVELS, KNOWN_STABILITY_DAYS, type CardRow, type Level, type Word } from '@/data/types'
import { ask } from '@/lib/ask'
import { cn, plainDots } from '@/lib/utils'
import { restingSense, senseModeOf } from '@/srs/depth'
import { getSettings, introduceWord } from '@/srs/session'
import { moveSenseCards, planSenseMove } from '@/srs/senseCards'
import { snoozeWord, unsnoozeWord } from '@/srs/snooze'
import { KNOW_LABEL, knowState, type KnowKey } from '@/srs/progress'
import { POS_KO, PosTag, SpeakButton, WordDetail } from '@/features/study/WordDetail'
import tagDefs from '../../../data/lexicon/tags.json'
import { fitBox, fitWord } from '@/lib/fitWord'
import { RecallSheet, recallable } from './RecallSheet'
import { searchKey, searchRank } from './wordSearch'
import { voiceText } from '@/speech/voiceFix'

const TAGS: { key: string; ko: string }[] = [...tagDefs.topics, ...tagDefs.traits]
const TAG_KO = Object.fromEntries(TAGS.map((t) => [t.key, t.ko]))
type PosFilter = 'n' | 'v' | 'adj' | 'adv' | 'etc'
const POS_FILTERS: PosFilter[] = ['n', 'v', 'adj', 'adv', 'etc']
const MAIN_POS = ['n', 'v', 'adj', 'adv']
const SKILL_KO = { meaning: '뜻', spelling: '빈칸', listening: '듣기', sense: '다른 뜻' } as const
const STATE_KO = ['새 카드', '배우는 중', '복습', '다시 배우는 중']
/** 「1월 6일」 (12/28: 폰의 한국어 짧은 날짜가 「1. 6.」이라 숫자 두 개로만 보였다) */
const fmtDate = (d: Date | number | null | undefined) => {
  if (!d) return '–'
  const x = new Date(d)
  return `${x.getMonth() + 1}월 ${x.getDate()}일`
}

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
  new: '아직 학습에 안 나온 단어예요.',
  suspended: '학습과 목표 계산에서 뺀 단어예요.',
}
const KNOW_SHORT: Record<KnowKey, string> = { ...KNOW_LABEL, 'original-pending': '원래 앎, 확인 전', relearning: '다시 배움' }

const PAGE = 80
const SKILL_ORDER = ['meaning', 'sense', 'spelling', 'listening']

/*
 * 필터 고도화 (12/7): 무리마다 여러 개를 같이 고를 수 있다 (같은 무리 안은 「또는」, 무리끼리는 「그리고」).
 * - 틀린 횟수: 0·1·2·3·4번 이상 (답 기록에서 셈) · 틀린 곳: 뜻·빈칸(철자)·듣기 — 고르면 그 카드에서 틀린 것만 센다
 * - 중요도: 핵심(Oxford 3000) · 확장(Oxford 5000) · 먼저 외울 단어(거르기에서 모름) · 직접 넣은 단어
 * - 내게 어려운 정도: 뜻 카드의 FSRS 난이도(1~10) — 쉬움 4 아래 · 보통 · 어려움 7 이상 (배운 단어만)
 * - 정렬: 최근 배운 순 · 많이 틀린 순 · 어려운 순 · 수준 순 · 알파벳 순
 */
type MissBucket = 0 | 1 | 2 | 3 | 4
const MISS_BUCKETS: { key: MissBucket; label: string }[] = [
  { key: 0, label: '안 틀림' },
  { key: 1, label: '1번' },
  { key: 2, label: '2번' },
  { key: 3, label: '3번' },
  { key: 4, label: '4번 이상' },
]
type MissSkill = 'meaning' | 'spelling' | 'listening'
const MISS_SKILLS: { key: MissSkill; label: string }[] = [
  { key: 'meaning', label: '뜻' },
  { key: 'spelling', label: '빈칸(철자)' },
  { key: 'listening', label: '듣기' },
]
type Importance = 'core' | 'ext' | 'first' | 'mine'
const IMPORTANCE: { key: Importance; label: string }[] = [
  { key: 'core', label: '핵심 3000' },
  { key: 'ext', label: '확장 5000' },
  { key: 'first', label: '먼저 외울 단어' },
  { key: 'mine', label: '직접 넣은 단어' },
]
const isImportance = (k: Importance, w: Word) =>
  (k === 'core' && w.oxList === '3000') ||
  (k === 'ext' && w.oxList === '5000') ||
  (k === 'first' && w.screened?.ok === false && w.status === 'new') ||
  (k === 'mine' && w.source === 'user')
type Diff = 'easy' | 'mid' | 'hard'
const DIFFS: { key: Diff; label: string }[] = [
  { key: 'easy', label: '쉬움' },
  { key: 'mid', label: '보통' },
  { key: 'hard', label: '어려움' },
]
const diffOf = (c?: CardRow): Diff | null => (!c || !c.fsrs.reps ? null : c.fsrs.difficulty < 4 ? 'easy' : c.fsrs.difficulty >= 7 ? 'hard' : 'mid')
type SortKey = 'recent' | 'misses' | 'hard' | 'level' | 'abc'
const SORTS: { key: SortKey; label: string }[] = [
  { key: 'recent', label: '최근 배운 순' },
  { key: 'misses', label: '많이 틀린 순' },
  { key: 'hard', label: '어려운 순' },
  { key: 'level', label: '수준 순' },
  { key: 'abc', label: '알파벳 순' },
]
type MissCount = Record<MissSkill, number>
const toggle = <T,>(set: Set<T>, v: T) => {
  const n = new Set(set)
  if (n.has(v)) n.delete(v)
  else n.add(v)
  return n
}

export function WordsScreen({ onExit }: { onExit: () => void }) {
  const [words, setWords] = useState<Word[] | null>(null)
  const [meaning, setMeaning] = useState<Map<string, CardRow>>(new Map())
  const [missMap, setMissMap] = useState<Map<string, MissCount>>(new Map())
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<StateFilter>('all')
  const [levels, setLevels] = useState<Set<Level>>(new Set())
  const [poses, setPoses] = useState<Set<PosFilter>>(new Set())
  const [tags, setTags] = useState<Set<string>>(new Set())
  const [misses, setMisses] = useState<Set<MissBucket>>(new Set())
  const [missSkills, setMissSkills] = useState<Set<MissSkill>>(new Set())
  const [imps, setImps] = useState<Set<Importance>>(new Set())
  const [diffs, setDiffs] = useState<Set<Diff>>(new Set())
  const [sort, setSort] = useState<SortKey>('recent')
  const [limit, setLimit] = useState(PAGE)
  const [open, setOpen] = useState<Word | null>(null)
  const [sheet, setSheet] = useState(false)

  const load = async () => {
    // 셋을 다 읽은 뒤 한 번에 그린다 (12/14 U12: 차례로 그려 상태 칩과 「익힘 0 · 배우는 중 0」이 잠깐 틀리게 나왔다).
    // 답 기록은 커서로 한 줄씩 돌지 않고 한 번에 읽는다
    const [ws, cards, logs] = await Promise.all([allWords(), db.cards.where('skill').equals('meaning').toArray(), allLogs()])
    // 단어마다 어디서 몇 번 틀렸나 (다른 뜻 카드는 뜻으로 센다)
    const m = new Map<string, MissCount>()
    for (const l of logs) {
      if (l.correct) continue
      const k: MissSkill = l.skill === 'spelling' ? 'spelling' : l.skill === 'listening' ? 'listening' : 'meaning'
      const x = m.get(l.wordId) ?? { meaning: 0, spelling: 0, listening: 0 }
      x[k]++
      m.set(l.wordId, x)
    }
    setWords(ws)
    setMeaning(new Map(cards.map((c) => [c.wordId, c])))
    setMissMap(m)
  }
  useEffect(() => {
    void load()
  }, [])

  /**
   * D26: 단어 하나를 닫을 때 답 기록 전체(db.logs)를 다시 읽지 않고 그 단어와 뜻 카드만 다시 읽는다.
   * 단어 시트는 답 기록을 고치지 않으므로 missMap 은 그대로 둔다. 실패하면 예전처럼 전부 다시 읽는다
   */
  const reloadOne = async (id: string) => {
    try {
      const [w, cs] = await Promise.all([db.words.get(id), db.cards.where('wordId').equals(id).toArray()])
      const c = cs.filter((x) => x.skill === 'meaning').at(-1)
      setWords((ws) => (ws ? (w ? ws.map((x) => (x.id === id ? w : x)) : ws.filter((x) => x.id !== id)) : ws))
      setMeaning((m) => {
        const n = new Map(m)
        if (c) n.set(id, c)
        else n.delete(id)
        return n
      })
    } catch {
      await load()
    }
  }
  // D26: 단어를 열기 전 목록 스크롤 자리 (닫으면 그 자리로)
  const listY = useRef<number | null>(null)

  const missOf = (id: string) => {
    const x = missMap.get(id)
    if (!x) return 0
    return missSkills.size ? [...missSkills].reduce((s, k) => s + x[k], 0) : x.meaning + x.spelling + x.listening
  }

  const states = useMemo(() => new Map((words ?? []).map((w) => [w.id, knowState(w, meaning.get(w.id))])), [words, meaning])
  const counts = useMemo(() => {
    const c: Partial<Record<StateFilter, number>> = {}
    for (const w of words ?? []) for (const f of STATE_FILTERS) if (f.key !== 'all' && inState(f.key, states.get(w.id)!, w, meaning.get(w.id)?.due)) c[f.key] = (c[f.key] ?? 0) + 1
    return c
  }, [words, states])

  // 찾을 거리는 처음 찾을 때 한 번만 만든다 (went 로 go 를 찾는 활용형까지, 12/27)
  const searching = !!q.trim()
  const keys = useMemo(() => new Map(searching ? (words ?? []).map((w) => [w.id, searchKey(w)]) : []), [words, searching])

  const list = useMemo(() => {
    if (!words) return []
    const t = q.trim().toLowerCase()
    const rank = new Map<string, number>()
    const lv = (w: Word) => (w.level ? LEVELS.indexOf(w.level) : 99)
    return words
      .filter((w) => {
        if (levels.size && !(w.level && levels.has(w.level))) return false
        if (poses.size && ![...poses].some((p) => (p === 'etc' ? !MAIN_POS.includes(w.pos) : w.pos === p))) return false
        if (tags.size && !(w.tags ?? []).some((x) => tags.has(x))) return false
        if (!inState(filter, states.get(w.id)!, w, meaning.get(w.id)?.due)) return false
        if (imps.size && ![...imps].some((k) => isImportance(k, w))) return false
        if (diffs.size) {
          const d = diffOf(meaning.get(w.id))
          if (!d || !diffs.has(d)) return false
        }
        if (misses.size) {
          const n = Math.min(4, missOf(w.id)) as MissBucket
          if (!misses.has(n)) return false
        } else if (missSkills.size && missOf(w.id) === 0) return false // 틀린 곳만 골랐으면: 거기서 틀린 단어
        if (!t) return true
        const k = keys.get(w.id)
        const r = k ? searchRank(k, t) : null
        if (r !== null) rank.set(w.id, r)
        return r !== null
      })
      .sort((a, b) => {
        // 찾을 때는 더 꼭 맞는 단어 먼저 (wordSearch.ts)
        if (t) return rank.get(a.id)! - rank.get(b.id)! || a.lemma.localeCompare(b.lemma)
        if (sort === 'misses') return missOf(b.id) - missOf(a.id) || a.lemma.localeCompare(b.lemma)
        if (sort === 'hard') return (meaning.get(b.id)?.fsrs.difficulty ?? 0) - (meaning.get(a.id)?.fsrs.difficulty ?? 0) || a.lemma.localeCompare(b.lemma)
        if (sort === 'level') return lv(a) - lv(b) || a.lemma.localeCompare(b.lemma)
        if (sort === 'abc') return a.lemma.localeCompare(b.lemma)
        return (b.introducedAt ?? b.decision?.at ?? 0) - (a.introducedAt ?? a.decision?.at ?? 0) || a.lemma.localeCompare(b.lemma)
      })
  }, [words, keys, states, q, filter, levels, poses, tags, misses, missSkills, imps, diffs, sort, missMap]) // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    if (open || listY.current == null) return
    window.scrollTo(0, listY.current)
    listY.current = null
  }, [open])

  if (open) return <WordSheet word={open} card={meaning.get(open.id)} onClose={async () => { setOpen(null); await reloadOne(open.id) }} />

  const clearAll = () => {
    setFilter('all')
    setLevels(new Set())
    setPoses(new Set())
    setTags(new Set())
    setMisses(new Set())
    setMissSkills(new Set())
    setImps(new Set())
    setDiffs(new Set())
    setLimit(PAGE)
  }
  // 고른 조건 (줄바꿈되는 칩, 눌러서 빼기)
  const active: { key: string; label: string; clear: () => void }[] = [
    ...(filter !== 'all' ? [{ key: 'state', label: STATE_FILTERS.find((f) => f.key === filter)!.label, clear: () => setFilter('all') }] : []),
    ...[...misses].map((m) => ({ key: `miss${m}`, label: `틀림 ${MISS_BUCKETS.find((b) => b.key === m)!.label}`, clear: () => setMisses(toggle(misses, m)) })),
    ...[...missSkills].map((s) => ({ key: `ms${s}`, label: `${MISS_SKILLS.find((b) => b.key === s)!.label}에서 틀림`, clear: () => setMissSkills(toggle(missSkills, s)) })),
    ...[...imps].map((k) => ({ key: `imp${k}`, label: IMPORTANCE.find((b) => b.key === k)!.label, clear: () => setImps(toggle(imps, k)) })),
    ...[...diffs].map((k) => ({ key: `d${k}`, label: `내게 ${DIFFS.find((b) => b.key === k)!.label}`, clear: () => setDiffs(toggle(diffs, k)) })),
    ...[...levels].map((l) => ({ key: `lv${l}`, label: l, clear: () => setLevels(toggle(levels, l)) })),
    ...[...poses].map((p) => ({ key: `pos${p}`, label: p === 'etc' ? '그 밖의 품사' : POS_KO[p], clear: () => setPoses(toggle(poses, p)) })),
    ...[...tags].map((t) => ({ key: `tag${t}`, label: `#${TAG_KO[t] ?? t}`, clear: () => setTags(toggle(tags, t)) })),
  ]

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="단어장" onBack={onExit} right={<span className="pr-3 text-sm tabular-nums text-muted-foreground">{list.length.toLocaleString()}개</span>} />
      <div className="flex flex-col gap-3 px-4 pt-2 pb-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setLimit(PAGE)
              }}
              // 엔터를 누르면 자판을 내려 찾은 목록이 보이게 한다 (라디오 찾기와 같다)
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              enterKeyHint="search"
              aria-label="영어 단어나 한글 뜻으로 찾기"
              placeholder="단어나 뜻 찾기"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="pl-10"
            />
          </div>
          <Button variant="outline" className="relative shrink-0 pr-4 pl-3" onClick={() => setSheet(true)} aria-label="필터">
            <SlidersHorizontal />
            필터
            {active.length > 0 && <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-primary text-cap font-bold text-primary-foreground">{active.length}</span>}
          </Button>
        </div>
        {(active.length > 0 || sort !== 'recent') && (
          <div className="flex flex-wrap gap-2">
            {active.map((a) => (
              <button key={a.key} onClick={() => { a.clear(); setLimit(PAGE) }} className="tap-44 flex h-8 items-center gap-1 rounded-full bg-secondary px-3 text-sm text-secondary-foreground">
                {a.label} <X className="size-4" />
              </button>
            ))}
            {sort !== 'recent' && (
              <button onClick={() => setSort('recent')} className="tap-44 flex h-8 items-center gap-1 rounded-full border px-3 text-sm text-muted-foreground">
                {SORTS.find((s) => s.key === sort)!.label} <X className="size-4" />
              </button>
            )}
            {active.length > 0 && (
              <button onClick={clearAll} className="tap-44 h-8 px-2 text-sm text-muted-foreground">
                모두 지우기
              </button>
            )}
          </div>
        )}
        {words && (
          <p className="text-meta text-muted-foreground">
            <span className="whitespace-nowrap">
              원래 앎 <b className="text-foreground tabular-nums">{counts.original ?? 0}</b>
            </span>
            {', '}
            <span className="whitespace-nowrap">
              익힘 <b className="text-success tabular-nums">{counts.learned ?? 0}</b>
            </span>
            {', '}
            <span className="whitespace-nowrap">
              배우는 중 <b className="text-warning tabular-nums">{counts.learning ?? 0}</b>
            </span>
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
              const miss = missOf(w.id)
              return (
                <li key={w.id} className="border-b last:border-b-0">
                  <button
                    onClick={() => {
                      listY.current = window.scrollY
                      setOpen(w)
                    }}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-muted">
                    <div className="@container flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                        {/* 단어가 다 안 들어가면 품사가 다음 줄로 (글자를 키우면 「ab…」로 잘렸다, 12/22). 한 줄보다 긴 단어는 줄을 바꿔 끝까지 보인다 (상태 칩에 닿지 않게, 12/14 U8) */}
                        <span lang="en" className="max-w-full min-w-0 [overflow-wrap:anywhere] font-word text-lead font-semibold" style={fitBox(w.lemma, 17)}>{w.lemma}</span>
                        <span className="shrink-0">
                          <PosTag pos={w.pos} />
                        </span>
                        {w.level && <span className="shrink-0 text-xs text-muted-foreground">{w.level}</span>}
                        {miss > 0 && <span className="shrink-0 text-xs font-semibold text-danger tabular-nums">✗{miss}</span>}
                      </div>
                      <p className="truncate text-sm text-muted-foreground">{plainDots(w.ko) || '뜻 없음'}</p>
                      {((w.tags?.length ?? 0) > 0 || m) && (
                        <p className="truncate text-xs text-muted-foreground">
                          {(w.tags ?? []).slice(0, 3).map((t) => `#${TAG_KO[t] ?? t}`).join(' ')}
                          {/* 주제가 없는 단어는 쉼표로 시작하지 않게 (12/28) */}
                          {m && `${w.tags?.length ? ', ' : ''}${w.status !== 'suspended' && m.due <= Date.now() ? '오늘 복습해요' : `다음 복습 ${fmtDate(m.due)}`}`}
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
        {words && list.length === 0 && (
          <div className="flex flex-col items-center gap-3 py-12 text-center text-sm text-muted-foreground">
            <SceneArt name="notfound" />
            <p>{active.length > 0 ? lines('고른 조건에 맞는 단어가 없어요.') : '맞는 단어가 없어요.'}</p>
            {active.length > 0 && (
              <Button variant="outline" onClick={clearAll}>
                {searching ? '조건 지우고 다시 찾기' : '조건 지우기'}
              </Button>
            )}
          </div>
        )}
      </div>

      {sheet && (
        <Sheet label="필터" onClose={() => setSheet(false)} className="sheet-in flex max-h-[85vh] w-full max-w-[440px] flex-col rounded-t-sheet border-t bg-card pt-6 pb-sheet">
            {/* 고르는 칸만 스크롤, 아래 단추는 늘 보이게 (12/7: 단추가 마지막 칩을 가리던 문제) */}
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-bold">필터</h2>
              <p className="text-meta text-muted-foreground">{lines('한 묶음 안에서는 여러 개를 같이 고를 수 있어요. 묶음끼리는 모두 맞는 단어만 보여요.')}</p>
            </div>
            <FilterGroup title="정렬">
              {SORTS.map((s) => (
                <Chip key={s.key} on={sort === s.key} onClick={() => setSort(s.key)}>
                  {s.label}
                </Chip>
              ))}
            </FilterGroup>
            <FilterGroup title="상태">
              {STATE_FILTERS.map((f) => (
                <Chip key={f.key} on={filter === f.key} onClick={() => { setFilter(f.key); setLimit(PAGE) }}>
                  {f.label}
                  {f.key !== 'all' && <span className="ml-1 font-normal tabular-nums">{counts[f.key] ?? 0}</span>}
                </Chip>
              ))}
            </FilterGroup>
            <FilterGroup title="틀린 횟수">
              {MISS_BUCKETS.map((b) => (
                <Chip key={b.key} on={misses.has(b.key)} onClick={() => { setMisses(toggle(misses, b.key)); setLimit(PAGE) }}>
                  {b.label}
                </Chip>
              ))}
            </FilterGroup>
            <FilterGroup title="틀린 곳 (고르면 그 카드에서 틀린 것만 세요)">
              {MISS_SKILLS.map((b) => (
                <Chip key={b.key} on={missSkills.has(b.key)} onClick={() => { setMissSkills(toggle(missSkills, b.key)); setLimit(PAGE) }}>
                  {b.label}
                </Chip>
              ))}
            </FilterGroup>
            <FilterGroup title="중요도">
              {IMPORTANCE.map((b) => (
                <Chip key={b.key} on={imps.has(b.key)} onClick={() => { setImps(toggle(imps, b.key)); setLimit(PAGE) }}>
                  {b.label}
                </Chip>
              ))}
            </FilterGroup>
            <FilterGroup title="내게 어려운 정도 (배운 단어의 기억 난이도)">
              {DIFFS.map((b) => (
                <Chip key={b.key} on={diffs.has(b.key)} onClick={() => { setDiffs(toggle(diffs, b.key)); setLimit(PAGE) }}>
                  {b.label}
                </Chip>
              ))}
            </FilterGroup>
            <FilterGroup title="수준">
              {LEVELS.map((l) => (
                <Chip key={l} on={levels.has(l)} onClick={() => { setLevels(toggle(levels, l)); setLimit(PAGE) }}>
                  {l}
                </Chip>
              ))}
            </FilterGroup>
            <FilterGroup title="품사">
              {POS_FILTERS.map((p) => (
                <Chip key={p} on={poses.has(p)} onClick={() => { setPoses(toggle(poses, p)); setLimit(PAGE) }}>
                  {p === 'etc' ? '그 밖의 품사' : POS_KO[p]}
                </Chip>
              ))}
            </FilterGroup>
            <FilterGroup title="주제">
              {TAGS.map((t) => (
                <Chip key={t.key} on={tags.has(t.key)} onClick={() => { setTags(toggle(tags, t.key)); setLimit(PAGE) }}>
                  #{t.ko}
                </Chip>
              ))}
            </FilterGroup>
            </div>
            <div className="grid grid-cols-2 gap-2 border-t px-4 pt-3">
              <Button size="lg" variant="outline" className="rounded-full" onClick={clearAll}>
                초기화
              </Button>
              <Button size="lg" className="rounded-full" onClick={() => setSheet(false)}>
                {list.length.toLocaleString()}개 보기
              </Button>
            </div>
        </Sheet>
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
      aria-pressed={on}
      className={cn('min-h-11 shrink-0 rounded-full border px-4 text-sm', on ? 'border-primary bg-secondary font-semibold text-secondary-foreground' : 'text-muted-foreground')}
    >
      {children}
    </button>
  )
}

/** 고치는 칸에 넣는 뜻 글: 대표 뜻; 다른 뜻; n:다른 품사 뜻 */
const sensesText = (w: Word) => [w.ko, ...(w.moreSenses ?? []).map((s) => (s.pos ? `${s.pos}:` : '') + s.ko)].filter(Boolean).join('; ')

/** 단어 하나: 자세히 보기 + 고치기 + 상태 바꾸기 */
function WordSheet({ word, card, onClose }: { word: Word; card?: CardRow; onClose: () => void }) {
  const [w, setW] = useState(word)
  const [editing, setEditing] = useState(false)
  const [senses, setSenses] = useState(() => sensesText(w))
  const [ex, setEx] = useState(w.examples[0]?.en ?? '')
  const [exKo, setExKo] = useState(w.examples[0]?.ko ?? '')
  const [msg, setMsg] = useState('')

  /**
   * 뜻 목록을 바꾼 단어를 넣고 「다른 뜻」 카드도 같이 옮긴다 (12/24 V1). 따로 외우던 뜻을 지웠으면 기록이 없어지니 먼저 묻는다.
   * 결과: 그만두면 null, 넣었으면 대표 뜻이 된 「다른 뜻」 카드가 있나
   */
  async function putSenses(next: Word, to: SlotMap): Promise<{ toMain: boolean } | null> {
    const move = planSenseMove(await db.cards.where('wordId').equals(w.id).toArray(), to)
    if (move.lost.length) {
      const names = move.lost.map((c) => `「${plainDots(w.moreSenses?.[c.sense ?? -1]?.ko ?? '')}」`).join(', ')
      if (!(await ask({ title: '따로 외우던 뜻을 지울까요?', text: `${names} 뜻의 복습 기록도 같이 지워요. 다른 뜻은 그대로예요.`, yes: '지우기', danger: true }))) return null
    }
    await db.transaction('rw', db.words, db.cards, db.logs, async () => {
      // 이 창을 연 뒤에 지우거나 적은 것은 지금 저장된 대로 (12/28: 지운 외우는 법이 되살아났다)
      const cur = await db.words.get(w.id)
      if (cur) next = { ...next, aiNote: cur.aiNote, mnemonic: cur.mnemonic }
      await db.words.put(next)
      await moveSenseCards(w.id, to)
    })
    setW(next)
    // 고치는 칸도 넣은 대로: 첫 예문이 지운 뜻의 것이면 빠졌으니, 남은 글을 다음 저장에서 다른 예문 위에 덮어쓰지 않게
    setSenses(sensesText(next))
    setEx(next.examples[0]?.en ?? '')
    setExKo(next.examples[0]?.ko ?? '')
    await loadCards()
    return { toMain: move.toMain.length > 0 }
  }

  async function save() {
    const was = w.examples[0]
    const mine = { en: ex.trim(), ko: exKo.trim() || undefined }
    // 손대지 않은 예문은 그대로(뜻 번호도), 고쳐 적은 예문은 내 문장으로 표시한다
    const first = !mine.en ? [] : was && was.en === mine.en && was.ko === mine.ko ? [was] : [{ ...was, ...mine, user: true }]
    const app = await originalOf(w.id).catch(() => null)
    const { word: next, to } = editSenses({ ...w, examples: [...first, ...w.examples.slice(1)] }, parseSenses(senses, w.pos), app ?? undefined)
    const done = await putSenses(next, to)
    if (!done) return
    setEditing(false)
    setMsg(`고쳤어요. 단어 데이터를 다시 넣어도 고친 내용은 그대로 남아요.${done.toMain ? ' 따로 외우던 뜻이 대표 뜻이 되어서, 이제 뜻 카드로 물어요.' : ''}`)
  }

  async function setStatus(kind: 'known' | 'relearn' | 'suspend' | 'unsuspend') {
    if (kind === 'known') {
      if (w.status === 'new') await introduceWord(w, { asKnown: true, checkInDays: 7, via: 'words' })
      else await db.words.update(w.id, { status: 'known', decision: { kind: 'known', at: Date.now(), via: 'words' } })
      // 배우던 단어는 확인 카드를 새로 만들지 않고 지금 카드 그대로 복습한다 → 「7일 뒤 확인」은 새 단어일 때만 (Duet T10)
      setMsg(w.status === 'new' ? '아는 단어로 표시했어요. 7일 뒤 뜻 카드로 한 번 확인해요.' : '아는 단어로 표시했어요. 복습은 지금 일정대로 이어져요.')
    }
    if (kind === 'relearn') {
      if (!(await ask({ title: `「${w.lemma}」, 처음부터 다시 배울까요?`, text: '지금까지의 복습 기록을 지우고 새 단어로 돌려요.', yes: '다시 배우기', danger: true }))) return
      await db.transaction('rw', db.cards, db.words, async () => {
        await db.cards.where('wordId').equals(w.id).delete()
        // 「다른 품사 한 번 묻기」 기록도 지운다: 모른다고 답해 만든 카드가 위에서 같이 지워지는데, 물었다는 표시만 남으면 그 뜻은 다시 묻지도 않는다 (12/24 QA)
        await db.words.update(w.id, { status: 'new', introducedAt: undefined, decision: undefined, posAsk: undefined, priority: -Date.now() })
      })
      setMsg('다음 학습에서 새 단어로 먼저 나와요.')
    }
    if (kind === 'suspend') {
      // 뺄 때 상태를 남긴다 (Duet T3: 다시 넣으면 「알아요」 단어가 배우는 중(확인에서 틀림)이나 새 단어가 되었다)
      await db.words.update(w.id, { status: 'suspended', ...(w.status !== 'suspended' ? { suspendedFrom: w.status } : {}) })
      setMsg('학습과 목표 계산에서 뺐어요.')
    }
    if (kind === 'unsuspend') {
      const hasCards = (await db.cards.where('wordId').equals(w.id).count()) > 0
      // 뺄 때의 상태로 (Duet T3). 예전에 뺀 단어(기록 없음)나 카드가 없어 그 상태로 못 돌아가면 예전 규칙
      const from = w.suspendedFrom
      // 「원래 앎」은 카드 없이도 그대로(빠른 거르기로 뺀 단어), 배우는 중인데 카드가 없으면 새 단어로
      const back = from && (from !== 'learning' || hasCards) ? from : hasCards ? 'learning' : 'new'
      await db.words.update(w.id, { status: back, suspendedFrom: undefined })
      setMsg('다시 학습에 넣었어요.')
    }
    setW((await db.words.get(w.id)) ?? w)
  }

  /** 직접 고친 뜻·예문을 원래대로 (복습 기록은 그대로) */
  async function revert() {
    const o = await originalOf(w.id)
    if (!o) {
      setMsg('직접 넣은 단어라 원본이 없어요.')
      return
    }
    if (!(await ask({ title: `「${w.lemma}」, 원래대로 되돌릴까요?`, text: '직접 고친 뜻과 예문이 사라져요. 복습 기록은 그대로예요.', yes: '되돌리기', danger: true }))) return
    const { word: next, to } = revertSenses(w, o)
    if (!(await putSenses(next, to))) return
    setMsg('원래 뜻, 예문으로 되돌렸어요.')
  }

  /** 당분간 안 보기 (말해보카 「당분간 복습하지 않기」): 열린 카드의 다음 복습만 뒤로 미룬다. 기억 기록은 그대로 */
  async function snooze(days: number, label: string) {
    const until = Date.now() + days * 86_400_000
    const cs = await snoozeWord(w.id, until)
    setW({ ...w, snoozeUntil: until })
    setCards(cs.sort((a, b) => SKILL_ORDER.indexOf(a.skill) - SKILL_ORDER.indexOf(b.skill)))
    setMsg(`${label} 동안 복습에 안 나와요. 기억 기록은 그대로예요.`)
  }

  /** 미룬 것 취소: 지금 바로 복습에 나오게 */
  async function unsnooze() {
    const next = await unsnoozeWord(w.id)
    setW({ ...w, snoozeUntil: undefined })
    setCards(next.sort((a, b) => SKILL_ORDER.indexOf(a.skill) - SKILL_ORDER.indexOf(b.skill)))
    setMsg('다시 원래 복습 일정대로 나와요.')
  }

  const k = knowState(w, card)
  // 뜻 목록에 이미 표가 붙는 품사는 뺀다: 윗줄과 뜻 옆에 같은 품사가 두 번 보였다 (12/23)
  const restPos = (w.posList ?? []).slice(1).filter((p) => p !== w.pos && !w.moreSenses?.some((s) => s.pos === p))
  const [cards, setCards] = useState<CardRow[]>([])
  const [recall, setRecall] = useState(false)
  // 나머지 뜻을 배우기 전에 쉬는 「다른 뜻」 카드 (1/2: 나오지 않는데 다음 복습이 늘 「오늘」로 보였다)
  const [rest, setRest] = useState<{ ids: ReadonlySet<string>; off: boolean }>({ ids: new Set(), off: false })
  const loadCards = async () => {
    const cs = (await db.cards.where('wordId').equals(w.id).toArray()).sort((a, b) => SKILL_ORDER.indexOf(a.skill) - SKILL_ORDER.indexOf(b.skill))
    if (cs.some((c) => c.skill === 'sense')) {
      const s = await getSettings()
      const resting = await restingSense(s)
      setRest({ ids: new Set(cs.filter((c) => resting(c, w)).map((c) => c.id)), off: senseModeOf(s) === 'off' })
    }
    setCards(cs)
  }
  useEffect(() => {
    void loadCards()
  }, [w.id, w.status]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="단어" onBack={onClose} />
      <div className="flex flex-1 flex-col gap-5 px-4 pt-2 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 lang="en" className="font-word text-4xl font-bold" style={fitWord(w.lemma, 36, 48)}>{w.lemma}</h2>
          <SpeakButton text={voiceText(w)} />
          {w.level && <span className="text-sm text-muted-foreground">{w.level}</span>}
        </div>
        {(restPos.length > 0 || (w.tags?.length ?? 0) > 0) && (
          <div className="-mt-2 flex flex-wrap gap-2">
            {restPos.map((p) => (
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
            <label htmlFor="edit-senses" className="text-sm font-semibold">뜻 (자주 쓰는 뜻부터 ;로 구분, 다른 품사는 앞에 n: v: adj:)</label>
            <Textarea id="edit-senses" value={senses} onChange={(e) => setSenses(e.target.value)} className="min-h-20" />
            <label htmlFor="edit-ex" className="text-sm font-semibold">예문 (단어는 [대괄호]로 감싸기)</label>
            <Textarea id="edit-ex" lang="en" value={ex} onChange={(e) => setEx(e.target.value)} className="font-word" />
            <label htmlFor="edit-exko" className="text-sm font-semibold">예문 해석</label>
            <Textarea id="edit-exko" value={exKo} onChange={(e) => setExKo(e.target.value)} />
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
                  <th className="py-1 text-right font-normal">복습, 잊음</th>
                </tr>
              </thead>
              <tbody>
                {cards.map((c) => (
                  <tr key={c.id} className="border-t">
                    <td className="py-2">{SKILL_KO[c.skill]}</td>
                    <td className="py-2">{c.unlocked ? STATE_KO[c.fsrs.state] ?? '-' : '잠김'}</td>
                    <td className="py-2 text-right">{!c.unlocked ? '–' : rest.ids.has(c.id) ? '쉬는 중' : w.status !== 'suspended' && c.due <= Date.now() ? '오늘' : fmtDate(c.due)}</td>
                    <td className="py-2 text-right">{c.fsrs.stability ? `${c.fsrs.stability.toFixed(1)}일` : '–'}</td>
                    <td className="py-2 text-right">{c.fsrs.difficulty ? c.fsrs.difficulty.toFixed(1) : '–'}</td>
                    <td className="py-2 text-right">
                      {c.fsrs.reps}, {c.fsrs.lapses}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {cards.some((c) => rest.ids.has(c.id)) && (
            <p className="mt-1 text-xs text-muted-foreground">
              {lines(rest.off ? '쉬는 중인 카드는 설정에서 「나머지 뜻 물어보기」를 켜면 나와요.' : '쉬는 중인 카드는 목표 진도를 채운 뒤에 나와요.')}
            </p>
          )}
          {card && (
            <p className="mt-1 text-xs text-muted-foreground">
              뜻 카드 안정도가 {KNOWN_STABILITY_DAYS}일을 넘으면 아는 단어로 쳐요.
              <br />
              마지막 복습 {fmtDate(card.fsrs.lastReviewAt)}
            </p>
          )}
          {recallable(cards).length > 0 && (
            <Button variant="outline" size="sm" className="mt-2 rounded-full font-medium" onClick={() => setRecall(true)}>
              떠올릴 확률 보기
            </Button>
          )}
          {cards.some((c) => c.unlocked === 1) && w.status !== 'suspended' && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {(w.snoozeUntil ?? 0) > Date.now() ? `${fmtDate(w.snoozeUntil)}까지 안 봐요, 다시 정하기` : '당분간 안 보기'}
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
      {recall && <RecallSheet lemma={w.lemma} cards={cards} resting={rest.ids} onClose={() => setRecall(false)} />}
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
                뜻, 예문 고치기
              </Button>
              <Button
                variant="outline"
                onClick={() => void askClaude(buildQuestion(w)).then((how) => setMsg(how === 'copied' ? '질문을 복사했어요. Claude 앱에 붙여 넣어 보내세요.' : ''))}
              >
                Claude에게 묻기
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
