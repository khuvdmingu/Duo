import { useEffect, useMemo, useRef, useState } from 'react'
import { SCENE_PERFECT, SceneArt } from '@/components/SceneArt'
import { announce } from '@/lib/announce'
import { ArrowDownUp, ClipboardPaste, MessageCircleQuestion, Volume2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TopBar } from '@/components/TopBar'
import { Emoji } from '@/components/Emoji'
import { LeaveSheet, useBackGuard } from '@/components/LeaveSheet'
import { lines, stick } from '@/components/Lines'
import { db, getKV, setKV } from '@/db/db'
import type { Word } from '@/data/types'
import { exampleAt, PosTag, WordDetail } from '@/features/study/WordDetail'
import { askClaude } from '@/lib/askClaude'
import { ASKED_KEY, HABIT_KEY, buildNotesQuestion, pickForNotes, type AiHabit } from '@/lib/aiNotes'
import { AiNotesSheet } from './AiNotesSheet'
import { markTyped, spellAdvice } from '@/lib/spellDiff'
import { EndBar } from '@/components/beat/EndBar'
import { RoundEnd } from '@/components/beat/RoundEnd'
import { beatOn } from '@/components/beat/cue'
import { cn, plainDots } from '@/lib/utils'
import { acceptAlts } from '@/lib/wordForms'
import { isMuted } from '@/lib/sfx'
import { speaker } from '@/speech/tts'
import { voiceText } from '@/speech/voiceFix'
import { SPELL_KIND, answerOf, recentMistakes, spellPatterns, viewMistakes, type MissFilter, type MissSkill, type MissSort, type MistakeRow, type SpellKind, type WordMiss } from '@/srs/mistakes'
import { acceptTyped, normalize } from '@/srs/grading'
import { tipsFor, type Tip } from '@/srs/tips'
import { WRONG_NOTE, wrongKind } from '@/srs/wrongNote'

/*
 * 오답노트 (12/10 사용자 요청)
 * - 최근(오늘 · 7일 · 30일 · 전체) 틀린 단어를 뜻 · 철자 · 듣기로 모아 본다. 철자 · 듣기는 내가 쓴 답과 정답을 틀린 글자만 색칠해 나란히
 * - 「내 철자 실수 유형」: 겹글자 · 끝부분 · 소리 안 나는 글자 … 로 묶어 많은 순 (DET 는 빈칸 · 받아쓰기로 철자를 많이 본다)
 * - 단어를 누르면 뜻 · 예문과 외우는 방법(메모)을 바로 적을 수 있다
 * - 12/10: 헷갈린 뜻(4지선다 확인 · 비슷한 뜻에서 고른 다른 뜻)과 「외우는 팁」(A1 · A2 는 빼고, srs/tips.ts)
 * - 「틀린 것만 다시 풀기」: 채점 없는 연습. 복습 날짜 · 기록은 건드리지 않는다 (일찍 몰아 풀면 오래 남는 효과가 작고 날짜가 흐트러져서)
 * - 12/13 (사용자: 많이 틀린 걸 모아 보기): 단어마다 한 줄로 묶고(기술별 횟수는 오른쪽), 「2번 · 3번 이상」 · 「고친 단어 빼기」 필터,
 *   정렬(많이 · 여러 날 · 최근), 철자 실수 유형을 누르면 그 실수만, 「고쳤어요」 = 틀린 다음 날부터 힌트 없이 다시 맞힘,
 *   지금 목록으로 Claude 에게 외우는 법 묻기. 기간 · 필터 · 정렬은 다음에 열 때도 그대로 (kv 「mistakesView」)
 */

const RANGES = [
  { days: 1, label: '오늘' },
  { days: 7, label: '7일' },
  { days: 30, label: '30일' },
  { days: 0, label: '전체' },
] as const
const SKILLS: { key: MissSkill; label: string; emoji: string }[] = [
  { key: 'spelling', label: '철자', emoji: 'memo' },
  { key: 'listening', label: '듣기', emoji: 'headphone' },
  { key: 'meaning', label: '뜻', emoji: 'brain' },
]
const MINS = [
  { min: 1, label: '모두' },
  { min: 2, label: '2번 이상' },
  { min: 3, label: '3번 이상' },
]
const SORTS: { key: MissSort; label: string }[] = [
  { key: 'most', label: '많이 틀린 순' },
  { key: 'days', label: '여러 날 틀린 순' },
  { key: 'recent', label: '최근 틀린 순' },
]
type View = { days: number; min: number; hideFixed: boolean; sort: MissSort }
const VIEW0: View = { days: 7, min: 1, hideFixed: false, sort: 'most' }
const VIEW_KEY = 'mistakesView'
const skillLabel = (k: MissSkill) => SKILLS.find((s) => s.key === k)!.label
const md = (at: number) => `${new Date(at).getMonth() + 1}월 ${new Date(at).getDate()}일`

