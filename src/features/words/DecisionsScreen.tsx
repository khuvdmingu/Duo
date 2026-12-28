import { useEffect, useMemo, useRef, useState } from 'react'
import { SceneArt } from '@/components/SceneArt'
import { ChevronDown, Search, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LeaveSheet } from '@/components/LeaveSheet'
import { TopBar } from '@/components/TopBar'
import { Emoji } from '@/components/Emoji'
import { lines } from '@/components/Lines'
import { db } from '@/db/db'
import type { Decision, Word } from '@/data/types'
import { cn, startOfToday, plainDots } from '@/lib/utils'
import { flipDecision, restoreSnapshot, takeSnapshot, type UndoSnapshot } from '@/srs/session'
import { recordNewWord, unrecordNewWord } from '@/srs/streak'
import { PosTag, WordDetail } from '@/features/study/WordDetail'
import { MeaningCheck, type MeaningCheckResult } from '@/features/check/MeaningCheck'
import { applyReview, ensureCards } from '@/srs/session'
import { Rating } from '@/srs/scheduler'
import { shuffle } from '@/lib/utils'
import { fitBox } from '@/lib/fitWord'
import { searchKey, searchRank } from './wordSearch'

/*
 * 고른 단어: 새 단어 카드·아는 단어 거르기에서 「알아요」「외울게요」로 고른 단어를 모아 보고 바꾼다.
 * - 알아요 → 외울게요: 새로 배우는 단어로 (오늘 새 단어에 셈, 다음 학습에서 바로 떠올리기)
 * - 외울게요 → 알아요: 3일 뒤 뜻 카드로 한 번 확인하는 아는 단어로
 * 바꾼 줄은 화면을 나가기 전까지 「되돌리기」로 정확히 원래대로 돌릴 수 있다.
 */

type Kind = Decision['kind']
const VIA_KO: Record<Decision['via'], string> = { intro: '학습에서', check: '거르기에서', words: '단어장에서', list: '여기서 바꿈', reading: '지문에서', today: '몇 년 전 오늘에서', pos: '다른 품사 확인' }
const PAGE = 60

interface Row {
  word: Word
  d: Decision | { kind: Kind; at: number; via?: undefined; check?: undefined }
}

interface Change {
  snap: UndoSnapshot
  to: Kind
  /** 오늘 새 단어 기록에 더한(+1)·뺀(-1) 수 */
  adj: number
}

/** 예전 기록(고른 것을 따로 적기 전)은 상태로 짐작한다 */
function decisionOf(w: Word): Row['d'] | null {
  if (w.decision) return w.decision
  if (w.status === 'known') return { kind: 'known', at: 0 }
  if (w.status === 'learning' && w.introducedAt) return { kind: 'learn', at: w.introducedAt }
  return null
}

function dayLabel(at: number): string {
  if (!at) return '날짜 모름'
  const today = startOfToday()
  if (at >= today) return '오늘'
  if (at >= today - 86_400_000) return '어제'
  return new Date(at).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })
}

