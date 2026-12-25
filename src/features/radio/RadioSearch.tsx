import { useEffect, useMemo, useState } from 'react'
import { Play, Search, X } from 'lucide-react'
import { TopBar } from '@/components/TopBar'
import { Input } from '@/components/ui/input'
import { categoryOf, fmtClock, loadScript, shownWords, type Episode, type IndexEntry, type RadioCatalog } from './episodes'
import type { RadioState } from './radioPlayer'
import type { RadioPosMap } from './radioStore'
import type { RadioFile } from './radioFiles'
import { useMeanings } from './RadioParts'
import { MiniBar, Row, nowOf, type RowCtx } from './RadioShelf'
import { searchEpisodes } from './search'
import { freshEpisodes } from './shelf'

/*
 * 회차 찾기 (12/25): 넣는 칸은 엄지가 닿는 아래, 결과는 위.
 * 줄을 누르면 듣던 자리부터, 찾은 단어를 누르면 그 단어가 나오는 시각부터 튼다.
 */

/** 한 번에 보일 회차 (글자를 덜 넣으면 많이 걸린다) */
const MOST = 30

/** 회차를 듣고 돌아왔을 때 결과가 바로 그려져 보던 자리로 갈 수 있게 뜻과 구절을 남겨 둔다 */
let koMemo: Record<string, string> = {}
let phraseMemo: Record<string, IndexEntry[]> = {}

export function RadioSearch({
  c,
  pos,
  files,
  seen,
  rs,
  q,
  onQ,
  onBack,
  onOpen,
  onShow,
}: {
  c: RadioCatalog
  pos: RadioPosMap
  files: Record<string, RadioFile>
  seen: Record<string, number>
  rs: RadioState
  q: string
  onQ: (q: string) => void
  onBack: () => void
  onOpen: (e: Episode, at?: number) => void
  onShow: (e: Episode) => void
}) {
  const words = useMemo(() => [...new Set(c.episodes.flatMap(shownWords))], [c])
  const got = useMeanings(words)
  if (Object.keys(got).length) koMemo = got
  const ko = koMemo
  const phrases = usePhrases(c.episodes)
  const hits = useMemo(() => searchEpisodes(c.episodes, q, ko, phrases), [c, q, ko, phrases])
  const now = nowOf(c, rs)
  const ctx: RowCtx = { c, pos, files, rs, nextId: null, fresh: freshEpisodes(c.episodes, pos, seen), onOpen }

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title="회차 찾기" onBack={onBack} />
      <div className="flex flex-1 flex-col gap-2 px-4 pt-3 pb-4">
        {/* 찾는 동안 결과 수를 화면 읽기에도 알린다 */}
        <p role="status" className="text-meta leading-5 text-muted-foreground break-keep">
          {!q.trim() ? '영어 단어나 한글 뜻, 접사(-ment), 주제(억양)로 찾을 수 있어요.' : hits.length === 0 ? '찾는 말이 나오는 회차가 아직 없어요. 다른 단어나 뜻으로 찾아보세요.' : hits.length > MOST ? `${hits.length}편 가운데 가까운 ${MOST}편이에요. 글자를 더 넣으면 좁혀져요.` : `${hits.length}편 찾았어요.`}
        </p>
        <ul className="flex flex-col gap-1">
          {hits.slice(0, MOST).map(({ ep, terms }) => (
            <Row key={ep.id} e={ep} ctx={ctx} showCat>
              {terms.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pb-2 pl-[72px]">
                  {terms.map((t) => (
                    <TermChip key={t.term} ep={ep} term={t.term} ko={t.ko} onPlay={(at) => onOpen(ep, at)} />
                  ))}
                </div>
              )}
            </Row>
          ))}
        </ul>
      </div>
      <div className="action-bar flex flex-col gap-3">
        {now && <MiniBar ep={now} cat={categoryOf(c, now.category)} rs={rs} onShow={() => onShow(now)} />}
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
          <Input
            // 회차를 듣고 돌아왔을 때는 키보드를 다시 올리지 않는다
            autoFocus={!q}
            value={q}
            onChange={(e) => {
              onQ(e.target.value)
              window.scrollTo(0, 0)
            }}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            aria-label="단어나 뜻으로 회차 찾기"
            placeholder="단어나 뜻으로 찾기"
            enterKeyHint="search"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="rounded-full pr-12 pl-11 shadow-[0_8px_24px_-8px_rgb(0_0_0/0.7)]"
          />
          {q && (
            <button onClick={() => onQ('')} aria-label="지우기" className="absolute top-1/2 right-0.5 grid size-11 -translate-y-1/2 place-items-center rounded-full text-muted-foreground active:bg-muted">
              <X className="size-5" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/** 단어 목록이 빈 회차(연음)는 스크립트 인덱스의 구절로 찾는다. 몇 편뿐이라 찾기를 열 때 읽는다 */
function usePhrases(eps: Episode[]): Record<string, IndexEntry[]> {
  const [m, setM] = useState(phraseMemo)
  useEffect(() => {
    let alive = true
    void Promise.all(eps.filter((e) => e.script && !shownWords(e).length).map(async (e) => [e.id, (await loadScript(e))?.index ?? []] as const)).then((xs) => {
      phraseMemo = Object.fromEntries(xs.filter(([, ix]) => ix.length))
      if (alive) setM(phraseMemo)
    })
    return () => {
      alive = false
    }
  }, [eps])
  return m
}

/** 찾은 단어와 뜻. 그 단어가 처음 나오는 시각을 알면 누를 수 있다 */
function TermChip({ ep, term, ko, onPlay }: { ep: Episode; term: string; ko?: string; onPlay: (at: number) => void }) {
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => {
    let alive = true
    void loadScript(ep).then((d) => alive && setAt(d?.index.find((x) => x.term.toLowerCase() === term.toLowerCase())?.times[0] ?? null))
    return () => {
      alive = false
    }
  }, [ep, term])
  const text = (
    <>
      <span lang="en" className="font-word shrink-0 font-semibold">
        {term}
      </span>
      {ko && <span className="min-w-0 truncate text-muted-foreground">{ko}</span>}
    </>
  )
  if (at == null) return <span className="inline-flex min-h-11 max-w-full items-center gap-1.5 px-1 text-meta">{text}</span>
  return (
    <button onClick={() => onPlay(at)} aria-label={`${term}, ${ko ? `${ko}, ` : ''}${fmtClock(at)}부터 듣기`} className="rc-badge inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full px-3 text-meta active:opacity-70">
      <Play aria-hidden className="size-3.5 shrink-0 fill-current" />
      {text}
      <span className="shrink-0 tabular-nums">{fmtClock(at)}부터</span>
    </button>
  )
}
