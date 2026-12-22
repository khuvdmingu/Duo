import { useEffect, useRef, useState } from 'react'
import { Check, Plus } from 'lucide-react'
import { TopBar } from '@/components/TopBar'
import { lines, stick } from '@/components/Lines'
import { Button } from '@/components/ui/button'
import { ClawdActor } from '@/fun/Coach'
import { pinWidget, widgetPinInfo } from '@/native/widget'
import { WIDGET_GROUPS, type WidgetInfo } from './widgetList'

type Counts = Record<string, number>
/** loading = 아직 모름 · none = 안드로이드 앱이 아님 · hand = 이 폰은 앱에서 놓기를 안 받음 · ok = 단추로 놓는다 */
type Mode = 'loading' | 'none' | 'hand' | 'ok'

/** 놓기 창을 띄운 뒤 이만큼 놓였는지 본다 (창에서 고르는 동안) */
const WATCH_MS = 90_000

const BY_HAND = '홈 화면 빈 곳을 길게 누르고, 위젯 목록에서 이 앱을 찾아 끌어다 놓아요.'

/*
 * 「위젯 놓기」 (12/22): 위젯 열네 가지를 앱 안에서 보고 바로 폰 홈 화면에 놓는다.
 * 「놓기」를 누르면 폰이 크기와 모양을 보여 주며 묻고, 놓으면 여기 「놓여 있어요」로 바뀐다.
 */
export function WidgetsScreen({ onExit }: { onExit: () => void }) {
  const [mode, setMode] = useState<Mode>('loading')
  const [counts, setCounts] = useState<Counts>({})
  const [msg, setMsg] = useState<{ name: string; text: string } | null>(null)
  const watch = useRef<{ name: string; from: number; until: number } | null>(null)

  useEffect(() => {
    let live = true
    const look = async () => {
      const r = await widgetPinInfo()
      if (!live) return
      if (!r) return setMode('none')
      setMode(r.canPin ? 'ok' : 'hand')
      setCounts(r.counts)
      const w = watch.current
      if (!w) return
      if ((r.counts[w.name] ?? 0) > w.from) {
        watch.current = null
        setMsg({ name: w.name, text: '홈 화면에 놓았어요!' })
      } else if (Date.now() > w.until) watch.current = null
    }
    void look()
    // 폰이 띄운 창은 앱 위에 뜨기만 해서 돌아온 걸 알 수 없을 때가 있다 → 놓기를 누른 뒤에만 1초마다 본다
    const t = setInterval(() => watch.current && void look(), 1000)
    const onVis = () => !document.hidden && void look()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      live = false
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  const place = async (w: WidgetInfo) => {
    setMsg(null)
    watch.current = { name: w.name, from: counts[w.name] ?? 0, until: Date.now() + WATCH_MS }
    if (await pinWidget(w.name)) return
    watch.current = null
    setMsg({ name: w.name, text: `앱에서 놓지 못했어요. ${BY_HAND}` })
  }

  const intro =
    mode === 'none'
      ? '위젯은 안드로이드 앱에서 쓸 수 있어요. 어떤 게 있는지 미리 보세요.'
      : mode === 'hand'
        ? BY_HAND
        : '「놓기」를 누르면 폰이 홈 화면에 놓을지 물어봐요. 크기는 놓은 뒤에 길게 눌러 바꿔요.'

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="위젯 놓기" onBack={onExit} />
      <div className="flex flex-col gap-6 px-4 pb-10">
        <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card px-4 pt-3 pb-4">
          <ClawdActor move="flag" px={5} className="shrink-0" />
          <p className="min-w-[11rem] flex-1 pb-1 text-note leading-6">{mode === 'loading' ? ' ' : lines(intro)}</p>
        </div>
        {WIDGET_GROUPS.map((g) => (
          <section key={g.title} className="flex flex-col gap-2">
            <h2 className="px-1 text-note font-semibold text-muted-foreground">{g.title}</h2>
            {g.items.map((w) => (
              <div key={w.name} className="flex flex-col gap-1 rounded-lg border bg-card px-4 py-3">
                {/* 글자를 키우면 단추가 아래 줄로 내려간다 */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <div className="flex min-w-[min(12.5rem,100%)] flex-1 gap-3">
                    <SizeGrid size={w.size} />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <h3 className="flex flex-wrap items-baseline gap-x-2 text-body font-semibold">
                        {w.title}
                        <span className="text-cap font-normal text-muted-foreground">
                          {w.size[0]}x{w.size[1]}
                        </span>
                      </h3>
                      <p className="text-meta leading-5 text-muted-foreground">{stick(w.text)}</p>
                      {counts[w.name] > 0 && (
                        <p className="mt-0.5 flex items-center gap-1 text-meta font-semibold text-success">
                          <Check className="size-4 shrink-0" aria-hidden />
                          {counts[w.name] > 1 ? `${counts[w.name]}개 놓여 있어요` : '놓여 있어요'}
                        </p>
                      )}
                    </div>
                  </div>
                  {mode === 'ok' && (
                    <Button variant="outline" size="sm" className="ml-auto shrink-0" aria-label={`${w.title} 위젯 ${counts[w.name] > 0 ? '하나 더 놓기' : '놓기'}`} onClick={() => void place(w)}>
                      <Plus /> {counts[w.name] > 0 ? '더' : '놓기'}
                    </Button>
                  )}
                </div>
                <p role="status" className="pl-12 text-meta leading-5 text-primary empty:hidden">
                  {msg?.name === w.name ? lines(msg.text) : null}
                </p>
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  )
}

/** 홈 화면에서 차지하는 자리: 가로 네 칸 가운데 몇 칸인지 */
function SizeGrid({ size: [w, h] }: { size: [number, number] }) {
  return (
    <span aria-hidden className="mt-1 grid w-9 self-start shrink-0 grid-cols-4 gap-[2px]">
      {Array.from({ length: 16 }, (_, i) => {
        const on = i % 4 < w && Math.floor(i / 4) < h
        return <span key={i} className={on ? 'aspect-square rounded-[2px] bg-primary' : 'aspect-square rounded-[2px] bg-muted'} />
      })}
    </span>
  )
}