export function DecisionsScreen({ onExit, initial = 'known' }: { onExit: () => void; initial?: Kind }) {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [tab, setTab] = useState<Kind>(initial)
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [open, setOpen] = useState<string | null>(null)
  const [changes, setChanges] = useState<Map<string, Change>>(new Map())
  const [busy, setBusy] = useState(false)
  // 「알아요」 단어가 진짜 아는지 확인 (4지선다 10개). 틀리면 다시 외울 단어로, 결과는 단어마다 남긴다
  const [checking, setChecking] = useState<Word[] | null>(null)
  const [checkMsg, setCheckMsg] = useState('')
  const [reload, setReload] = useState(0)

  // 확인 결과 넣기 재진입 막기 (12/20 D19: 나가기 창 「저장」과 미뤄 둔 넘김이 겹치면 applyReview·기록이 두 번 들어가던 것)
  // MeaningCheck 쪽 finishOnce 에 더해, 결과를 넣는 동안(await 여러 번) MeaningCheck 가 아직 붙어 있어 생기는 겹침을 여기서도 막는다
  const finishing = useRef(false)
  /** 저장하지 못한 확인 결과 (12/28: 저장에 한 번 실패하면 마지막 문제에서 멈추고 나머지 답이 사라졌다) */
  const [unsaved, setUnsaved] = useState<MeaningCheckResult[] | null>(null)
  /** 이미 카드에 넣은 단어: 다시 저장할 때 두 번 채점하지 않는다 */
  const graded = useRef(new Set<string>())
  /** 처음 저장하려던 때: 늦게 다시 저장해도 그때 답한 것으로 적는다 */
  const checkedAt = useRef<Date | null>(null)
  const [askExit, setAskExit] = useState(false)

  async function finishCheck(rs: MeaningCheckResult[]) {
    if (finishing.current) return
    finishing.current = true
    try {
      await applyCheck(rs)
      setUnsaved(null)
      graded.current.clear()
      checkedAt.current = null
    } catch (e) {
      console.warn('확인 결과 저장 실패', e)
      setUnsaved(rs)
      setChecking(null)
    } finally {
      finishing.current = false
    }
  }

  async function applyCheck(rs: MeaningCheckResult[]) {
    const now = (checkedAt.current ??= new Date())
    let wrong = 0
    for (const r of rs) {
      // 빠른 거르기로 카드 없이 뺀 단어는 카드를 만들어 같은 길로 (12/10 F3: 틀리면 카드 없는 「배우는 중」 미아가 되고, 맞혀도 33일 재확인이 안 잡혔다)
      const card = graded.current.has(r.wordId) ? null : ((await db.cards.get(`${r.wordId}|meaning`)) ?? (await ensureCards(r.wordId, now)))
      // 4지선다는 찍어도 25% 라 맞혀도 「겨우」로 넣는다 — 졸업(33일)은 뒤집기 카드로 「알았음」 이상일 때만 (12/10 결정 ⑩)
      if (card) {
        await applyReview(card, r.ok ? Rating.Hard : Rating.Again, r.ok, 0, now, undefined, undefined, undefined, { fmt: 'check' })
        graded.current.add(r.wordId)
      }
      const w = await db.words.get(r.wordId)
      if (w?.decision) await db.words.update(w.id, { decision: { ...w.decision, check: { at: now.getTime(), ok: r.ok } } })
      if (!r.ok) {
        wrong++
        if (w?.status === 'known') await db.words.update(w.id, { status: 'learning', introducedAt: now.getTime() })
      }
    }
    setCheckMsg(wrong ? `${rs.length}개 중 ${rs.length - wrong}개 맞혔어요. 틀린 ${wrong}개는 다시 외울 단어로 옮기고 기록에 남겼어요.` : `${rs.length}개 다 맞혔어요! 진짜 아는 단어예요.`)
    setChecking(null)
    setReload((n) => n + 1)
  }

  async function startCheck() {
    // 확인을 통과해 재확인(33일 뒤)을 기다리는 단어와, 확인에서 틀려 배우는 중인 단어는 묻지 않는다 (12/28):
    // 4지선다로 맞히면 재확인을 통과한 것으로 적히고, 틀렸던 기록이 맞힌 것으로 덮였다
    const grad = new Set((await db.cards.where('skill').equals('meaning').toArray()).filter((c) => c.grad).map((c) => c.wordId))
    // 이 화면에서 바꾼 단어는 묻지 않는다 (12/28: 방금 모른다고 한 단어를 묻고, 「되돌리기」가 확인한 기록까지 지웠다)
    const known = (rows ?? []).filter((r) => r.d.kind === 'known' && r.word.status === 'known' && r.word.ko && !changes.has(r.word.id) && !grad.has(r.word.id))
    // 아직 확인 안 한 단어 먼저, 그다음 오래전에 확인한 단어
    const order = [...known].sort((a, b) => (a.d.check?.at ?? 0) - (b.d.check?.at ?? 0))
    const unchecked = order.filter((r) => !r.d.check)
    const pick = shuffle(unchecked.length >= 10 ? unchecked.slice(0, 30) : order.slice(0, 30)).slice(0, 10).map((r) => r.word)
    if (pick.length) {
      setCheckMsg('')
      setChecking(pick)
    } else setCheckMsg('지금 확인할 단어가 없어요. 확인을 통과한 단어는 복습 날에 다시 확인해요.')
  }

  useEffect(() => {
    void db.words.toArray().then((ws) => {
      const out: Row[] = []
      for (const w of ws) {
        const d = decisionOf(w)
        if (d) out.push({ word: w, d })
      }
      setRows(out.sort((a, b) => b.d.at - a.d.at || a.word.lemma.localeCompare(b.word.lemma)))
    })
  }, [reload])

  const counts = useMemo(() => {
    const c = { known: 0, learn: 0 }
    for (const r of rows ?? []) c[r.d.kind]++
    return c
  }, [rows])

  const groups = useMemo(() => {
    const t = q.trim().toLowerCase()
    const list = (rows ?? []).filter((r) => r.d.kind === tab && (!t || searchRank(searchKey(r.word), t) !== null))
    const shown = list.slice(0, limit)
    const out: { label: string; rows: Row[] }[] = []
    for (const r of shown) {
      const label = dayLabel(r.d.at)
      if (out.at(-1)?.label !== label) out.push({ label, rows: [] })
      out.at(-1)!.rows.push(r)
    }
    return { out, total: list.length }
  }, [rows, tab, q, limit])

  async function flip(r: Row) {
    if (busy) return
    setBusy(true)
    const w = (await db.words.get(r.word.id)) ?? r.word
    // 실패해도 단추가 잠긴 채 남지 않게 (되돌리기와 같음)
    try {
      const snap = await takeSnapshot(w.id)
      const to = r.d.kind === 'known' ? 'learn' : 'known'
      // 복습한 단어는 카드를 그대로 둔다. adj = 오늘 새 단어 수에서 더하거나 뺄 것
      const adj = await flipDecision(w, to)
      if (adj > 0) await recordNewWord()
      if (adj < 0) await unrecordNewWord()
      setChanges((m) => new Map(m).set(w.id, { snap, to, adj }))
    } finally {
      setBusy(false)
    }
  }

  async function revert(id: string) {
    const c = changes.get(id)
    if (!c || busy) return
    setBusy(true)
    // 실패해도 단추가 잠긴 채 남지 않게 (Duet U15)
    try {
      await restoreSnapshot(c.snap)
      if (c.adj > 0) await unrecordNewWord()
      if (c.adj < 0) await recordNewWord()
      setChanges((m) => {
        const n = new Map(m)
        n.delete(id)
        return n
      })
    } finally {
      setBusy(false)
    }
  }

  const flipped = [...changes.values()].length
  const checked = (rows ?? []).filter((r) => r.d.kind === 'known' && r.d.check)
  const checkedOk = checked.filter((r) => r.d.check!.ok).length

  if (checking)
    return <MeaningCheck words={checking} title="아는 단어 확인" canSavePartial onExit={() => setChecking(null)} onDone={(rs) => void finishCheck(rs)} />

  if (unsaved)
    return (
      <div className="flex min-h-full flex-col">
        {askExit && (
          <LeaveSheet
            summary={`${unsaved.length}개에 답했는데 아직 저장하지 못했어요.`}
            onSave={() => {
              setAskExit(false)
              void finishCheck(unsaved)
            }}
            onDiscard={onExit}
            onStay={() => setAskExit(false)}
          />
        )}
        <TopBar title="아는 단어 확인" onBack={() => setAskExit(true)} />
        <div className="flex flex-1 flex-col justify-center gap-2 px-4 break-keep">
          <p className="text-lg font-bold">아직 저장하지 못했어요</p>
          <p className="text-body text-muted-foreground">{unsaved.length}개에 답한 것이 이 화면에 남아 있어요. 폰의 저장 공간을 비운 다음 다시 저장해 주세요.</p>
        </div>
        <div className="action-bar">
          <Button size="lg" className="w-full" onClick={() => void finishCheck(unsaved)}>
            다시 저장하기
          </Button>
        </div>
      </div>
    )

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="고른 단어" onBack={onExit} right={flipped > 0 ? <span className="pr-3 text-sm text-success">{flipped}개 바꿈</span> : undefined} />
      <div className="flex flex-col gap-3 px-4 pt-2 pb-2">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted p-1">
          <TabButton on={tab === 'known'} onClick={() => { setTab('known'); setLimit(PAGE) }} emoji="smiling-face-with-sunglasses" label="알아요" n={counts.known} />
          <TabButton on={tab === 'learn'} onClick={() => { setTab('learn'); setLimit(PAGE) }} emoji="brain" label="외울게요" n={counts.learn} />
        </div>
        <p className="text-meta leading-5 text-muted-foreground">
          {lines(
            tab === 'known'
              ? '사실 잘 모르는 단어면 「외울게요로」를 누르세요. 다음 학습에서 바로 떠올리기로 나와요.'
              : '이미 아는 단어면 「알아요로」를 누르세요. 복습하던 단어는 원래 복습 날에 확인해요. 오늘 고른 단어는 3일 뒤에 확인해요.',
          )}
        </p>
        {tab === 'known' && counts.known > 0 && (
          <div className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3">
            <Emoji name="eyes" className="size-8" />
            <span className="flex flex-1 flex-col">
              <span className="text-note font-semibold">진짜 아는지 확인하기</span>
              <span className="text-cap text-muted-foreground">
                {checked.length ? `확인한 ${checked.length}개 중 ${checkedOk}개 맞힘, ${Math.round((checkedOk / checked.length) * 100)}%` : '뜻 고르기 10문제. 틀리면 다시 외울 단어로 옮겨요'}
              </span>
            </span>
            <Button size="sm" onClick={() => void startCheck()}>
              10문제
            </Button>
          </div>
        )}
        {checkMsg && <p className="text-meta leading-5 text-success">{checkMsg}</p>}
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE) }} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} enterKeyHint="search" placeholder="단어나 뜻으로 찾기" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="pl-10" />
        </div>
      </div>

      {!rows && <p className="p-8 text-center text-muted-foreground">불러오는 중…</p>}
      <div className="flex flex-col gap-4 px-4 pb-8">
        {groups.out.map((g) => (
          <section key={g.label}>
            {/* 윗줄은 상태 표시줄만큼 더 높다: 그만큼 내려서 붙인다 (12/24 QA) */}
            <h3 className="sticky top-[calc(env(safe-area-inset-top)+3.5rem)] z-[1] bg-background/90 py-2 text-xs font-semibold text-muted-foreground backdrop-blur">
              {g.label}, {g.rows.length}개
            </h3>
            <ul className="overflow-hidden rounded-lg border bg-card">
              {g.rows.map((r) => {
                const c = changes.get(r.word.id)
                const isOpen = open === r.word.id
                return (
                  <li key={r.word.id} className="border-b last:border-b-0">
                    {/* 큰 글자에서는 단추를 다음 줄로: 단어 칸이 좁아 「comman/d」로 끊겼다 (12/28) */}
                    <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3', c && 'bg-secondary/40')}>
                      <button className="@container flex min-w-0 flex-1 basis-40 flex-col items-start gap-1 text-left" onClick={() => setOpen(isOpen ? null : r.word.id)}>
                        <span className="flex w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span lang="en" className="max-w-full min-w-0 [overflow-wrap:anywhere] font-word text-lg font-semibold" style={fitBox(r.word.lemma, 18)}>{r.word.lemma}</span>
                          {/* 펼치면 아래 상세에 품사와 뜻이 나오니 여기서는 뺀다 (12/23) */}
                          {!isOpen && (
                            <span className="shrink-0">
                              <PosTag pos={r.word.pos} />
                            </span>
                          )}
                          <ChevronDown className={cn('size-5 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-180')} />
                        </span>
                        {/* 어디서 골랐는지는 뜻과 따로: 「회복하다, 되찾다, 지문」처럼 셋째 뜻으로 읽혔다 (12/22) */}
                        {(!isOpen || r.d.via) && (
                          <span className="flex w-full min-w-0 items-center gap-2 text-sm text-muted-foreground">
                            {!isOpen && <span className="min-w-0 truncate">{plainDots(r.word.ko) || '뜻 없음'}</span>}
                            {r.d.via && <span className="shrink-0 rounded-full border px-2 py-0.5 text-cap leading-4">{VIA_KO[r.d.via]}</span>}
                          </span>
                        )}
                        {/* 확인 결과는 잘리지 않게 따로 한 줄 (12/7 노란 글자가 잘려 안 보이던 문제) */}
                        {(r.d.check || (r.d.kind === 'known' && r.word.status === 'learning' && !c)) && (
                          <span className="flex flex-wrap gap-1.5 text-cap font-semibold">
                            {r.d.check && (r.d.check.ok ? <span className="rounded-full bg-success-soft px-2 py-0.5 text-success">확인 ✓</span> : <span className="rounded-full bg-danger-soft px-2 py-0.5 text-danger">확인에서 틀림</span>)}
                            {r.d.kind === 'known' && r.word.status === 'learning' && !c && <span className="rounded-full bg-warning/15 px-2 py-0.5 text-warning">다시 배우는 중</span>}
                          </span>
                        )}
                      </button>
                      {c ? (
                        <div className="ml-auto flex shrink-0 flex-col items-end gap-1">
                          <span className="text-xs font-semibold text-success">{c.to === 'learn' ? '외울게요로 바꿈' : '알아요로 바꿈'}</span>
                          <Button variant="ghost" size="sm" className="tap-44 h-8 px-2" onClick={() => revert(r.word.id)}>
                            <Undo2 className="size-4" /> 되돌리기
                          </Button>
                        </div>
                      ) : (
                        <Button variant="outline" size="sm" className="ml-auto shrink-0 rounded-full" disabled={busy} onClick={() => flip(r)}>
                          {r.d.kind === 'known' ? '외울게요로' : '알아요로'}
                        </Button>
                      )}
                    </div>
                    {isOpen && (
                      <div className="border-t bg-background/40 px-4 py-4">
                        <WordDetail word={r.word} />
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
        {groups.total > limit && (
          <Button variant="ghost" onClick={() => setLimit(limit + PAGE)}>
            더 보기 ({groups.total - limit}개 남음)
          </Button>
        )}
        {rows && groups.total === 0 && (
          <div className="flex flex-col items-center gap-3 py-12 text-center text-sm text-muted-foreground">
            <SceneArt name={q ? 'notfound' : 'nolog'} />
            <p>{lines(q ? '맞는 단어가 없어요.' : tab === 'known' ? '아직 비어 있어요. 학습에서 「알아요」를 고르면 여기 모여요.' : '아직 비어 있어요. 학습에서 「외울게요」를 고르면 여기 모여요.')}</p>
          </div>
        )}
      </div>
    </div>
  )
}

function TabButton({ on, onClick, emoji, label, n }: { on: boolean; onClick: () => void; emoji: string; label: string; n: number }) {
  return (
    <button
      onClick={onClick}
      className={cn('flex min-h-12 min-w-0 flex-wrap items-center justify-center gap-x-2 rounded-inner text-body font-semibold transition-colors', on ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground')}
    >
      <Emoji name={emoji} className={cn('size-6 transition-opacity', !on && 'opacity-50 grayscale')} />
      {label}
      <span className="tabular-nums text-sm font-normal text-muted-foreground">{n}</span>
    </button>
  )
}
