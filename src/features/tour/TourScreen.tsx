import { useEffect, useState } from 'react'
import { ChevronRight, RotateCcw } from 'lucide-react'
import { TopBar } from '@/components/TopBar'
import { Emoji } from '@/components/Emoji'
import { lines, stick } from '@/components/Lines'
import { Button } from '@/components/ui/button'
import type { Tab } from '@/components/NavBar'
import { ClawdActor, forgetCoach } from '@/fun/Coach'
import { cn } from '@/lib/utils'
import { FEATURES, TOUR_IDS, isFresh, type Feature, type FeatureGo } from './tourScripts'
import { loadUsage, untried } from './usage'

/*
 * 「앱 둘러보기」 (12/22): 기능을 탭별로 모아 한 줄씩 알려 주고, 누르면 그 화면으로 간다.
 * 설정 「도움말, 버전」과 업데이트 소식에서 연다. 내용은 tourScripts.ts 의 FEATURES, 써 봤는지는 usage.ts
 */
export function TourScreen({ onExit, onGo, onReplay }: { onExit: () => void; onGo: (go: FeatureGo, tab: Tab) => void; onReplay: () => void }) {
  const [busy, setBusy] = useState(false)
  const [left, setLeft] = useState<Set<string>>(new Set())
  const [only, setOnly] = useState(false)
  useEffect(() => {
    void loadUsage()
      .then((u) => setLeft(untried(u)))
      .catch(() => {})
  }, [])
  const groups = FEATURES.map((g) => ({ ...g, items: g.items.filter((f) => (!only || left.has(f.id)) && (f.when?.() ?? true)) })).filter((g) => g.items.length)
  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="앱 둘러보기" onBack={onExit} />
      <div className="flex flex-col gap-6 px-4 pb-10">
        {/* 글자를 키우면 글이 클라드 아래로 내려간다 */}
        <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card px-4 pt-3 pb-4">
          <ClawdActor move="magnify" px={5} className="shrink-0" />
          <div className="flex min-w-[11rem] flex-1 flex-col items-start gap-2 pb-1">
            <p className="text-note leading-6">{lines('이 앱으로 할 수 있는 걸 모았어요. 누르면 바로 가 볼 수 있어요.')}</p>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                // 저장이 실패해도 단추가 영영 잠기지 않게 (12/24 QA H8)
                try {
                  await forgetCoach(TOUR_IDS)
                  onReplay()
                } finally {
                  setBusy(false)
                }
              }}
            >
              <RotateCcw /> 클라드 안내 다시 보기
            </Button>
          </div>
        </div>
        {left.size > 0 && (
          <div className="grid grid-cols-2 gap-2">
            {[false, true].map((v) => (
              <button
                key={String(v)}
                onClick={() => setOnly(v)}
                aria-pressed={only === v}
                className={cn('min-h-11 rounded-md border px-2 py-1 text-sm leading-tight font-semibold text-balance', only === v ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
              >
                {v ? `아직 안 해 본 것 ${left.size}` : '모두'}
              </button>
            ))}
          </div>
        )}
        {groups.map((g) => (
          <section key={g.title} className="flex flex-col gap-2">
            <h2 className="px-1 text-note font-semibold text-muted-foreground">{g.title}</h2>
            {g.items.map((f) => (
              <Row key={f.id} f={f} left={!only && left.has(f.id)} onGo={f.go ? () => onGo(f.go!, g.tab) : undefined} />
            ))}
          </section>
        ))}
      </div>
    </div>
  )
}

function Row({ f, left, onGo }: { f: Feature; /** 아직 안 해 본 것 */ left: boolean; onGo?: () => void }) {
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
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body font-semibold">
          {f.title}
          {isFresh(f.since) && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-cap leading-4 font-semibold text-primary">새로</span>}
          {left && <span className="rounded-full border px-2 py-0.5 text-cap leading-4 font-medium text-muted-foreground">안 해 봤어요</span>}
        </span>
        <span className="text-meta leading-5 text-muted-foreground">{stick(f.text)}</span>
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
