import { useEffect, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { categoryOf, loadCatalog, sortEpisodes, type RadioCatalog } from './episodes'
import { syncRadioFromNative, tellWidget } from './radioPlayer'
import { heardRatio, onRadioPositions, radioPositions, resumeOf, setRadioStart, type RadioPosMap } from './radioStore'
import { ResumeCard, useRadio } from './RadioParts'

/*
 * 홈의 라디오 자리 (12/13).
 * - top: 이어 들을 회차가 있으면 맨 위에 「이어서 듣기」 (누르면 그 자리부터 바로 틀기)
 * - entry: 지문 카드 옆에 「라디오」 입구 (다음에 들을 회차 제목으로 끌어들임). 이어 들을 회차가 있어도 보인다
 */
export function RadioHomeCard({ variant, onOpen }: { variant: 'top' | 'entry'; onOpen: () => void }) {
  const [c, setC] = useState<RadioCatalog | null>(null)
  const [pos, setPos] = useState<RadioPosMap | null>(null)
  const rs = useRadio()

  useEffect(() => {
    let alive = true
    void (async () => {
      if (variant === 'top') await syncRadioFromNative()
      const [cat, m] = await Promise.all([loadCatalog(), radioPositions()])
      if (!alive) return
      setC(cat)
      setPos({ ...m })
      if (variant === 'top') void tellWidget()
    })()
    const off = onRadioPositions((m) => setPos({ ...m }))
    return () => {
      alive = false
      off()
    }
  }, [variant])

  if (!c || !pos || !c.episodes.length) return null
  const resume = resumeOf(pos, c.episodes)
  // 지금 트는 회차가 있으면 그게 먼저 (20초 전이어도)
  const playingEp = rs.playing && rs.id ? c.episodes.find((e) => e.id === rs.id) : undefined
  const top = playingEp ? { ep: playingEp, p: { pos: rs.pos, dur: rs.dur || playingEp.durationSec, heard: rs.pos, at: Date.now() } } : resume

  if (variant === 'top') {
    if (!top) return null
    return (
      <ResumeCard
        ep={top.ep}
        cat={categoryOf(c, top.ep.category)}
        p={top.p}
        playing={!!playingEp}
        label="라디오 이어 듣기"
        onPlay={() => {
          setRadioStart(top.ep.id, true)
          onOpen()
        }}
      />
    )
  }

  // 입구는 늘 보인다 (이어 들을 회차가 위에 있어도 다른 회차를 고르러 갈 수 있게). 끌어들이는 제목은 이어 들을 회차 말고 다음 것
  const order = sortEpisodes(c.episodes)
  const next = order.find((e) => e.id !== top?.ep.id && heardRatio(pos[e.id], e.durationSec) < 1) ?? order.find((e) => e.id !== top?.ep.id) ?? order[0]
  const fresh = c.episodes.filter((e) => !pos[e.id]).length
  return (
    <button onClick={onOpen} className="flex items-center gap-3 rounded-lg border bg-card px-4 py-4 text-left active:scale-[0.99]">
      <span aria-hidden className="grid size-12 shrink-0 place-items-center text-[2.5rem] leading-none">
        📻
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-meta text-muted-foreground">
          {/* 쉼표가 다음 줄 맨 앞으로 넘어가지 않게 뜻 덩어리로 묶는다 (12/27). 글자를 키워 덩어리가 칸보다 길면 그 안에서 줄을 바꾼다 (12/28) */}
          <span className="inline-block break-keep">
            라디오, AI 팟캐스트 {c.episodes.length}편{fresh ? ',' : ''}
          </span>
          {fresh ? (
            <>
              {' '}
              <span className="whitespace-nowrap">새 회차 {fresh}</span>
            </>
          ) : null}
        </span>
        <span className="text-body leading-6 font-semibold break-keep">
          {categoryOf(c, next.category).icon} {next.title}
        </span>
      </span>
      <ChevronRight className="size-5 text-muted-foreground" />
    </button>
  )
}
