import { useState } from 'react'
import { ChevronRight, RotateCcw } from 'lucide-react'
import { TopBar } from '@/components/TopBar'
import { Emoji } from '@/components/Emoji'
import { lines } from '@/components/Lines'
import { Button } from '@/components/ui/button'
import type { Tab } from '@/components/NavBar'
import { ClawdActor, forgetCoach } from '@/fun/Coach'
import { FEATURES, TOUR_IDS, isFresh, type Feature, type FeatureGo } from './tourScripts'

/*
 * 「앱 둘러보기」 (12/22): 기능을 탭별로 모아 한 줄씩 알려 주고, 누르면 그 화면으로 간다.
 * 설정 「기록, 정보」에서 연다. 내용은 tourScripts.ts 의 FEATURES
 */
export function TourScreen({ onExit, onGo, onReplay }: { onExit: () => void; onGo: (go: FeatureGo, tab: Tab) => void; onReplay: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="앱 둘러보기" onBack={onExit} />
      <div className="flex flex-col gap-6 px-4 pb-10">
        <div className="flex items-end gap-3 rounded-lg border bg-card px-4 pt-3 pb-4">
          <ClawdActor move="magnify" px={5} className="shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col items-start gap-2 pb-1">
            <p className="text-note leading-6">{lines('이 앱으로 할 수 있는 걸 모았어요. 누르면 바로 가 볼 수 있어요.')}</p>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                await forgetCoach(TOUR_IDS)
                onReplay()
              }}
            >
              <RotateCcw /> 클라드 안내 다시 보기
            </Button>
          </div>
        </div>
        {FEATURES.map((g) => (
          <section key={g.title} className="flex flex-col gap-2">
            <h2 className="px-1 text-note font-semibold text-muted-foreground">{g.title}</h2>
            {g.items.map((f) => (
              <Row key={f.title} f={f} onGo={f.go ? () => onGo(f.go!, g.tab) : undefined} />
            ))}
          </section>
        ))}
      </div>
    </div>
  )
}

function Row({ f, onGo }: { f: Feature; onGo?: () => void }) {
  const body = (
    <>
      {/^[a-z0-9-]+$/.test(f.emoji) ? (
        <Emoji name={f.emoji} className="mt-0.5 size-8" />
      ) : (
        <span aria-hidden className="mt-0.5 grid size-8 shrink-0 place-items-center text-[1.75rem] leading-none">
          {f.emoji}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2 text-body font-semibold">
          {f.title}
          {isFresh(f.since) && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-cap leading-4 font-semibold text-primary">새로</span>}
        </span>
        <span className="text-meta leading-5 text-muted-foreground">{f.text}</span>
      </span>
    </>
  )
  const box = 'flex items-start gap-3 rounded-lg border bg-card px-4 py-3 text-left'
  if (!onGo) return <div className={box}>{body}</div>
  return (
    <button onClick={onGo} className={`${box} active:scale-[0.99]`}>
      {body}
      <ChevronRight className="size-5 shrink-0 self-center text-muted-foreground" aria-hidden />
    </button>
  )
}
