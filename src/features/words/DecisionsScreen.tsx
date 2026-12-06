import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, Search, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TopBar } from '@/components/TopBar'
import { Emoji } from '@/components/Emoji'
import { lines } from '@/components/Lines'
import { db } from '@/db/db'
import type { Decision, Word } from '@/data/types'
import { cn, startOfToday } from '@/lib/utils'
import { introduceWord, restoreSnapshot, takeSnapshot, type UndoSnapshot } from '@/srs/session'
import { recordNewWord, unrecordNewWord } from '@/srs/streak'
import { PosTag, WordDetail } from '@/features/study/WordDetail'

/*
 * 고른 단어: 새 단어 카드·아는 단어 거르기에서 「알아요」「외울게요」로 고른 단어를 모아 보고 바꾼다.
 * - 알아요 → 외울게요: 새로 배우는 단어로 (오늘 새 단어에 셈, 다음 학습에서 바로 떠올리기)
 * - 외울게요 → 알아요: 3일 뒤 뜻 카드로 한 번 확인하는 아는 단어로
 * 바꾼 줄은 화면을 나가기 전까지 「되돌리기」로 정확히 원래대로 돌릴 수 있다.
 */

type Kind = Decision['kind']
const VIA_KO: Record<Decision['via'], string> = { intro: '학습', check: '거르기', words: '단어장', list: '여기서 바꿈', reading: '지문' }
const PAGE = 60

interface Row {
  word: Word
  d: Decision | { kind: Kind; at: number; via?: undefined }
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

  useEffect(() => {
    void db.words.toArray().then((ws) => {
      const out: Row[] = []
      for (const w of ws) {
        const d = decisionOf(w)
        if (d) out.push({ word: w, d })
      }
      setRows(out.sort((a, b) => b.d.at - a.d.at || a.word.lemma.localeCompare(b.word.lemma)))
    })
  }, [])

  const counts = useMemo(() => {
    const c = { known: 0, learn: 0 }
    for (const r of rows ?? []) c[r.d.kind]++
    return c
  }, [rows])

  const groups = useMemo(() => {
    const t = q.trim().toLowerCase()
    const list = (rows ?? []).filter((r) => r.d.kind === tab && (!t || r.word.lemma.toLowerCase().includes(t) || r.word.ko.includes(t)))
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
    const snap = await takeSnapshot(w.id)
    let adj = 0
    if (r.d.kind === 'known') {
      await introduceWord(w, { via: 'list' })
      await recordNewWord()
      adj = 1
    } else {
      await introduceWord(w, { asKnown: true, checkInDays: 3, via: 'list' })
      // 오늘 「외울게요」 했던 단어면 오늘 새 단어 수에서 뺀다
      if (r.d.at >= startOfToday()) {
        await unrecordNewWord()
        adj = -1
      }
    }
    setChanges((m) => new Map(m).set(w.id, { snap, to: r.d.kind === 'known' ? 'learn' : 'known', adj }))
    setBusy(false)
  }

  async function revert(id: string) {
    const c = changes.get(id)
    if (!c || busy) return
    setBusy(true)
    await restoreSnapshot(c.snap)
    if (c.adj > 0) await unrecordNewWord()
    if (c.adj < 0) await recordNewWord()
    setChanges((m) => {
      const n = new Map(m)
      n.delete(id)
      return n
    })
    setBusy(false)
  }

  const flipped = [...changes.values()].length

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="고른 단어" onBack={onExit} right={flipped > 0 ? <span className="pr-3 text-sm text-success">{flipped}개 바꿈</span> : undefined} />
      <div className="flex flex-col gap-3 px-4 pb-2">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted p-1">
          <TabButton on={tab === 'known'} onClick={() => { setTab('known'); setLimit(PAGE) }} emoji="smiling-face-with-sunglasses" label="알아요" n={counts.known} />
          <TabButton on={tab === 'learn'} onClick={() => { setTab('learn'); setLimit(PAGE) }} emoji="brain" label="외울게요" n={counts.learn} />
        </div>
        <p className="text-[13px] leading-5 text-muted-foreground">
          {lines(
            tab === 'known'
              ? '사실 잘 모르는 단어면 「외울게요로」를 누르세요. 다음 학습에서 바로 떠올리기로 나와요.'
              : '이미 아는 단어면 「알아요로」를 누르세요. 3일 뒤 뜻 카드로 한 번만 확인해요.',
          )}
        </p>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE) }} placeholder="단어나 뜻으로 찾기" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="pl-10" />
        </div>
      </div>

      {!rows && <p className="p-8 text-center text-muted-foreground">불러오는 중…</p>}
      <div className="flex flex-col gap-4 px-4 pb-8">
        {groups.out.map((g) => (
          <section key={g.label}>
            <h3 className="sticky top-14 z-[1] bg-background/90 py-2 text-xs font-semibold text-muted-foreground backdrop-blur">
              {g.label} · {g.rows.length}개
            </h3>
            <ul className="overflow-hidden rounded-xl border bg-card">
              {g.rows.map((r) => {
                const c = changes.get(r.word.id)
                const isOpen = open === r.word.id
                return (
                  <li key={r.word.id} className="border-b last:border-b-0">
                    <div className={cn('flex items-center gap-3 px-4 py-3', c && 'bg-secondary/40')}>
                      <button className="flex min-w-0 flex-1 flex-col items-start gap-1 text-left" onClick={() => setOpen(isOpen ? null : r.word.id)}>
                        <span className="flex items-center gap-2">
                          <span className="font-word text-lg font-semibold">{r.word.lemma}</span>
                          <PosTag pos={r.word.pos} />
                          <ChevronDown className={cn('size-4 text-muted-foreground transition-transform', isOpen && 'rotate-180')} />
                        </span>
                        <span className="w-full truncate text-sm text-muted-foreground">
                          {r.word.ko || '뜻 없음'}
                          {r.d.via && <span className="text-muted-foreground/70"> · {VIA_KO[r.d.via]}</span>}
                          {r.d.kind === 'known' && r.word.status === 'learning' && !c && <span className="text-warning"> · 확인에서 틀려 배우는 중</span>}
                        </span>
                      </button>
                      {c ? (
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className="text-xs font-semibold text-success">{c.to === 'learn' ? '외울게요로 바꿈' : '알아요로 바꿈'}</span>
                          <Button variant="ghost" size="sm" className="h-8 px-2" onClick={() => revert(r.word.id)}>
                            <Undo2 className="size-4" /> 되돌리기
                          </Button>
                        </div>
                      ) : (
                        <Button variant="outline" size="sm" className="shrink-0 rounded-full" disabled={busy} onClick={() => flip(r)}>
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
            <Emoji name="card-index-dividers" className="size-16 opacity-80" />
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
      className={cn('flex h-12 items-center justify-center gap-2 rounded-lg text-[15px] font-semibold transition-colors', on ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground')}
    >
      <Emoji name={emoji} className={cn('size-6 transition-opacity', !on && 'opacity-50 grayscale')} />
      {label}
      <span className="tabular-nums text-sm font-normal text-muted-foreground">{n}</span>
    </button>
  )
}