/** days: 학습 끝 화면에서 「오늘 틀린 단어」로 열 때 1. 없으면 지난번 기간 */
export function MistakesScreen({ onExit, days: fixedDays }: { onExit: () => void; days?: number }) {
  const [view, setView] = useState<View | null>(null)
  const [rows, setRows] = useState<MistakeRow[] | null>(null)
  const [skill, setSkill] = useState<MissSkill | 'all'>('all')
  const [kind, setKind] = useState<SpellKind | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  /** 한 번에 그리는 줄 수 (12/14 U11): 「전체」 기간이면 틀린 단어를 전부 그려 여는 데 오래 걸렸다 → 40개씩 */
  const [limit, setLimit] = useState(40)
  const [practice, setPractice] = useState<MistakeRow[] | null>(null)
  const [asked, setAsked] = useState('')
  // Claude 에게 받은 외우는 법 (12/22, lib/aiNotes.ts): 받은 답 넣는 창, 받은 답에 든 「내 실수 버릇」
  const [importing, setImporting] = useState(false)
  const [habit, setHabit] = useState<AiHabit | null>(null)
  useEffect(() => void getKV<AiHabit | null>(HABIT_KEY, null).then(setHabit), [importing])
  // 헷갈린 짝 · 고른 다른 뜻의 단어 뜻 (팁에서 두 뜻을 나란히 보여 줄 때)
  const [koMap, setKoMap] = useState<Map<string, string>>(new Map())

  useEffect(() => {
    void getKV<Partial<View>>(VIEW_KEY, {}).then((v) => setView({ ...VIEW0, ...v, ...(fixedDays !== undefined ? { days: fixedDays } : {}) }))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  /** 바꾼 것만 남긴다 (「오늘」로 연 화면에서 정렬만 바꿔도 다음 기본 기간은 그대로) */
  const change = (p: Partial<View>) => {
    setView((v) => ({ ...(v ?? VIEW0), ...p }))
    void getKV<Partial<View>>(VIEW_KEY, {}).then((s) => setKV(VIEW_KEY, { ...s, ...p }))
  }
  // 기간 칩을 빨리 바꾸면 늦게 끝난 앞 기간 결과가 덮지 않게 (12/20 D23)
  const loadSeq = useRef(0)
  const load = () => {
    if (!view) return
    const my = ++loadSeq.current
    void recentMistakes(view.days).then(async (rs) => {
      if (my !== loadSeq.current) return
      setRows(rs)
      const lemmas = [...new Set(rs.flatMap((r) => [...r.confusedWith, ...r.mixed.map((m) => m.lemma ?? '')]).filter(Boolean))]
      if (!lemmas.length) return
      const ko = new Map((await db.words.where('lemma').anyOf(lemmas).toArray()).map((w) => [w.lemma, w.ko] as const))
      if (my === loadSeq.current) setKoMap(ko)
    })
  }
  useEffect(load, [view?.days]) // eslint-disable-line react-hooks/exhaustive-deps

  const tipsOf = (r: MistakeRow): Tip[] => tipsFor(r.word, { skill: r.skill, typed: r.typed, answers: r.answers, confusedWith: r.confusedWith, mixed: r.mixed, koOf: (l) => koMap.get(l) })
  /** 단어 하나에 기술이 여럿이면 쓴 답 · 헷갈린 짝 · 뜻을 합쳐 팁을 만든다 */
  const tipsOfG = (g: WordMiss): Tip[] =>
    tipsFor(g.word, {
      skill: g.rows[0].skill,
      typed: g.rows.flatMap((r) => r.typed),
      answers: Object.assign({}, ...g.rows.map((r) => r.answers)),
      confusedWith: g.rows.flatMap((r) => r.confusedWith),
      mixed: g.rows.flatMap((r) => r.mixed),
      koOf: (l) => koMap.get(l),
    })

  const filter: MissFilter = { skill, kind, min: view?.min ?? 1, hideFixed: view?.hideFixed ?? false, sort: view?.sort ?? 'most' }
  const groups = useMemo(() => (rows ? viewMistakes(rows, filter) : []), [rows, skill, kind, view]) // eslint-disable-line react-hooks/exhaustive-deps
  const countMin = (min: number) => (rows ? viewMistakes(rows, { ...filter, min }).length : 0)
  const fixedHere = rows ? viewMistakes(rows, { ...filter, hideFixed: false }).filter((g) => g.fixed).length : 0
  const patterns = useMemo(() => (rows ? spellPatterns(skill === 'all' ? rows : rows.filter((r) => r.skill === skill)) : []), [rows, skill])
  const count = (k: MissSkill) => (rows ?? []).filter((r) => r.skill === k).length
  const filtered = view !== null && (view.min > 1 || view.hideFixed || kind !== null || skill !== 'all')
  // Claude 에게 물을 단어: 자꾸 틀리는 단어(안 고쳤고 3번 넘게 또는 이틀 넘게 틀림, 요령을 받은 뒤로 안 틀린 단어는 뺌). 없으면 안 고친 위 10개
  const pick = useMemo(() => pickForNotes(groups), [groups])
  const toAsk = pick.picked.length ? pick.picked : groups.filter((g) => !g.fixed).slice(0, 10)
  const askLeft = pick.total

  if (practice) return <Practice rows={practice} tipsOf={tipsOf} onExit={() => setPractice(null)} />

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="오답노트" onBack={onExit} />
      {importing && <AiNotesSheet onClose={() => setImporting(false)} onSaved={load} />}
      <div className="flex flex-1 flex-col gap-4 px-4 pt-2 pb-4">
        <div className="flex flex-wrap gap-2">
          {RANGES.map((r) => (
            <button
              key={r.days}
              onClick={() => change({ days: r.days })}
              aria-pressed={view?.days === r.days}
              className={cn('min-h-11 rounded-full border px-4 text-sm font-semibold', view?.days === r.days ? 'border-primary bg-secondary text-secondary-foreground' : 'bg-card text-muted-foreground')}
            >
              {r.label}
            </button>
          ))}
        </div>

        {rows === null || view === null ? (
          <p className="py-8 text-center text-muted-foreground">모으는 중…</p>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <SceneArt name={SCENE_PERFECT} />
            <p className="text-body font-semibold">{view.days === 1 ? '오늘은 틀린 단어가 없어요' : view.days === 0 ? '아직 틀린 단어가 없어요' : `최근 ${view.days}일 동안 틀린 단어가 없어요`}</p>
            <p className="text-sm text-muted-foreground">공부하다 틀린 단어가 여기 모여요.</p>
          </div>
        ) : (
          <>
            {habit && (
              <p className="rounded-md bg-secondary px-3 py-2 text-note leading-6">
                <span className="font-semibold">Claude가 본 내 실수 버릇</span>
                <br />
                {habit.text}
              </p>
            )}
            <div className="grid grid-cols-3 gap-2">
              {SKILLS.map((s) => (
                <button
                  key={s.key}
                  onClick={() => setSkill(skill === s.key ? 'all' : s.key)}
                  aria-pressed={skill === s.key}
                  className={cn('flex flex-col items-center gap-0.5 rounded-lg border bg-card py-3', skill === s.key && 'border-primary bg-secondary')}
                >
                  <Emoji name={s.emoji} className="size-7" />
                  <span className="text-xl font-bold tabular-nums">{count(s.key)}</span>
                  <span className="text-cap text-muted-foreground">{s.label}</span>
                </button>
              ))}
            </div>

            {/* 많이 틀린 것만 · 고친 단어 빼기 (12/13). 숫자는 그 조건에서 남는 단어 수 */}
            {/* 칩은 36px 로 보이고 누르는 자리만 44px (tap-44). 옆으로 미는 줄이 위아래를 자르지 않게 4px 씩 안쪽 여백을 둔다 (12/27) */}
            <div className="-mx-4 -my-1 flex gap-2 overflow-x-auto px-4 py-1" style={{ scrollbarWidth: 'none' }}>
              {MINS.map((m) => (
                <Chip key={m.min} on={view.min === m.min} onClick={() => change({ min: m.min })}>
                  {m.label} <span className="font-normal tabular-nums">{countMin(m.min)}</span>
                </Chip>
              ))}
              <Chip on={view.hideFixed} onClick={() => change({ hideFixed: !view.hideFixed })}>
                {view.hideFixed ? '✓ ' : ''}고친 단어 빼기{fixedHere > 0 && <span className="font-normal tabular-nums"> {fixedHere}</span>}
              </Chip>
            </div>

            {patterns.length > 0 && skill !== 'meaning' && (
              <div className="flex flex-col gap-2 rounded-lg border bg-card px-4 py-4">
                <span className="font-semibold">✍️ 내 철자 실수 유형</span>
                <span className="-mt-1 text-cap text-muted-foreground">누르면 그 실수가 있는 단어만 모아 봐요</span>
                {patterns.slice(0, 4).map((p, k) => (
                  <button
                    key={p.kind}
                    onClick={() => setKind(kind === p.kind ? null : p.kind)}
                    aria-pressed={kind === p.kind}
                    className={cn('-mx-2 flex flex-col gap-1.5 rounded-lg px-2 py-2 text-left active:bg-muted', kind === p.kind && 'bg-secondary ring-1 ring-primary')}
                  >
                    <span className="flex w-full items-baseline justify-between gap-2">
                      <span className="text-note font-semibold">
                        {k === 0 && patterns.length > 1 && p.n > 1 ? '👉 ' : ''}
                        {SPELL_KIND[p.kind].label}
                      </span>
                      <span className="text-meta tabular-nums text-muted-foreground">{p.n}번</span>
                    </span>
                    <span className="flex flex-wrap gap-x-3 gap-y-1">
                      {p.examples.map((e, i) => (
                        <span lang="en" key={i} className="font-word text-note">
                          <Diff typed={e.typed} answer={e.answer} /> <span className="text-muted-foreground">→</span> <Fix typed={e.typed} answer={e.answer} />
                        </span>
                      ))}
                    </span>
                    <span className="text-cap leading-5 text-muted-foreground">{stick(SPELL_KIND[p.kind].tip)}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-meta text-muted-foreground">
                  {skill === 'all' ? '' : `${skillLabel(skill)}에서 `}틀린 단어 {groups.length}개
                </span>
                <button
                  onClick={() => change({ sort: SORTS[(SORTS.findIndex((s) => s.key === view.sort) + 1) % SORTS.length].key })}
                  className="tap-44 flex h-8 items-center gap-1 rounded-full px-2 text-meta font-semibold text-muted-foreground active:bg-muted"
                  aria-label={`정렬: ${SORTS.find((s) => s.key === view.sort)!.label}, 누르면 바꾸기`} // Duet U15: 지금 정렬을 가렸다
                >
                  <ArrowDownUp className="size-3.5" />
                  {SORTS.find((s) => s.key === view.sort)!.label}
                </button>
              </div>
              {kind && (
                <button onClick={() => setKind(null)} className="tap-44 flex h-8 items-center gap-1 self-start rounded-full border border-primary bg-secondary px-3 text-meta font-semibold">
                  ✍️ {SPELL_KIND[kind].label} <X className="size-3.5" />
                </button>
              )}
              {groups.length === 0 && (
                <div className="flex flex-col items-center gap-3 py-8 text-center">
                  <p className="text-body font-semibold">이 조건에 맞는 단어가 없어요</p>
                  {filtered && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setSkill('all')
                        setKind(null)
                        change({ min: 1, hideFixed: false })
                      }}
                    >
                      필터 풀기
                    </Button>
                  )}
                </div>
              )}
              {groups.slice(0, limit).map((g) => {
                const key = g.word.id
                const typedRow = g.rows.find((r) => r.typed.length > 0)
                const confused = [...new Set(g.rows.flatMap((r) => r.confusedWith))]
                const mixed = g.rows.flatMap((r) => r.mixed)
                const tip = tipsOfG(g).find((t) => t.kind !== 'mix')
                return (
                  <div key={key} className="rounded-lg border bg-card">
                    <button onClick={() => setOpen(open === key ? null : key)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span lang="en" className={cn('max-w-full [overflow-wrap:anywhere] font-word text-lead font-bold', g.fixed && 'text-muted-foreground')}>{g.word.lemma}</span>
                          {/* 펼치면 아래 상세에 품사와 뜻이 나오니 여기서는 뺀다 (12/23) */}
                          {open !== key && <PosTag pos={g.word.pos} />}
                        </span>
                        {open !== key && <span className="truncate text-meta text-muted-foreground">{plainDots(g.word.ko)}</span>}
                        {typedRow && (
                          <span lang="en" className="font-word text-note">
                            내 답 <Diff typed={typedRow.typed[0]} answer={answerOf(typedRow, typedRow.typed[0])} />
                            {/* 개수는 내 답에 붙인다: 정답 뒤에 두면 정답이 여럿처럼 읽히고, 「외 2」만 다음 줄로 떨어졌다 (12/27) */}
                            {typedRow.typed.length > 1 && <span lang="ko" className="text-muted-foreground">{`\u00a0외\u00a0${typedRow.typed.length - 1}개`}</span>}
                            {answerOf(typedRow, typedRow.typed[0]) !== g.word.lemma && <span className="text-muted-foreground">{` →\u00a0${answerOf(typedRow, typedRow.typed[0])}`}</span>}
                          </span>
                        )}
                        {confused.length > 0 && <span className="text-meta text-muted-foreground">헷갈린 짝: {confused.join(', ')}</span>}
                        {mixed.length > 0 && (
                          <span className="text-meta">
                            헷갈린 뜻: {mixed.map((m) => `「${m.ko.split(/[;,]/)[0]}」${m.lemma ? `(${m.lemma})` : ''}`).join(', ')}
                          </span>
                        )}
                        {/* 접힌 줄엔 팁 한 줄 (헷갈린 뜻은 바로 위 줄에 있으니 그 대비는 빼고) */}
                        {open !== key && tip && <span className="line-clamp-2 text-cap leading-5 text-primary">💡 {tip.text.split('\n')[0]}</span>}
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-0.5">
                        <span className={cn('rounded-full px-2 py-0.5 text-cap font-semibold tabular-nums', g.fixed ? 'bg-muted text-muted-foreground' : 'bg-danger-soft text-danger')}>{g.n}번</span>
                        {g.fixed ? (
                          <span className="text-cap font-semibold text-success">✓ 고쳤어요</span>
                        ) : (
                          g.days > 1 && <span className="text-cap text-warning tabular-nums">{g.days}일 틀림</span>
                        )}
                        <span className="text-cap text-muted-foreground tabular-nums">{g.rows.length > 1 ? g.rows.map((r) => `${skillLabel(r.skill)} ${r.n}`).join(', ') : skillLabel(g.rows[0].skill)}</span>
                      </span>
                    </button>
                    {open === key && (
                      <div className={cn('flex flex-col gap-3 border-t px-4 py-3', beatOn() && 'bt-open')}>
                        <span className={cn('text-meta', g.fixed ? 'text-success' : 'text-muted-foreground')}>
                          {g.fixed
                            ? `✓ ${md(Math.max(...g.rows.map((r) => r.fixedAt ?? 0)))}에 다시 맞혔어요`
                            : `${g.days > 1 ? `${g.days}일에 걸쳐 ${g.n}번 틀렸어요` : `${g.n}번 틀렸어요`}, 마지막 ${md(g.last)}`}
                        </span>
                        {/* 펼치면 아래 단어 상세에 비슷한 말 · 반대말이 있으니 팁에서는 뺀다 */}
                        {tipsOfG(g).some((t) => t.kind !== 'syn') && (
                          <div className="flex flex-col gap-1.5 rounded-lg bg-secondary/50 px-3 py-2.5">
                            <span className="text-meta font-semibold">💡 외우는 팁</span>
                            {tipsOfG(g).filter((t) => t.kind !== 'syn').map((t, k) => (
                              <span key={k} className="text-meta leading-5">
                                {t.text}
                              </span>
                            ))}
                          </div>
                        )}
                        <WordDetail word={g.word} />
                        <MemoBox word={g.word} onSaved={load} />
                      </div>
                    )}
                  </div>
                )
              })}
              {groups.length > limit && (
                <Button variant="outline" onClick={() => setLimit((x) => x + 40)}>
                  더 보기 ({groups.length - limit}개 남음)
                </Button>
              )}
              {/* 자꾸 틀리는 단어를 답 양식과 함께 Claude 에게 묻고, 받은 답을 넣으면 카드에 나온다 (12/22, lib/aiNotes.ts).
                  자꾸 틀리는 단어가 아직 없으면 지금 목록에서 안 고친 위 10개 */}
              {/* 「받은 답 넣기」는 물을 단어가 없어도 둔다 (12/24 QA M5: 물어본 뒤 「고쳤어요」를 누르거나 거르기를 바꾸면 넣을 단추가 사라졌다) */}
              {/* 거르기로 목록이 비어도 틀린 기록이 있으면 둔다 (X8) */}
              {(rows?.length ?? 0) > 0 && (
                <div className="flex flex-col items-start gap-2 pt-2">
                  {toAsk.length > 0 && (
                    <Button
                      variant="outline"
                      onClick={() =>
                        void setKV(ASKED_KEY, toAsk.map((g) => g.word.id))
                          .then(() => askClaude(buildNotesQuestion(toAsk)))
                          .then((how) => setAsked(how === 'copied' ? '질문을 복사했어요. Claude 앱에 붙여 넣어 보내세요.' : ''))
                      }
                    >
                      <MessageCircleQuestion className="size-4" /> Claude에게 외우는 법 묻기 ({toAsk.length}개)
                    </Button>
                  )}
                  {asked && <span className="text-cap text-muted-foreground">{asked}</span>}
                  <Button variant="outline" onClick={() => setImporting(true)}>
                    <ClipboardPaste className="size-4" /> 받은 답 넣기
                  </Button>
                  <span className="text-cap leading-5 text-muted-foreground">
                    {askLeft > toAsk.length ? `자꾸 틀리는 단어 ${askLeft}개 가운데 ${toAsk.length}개씩 물어봐요. ` : ''}받은 답을 넣으면 그 단어 카드 뒷면에 나와요.
                  </span>
                </div>
              )}
            </div>
          </>
        )}
      </div>
      {groups.length > 0 && (
        <div className="action-bar flex flex-col gap-1">
          <Button size="lg" className="w-full" onClick={() => setPractice(pickPractice(groups))}>
            {filtered ? '이 단어만' : '틀린 것만'} 다시 풀기 ({Math.min(10, groups.length)}개)
          </Button>
          <span className="text-center text-cap text-muted-foreground">채점 없는 연습이에요. 복습 날짜는 그대로예요.</span>
        </div>
      )}
    </div>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={cn('tap-44 h-9 shrink-0 rounded-full border px-3 text-meta whitespace-nowrap', on ? 'border-primary bg-secondary font-semibold text-secondary-foreground' : 'bg-card text-muted-foreground')}
    >
      {children}
    </button>
  )
}

/** 내가 쓴 답에서 정답과 다른 글자를 주황으로 */
function Diff({ typed, answer }: { typed: string; answer: string }) {
  return (
    <span>
      {markTyped(typed, answer).map((c, i) => (
        <span key={i} className={c.ok ? '' : 'font-bold text-warning underline decoration-2 underline-offset-4'}>
          {c.ch}
        </span>
      ))}
    </span>
  )
}

/** 정답에서 내가 빠뜨리거나 바꾼 글자를 초록으로 (빠뜨린 글자는 내 답 쪽에 칠할 게 없어서, 12/10) */
function Fix({ typed, answer }: { typed: string; answer: string }) {
  return (
    <span>
      {markTyped(answer, typed).map((c, i) => (
        <span key={i} className={c.ok ? 'text-muted-foreground' : 'font-bold text-success'}>
          {c.ch}
        </span>
      ))}
    </span>
  )
}

/** 외우는 방법(메모): 단어에 바로 저장 (단어 상세 · 학습 화면과 같은 칸) */
function MemoBox({ word, onSaved }: { word: Word; onSaved: () => void }) {
  const [text, setText] = useState(word.mnemonic ?? '')
  const [saved, setSaved] = useState(false)
  return (
    <div className="flex flex-col gap-2">
      <span className="text-meta font-semibold">외우는 방법 메모</span>
      <textarea
        aria-label="외우는 방법 메모"
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setSaved(false)
        }}
        rows={2}
        placeholder="예: sep-a-rate, 가운데에 쥐(a rat)가 있다"
        className="w-full resize-none rounded-md border bg-background px-3 py-2 text-note leading-5"
      />
      <Button
        size="sm"
        variant="outline"
        className="self-end"
        onClick={async () => {
          await db.words.update(word.id, { mnemonic: text.trim() || undefined })
          setSaved(true)
          onSaved()
        }}
      >
        {saved ? '저장했어요' : '메모 저장'}
      </Button>
    </div>
  )
}

/* ---------------- 다시 풀기 (채점 없음) ---------------- */

/** 지금 목록 순서대로 단어마다 한 번, 10개. 단어에서 가장 많이 틀린 기술의 모양으로 (철자 · 듣기면 쓰기) */
function pickPractice(groups: WordMiss[]): MistakeRow[] {
  return groups.slice(0, 10).map((g) => g.rows.find((r) => r.skill !== 'meaning' && r.n === g.rows[0].n) ?? g.rows[0])
}

/** 예문에서 [단어] 자리를 빈칸으로. 답은 그 자리의 꼴 (활용형 그대로) */
function clozeOf(word: Word): { before: string; after: string; answer: string } | null {
  const ex = exampleAt(word, 0)
  const m = ex?.en.match(/\[(.+?)\]/)
  if (!ex || !m || m.index === undefined) return null
  const plain = (s: string) => s.replace(/\[(.+?)\]/g, '$1')
  return { before: plain(ex.en.slice(0, m.index)), after: plain(ex.en.slice(m.index + m[0].length)), answer: m[1] }
}

function Practice({ rows, onExit, tipsOf }: { rows: MistakeRow[]; onExit: () => void; tipsOf: (r: MistakeRow) => Tip[] }) {
  const [i, setI] = useState(0)
  const [typed, setTyped] = useState('')
  const [shown, setShown] = useState(false)
  const shownAt = useRef(0)
  /** 다음 문제가 뜬 때: 「다음」이나 「알았어요」를 두 번 누르면 새 문제의 「뜻 보기」, 「확인」까지 눌렸다 (12/28) */
  const wentAt = useRef(-1000)
  const [score, setScore] = useState(0)
  const [ask, setAsk] = useState(false)
  const leave = () => (i > 0 && i < rows.length ? setAsk(true) : onExit())
  useBackGuard(leave)

  if (i >= rows.length)
    return (
      <div className="flex min-h-full flex-col">
        <TopBar title="다시 풀기" onBack={onExit} />
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <RoundEnd pic={<Emoji name={score >= rows.length * 0.8 ? 'trophy' : 'light-bulb'} className="size-20" />} score={score} good={score >= rows.length * 0.8} title={(n) => <>{rows.length}개 중 {n}개 맞혔어요</>}>
            <p className="text-sm text-muted-foreground">{lines(score < rows.length ? '채점 없는 연습이라 복습 날짜는 그대로예요. 틀린 단어는 원래 복습 때 다시 나와요.' : '채점 없는 연습이라 복습 날짜는 그대로예요. 다음 복습에서도 맞히면 「고쳤어요」로 넘어가요.')}</p>
          </RoundEnd>
        </div>
        <EndBar>
          <Button size="lg" className="w-full" onClick={onExit}>
            오답노트로
          </Button>
        </EndBar>
      </div>
    )

  const r = rows[i]
  const typing = r.skill !== 'meaning'
  const cz = typing ? clozeOf(r.word) : null
  const answer = cz?.answer ?? r.word.lemma
  // 학습과 같은 규칙으로 (12/27): 영국식과 미국식 철자, 띄어쓰기를 받고, 보여 준 첫 글자는 빼고 써도 된다 (빈칸 문장이 없으면 첫 글자도 안 보여 준다)
  const head = r.skill === 'spelling' && cz ? answer[0] : ''
  const ok = typing && acceptTyped(typed, answer, acceptAlts(r.word, answer), head)
  const given = typed.trim() && !normalize(typed).startsWith(head.toLowerCase()) ? head + typed.trim() : typed.trim()
  const wrong = typing && !ok && given ? wrongKind(r.word, given, answer) : null
  const next = () => {
    wentAt.current = performance.now()
    setI(i + 1)
    setTyped('')
    setShown(false)
  }
  const check = () => {
    // 확인 → 다음이 같은 단추라 빠른 두 번째 누름(Enter 포함)이 답을 보기도 전에 넘겼다 (Duet U9)
    if (shown) return performance.now() - shownAt.current < 300 ? undefined : next()
    if (performance.now() - wentAt.current < 300) return
    shownAt.current = performance.now()
    setShown(true)
    if (typing && ok) setScore((s) => s + 1)
    // 맞았는지 화면 읽기로도 (Duet U13)
    if (typing) announce(ok ? '정답' : `오답, 정답은 ${answer}`)
    // 「소리 끄기」면 저절로 읽지 않는다. 듣기 단추를 직접 누르면 난다 (12/28)
    if (!isMuted()) void speaker.speak(voiceText(r.word, answer))
  }

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="다시 풀기" onBack={leave} right={<span className="pr-3 text-sm tabular-nums text-muted-foreground">{i + 1} / {rows.length}</span>} />
      {ask && (
        <LeaveSheet
          practice
          summary={`${rows.length}개 중 ${i}개 풀었어요 (맞힘 ${score}개).`}
          note="채점 없는 연습이라 그냥 나가도 돼요."
          onSave={() => {
            setAsk(false)
            setI(rows.length)
          }}
          onDiscard={onExit}
          onStay={() => setAsk(false)}
        />
      )}
      <div key={i} className="card-in flex flex-1 flex-col gap-4 px-4 pt-4">
        <span className="text-meta text-muted-foreground">
          {r.skill === 'spelling' ? '✍️ 철자' : r.skill === 'listening' ? '🎧 듣고 쓰기' : '🤔 뜻 떠올리기'}, 전에 {r.n}번 틀림
        </span>
        {r.skill === 'meaning' ? (
          <>
            <div className="flex items-center gap-2">
              <span lang="en" className="font-word text-4xl font-bold">{r.word.lemma}</span>
              <PosTag pos={r.word.pos} />
            </div>
            {shown ? <p className="text-xl font-semibold">{plainDots(r.word.ko)}</p> : <p className="text-muted-foreground">뜻을 떠올린 뒤 눌러 봐요</p>}
            {shown && tipsOf(r)[0] && <p className="rounded-md bg-secondary/50 px-3 py-2 text-meta leading-5">💡 {lines(tipsOf(r)[0].text)}</p>}
          </>
        ) : (
          <>
            <p className="text-lead font-semibold">{plainDots(r.word.ko)}</p>
            {r.skill === 'listening' && (
              <Button variant="outline" size="lg" className="self-start" onClick={() => void speaker.speak(voiceText(r.word, answer))}>
                <Volume2 /> 듣기
              </Button>
            )}
            {cz && r.skill === 'spelling' && (
              <p lang="en" className="font-word text-lead leading-7">
                {cz.before}
                <span className="rounded bg-secondary px-1 font-bold">{answer[0]}{'_'.repeat(Math.max(1, answer.length - 1))}</span>
                {cz.after}
              </p>
            )}
            <Input lang="en"
              autoFocus
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && check()}
              disabled={shown}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="done"
              placeholder={r.skill === 'listening' ? '들은 단어를 쓰세요' : '빈칸에 들어갈 단어'}
              className="h-12 font-word text-lg"
            />
            {shown && (
              <p className={cn('rounded-md px-3 py-2 text-body', ok ? 'bg-success/10 text-success' : 'bg-muted')}>
                {ok ? (
                  '✓ 맞아요!'
                ) : (
                  <>
                    {given ? (
                      <span lang="en" className="font-word">
                        <Diff typed={given} answer={answer} /> → <Fix typed={given} answer={answer} />
                        <span lang="ko" className="block font-sans text-meta text-muted-foreground">{lines(wrong ? WRONG_NOTE[wrong] : spellAdvice(given, answer))}</span>
                      </span>
                    ) : (
                      <span>
                        정답은 <b lang="en" className="font-word">{answer}</b>
                      </span>
                    )}
                  </>
                )}
              </p>
            )}
            {shown && tipsOf(r)[0] && <p className="rounded-md bg-secondary/50 px-3 py-2 text-meta leading-5">💡 {lines(tipsOf(r)[0].text)}</p>}
          </>
        )}
      </div>
      <div className="action-bar flex flex-col gap-2">
        {r.skill === 'meaning' && shown ? (
          <div className="grid grid-cols-2 gap-2">
            <Button size="lg" variant="outline" onClick={() => performance.now() - shownAt.current >= 300 && next()}>
              몰랐어요
            </Button>
            <Button
              size="lg"
              onClick={() => {
                // 「뜻 보기」를 두 번 누르면 뜻을 보기 전에 채점됐다 (12/28)
                if (performance.now() - shownAt.current < 300) return
                setScore((s) => s + 1)
                next()
              }}
            >
              알았어요
            </Button>
          </div>
        ) : (
          <Button size="lg" className="w-full" onClick={check}>
            {shown ? '다음' : r.skill === 'meaning' ? '뜻 보기' : '확인'}
          </Button>
        )}
      </div>
    </div>
  )
}
