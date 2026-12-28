import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import './fine/fine.css'
import { fineMotion } from './lab'
import { SceneArt } from '@/components/SceneArt'
import { Sheet } from '@/components/ui/sheet'
import { Sparkles } from 'lucide-react'
import './fun.css'
import { Picking } from '@/components/Picking'
import { TopBar } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { lines } from '@/components/Lines'
import { cn, plainDots } from '@/lib/utils'
import { POS_KO } from '@/features/study/WordDetail'
import { PAGE, loadDex, type Dex, type DexCard } from './dex'
import { RARITY } from './Pack'
import { Coach, useCoach } from './Coach'
import { COACH } from './coachScripts'

/** 바랜 카드 닦기 한 번에 낼 최대 장수 */
const POLISH_MAX = 30

/** 단어 카드 도감 (실험실). onPolish(n) = 바랜 카드 n장 복습 시작 */
export function DexScreen({ onExit, onPolish }: { onExit: () => void; onPolish: (n: number) => void }) {
  const [dex, setDex] = useState<Dex | null>(null)
  const [topic, setTopic] = useState<string | null>(null)
  const [onlyFaded, setOnlyFaded] = useState(false)
  const [open, setOpen] = useState<DexCard | null>(null)
  const [failed, setFailed] = useState(false)
  const load = () => {
    setFailed(false)
    loadDex().then(
      (d) => {
        setDex(d)
        setTopic(d.topics[0]?.topic ?? null)
      },
      () => setFailed(true),
    )
  }
  useEffect(load, [])
  // 클라드 코치: 카드가 생긴 뒤 처음 열 때
  const [coach, closeCoach] = useCoach('dex', !!dex && dex.cards.length > 0)
  const t = dex?.topics.find((x) => x.topic === topic) ?? null
  const pages = useMemo(() => {
    if (!t) return []
    const cs = onlyFaded ? t.cards.filter((c) => c.faded) : t.cards
    const out: DexCard[][] = []
    for (let i = 0; i < cs.length; i += PAGE) out.push(cs.slice(i, i + PAGE))
    return out
  }, [t, onlyFaded])

  if (!dex) return <Picking title="단어 카드 도감" failed={failed} onRetry={load} onBack={onExit} />
  const left = t ? (PAGE - (t.cards.length % PAGE)) % PAGE : 0

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="단어 카드 도감" onBack={onExit} />
      <div className="flex flex-1 flex-col gap-4 px-4 pt-2 pb-4">
        {/* 모은 카드 · 바랜 카드 닦기 */}
        <div className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-3" data-coach="dex-summary">
          <p className="text-body">
            <span className="whitespace-nowrap">
              모은 카드 <b className="tabular-nums">{dex.cards.length}</b>장
            </span>
            {', '}
            <span className="whitespace-nowrap">
              ✨ 반짝 <b className="tabular-nums">{dex.bright}</b>
            </span>
            {', '}
            <span className="whitespace-nowrap">
              바램 <b className={cn('tabular-nums', dex.faded && 'text-warning')}>{dex.faded}</b>
            </span>
          </p>
          {dex.faded > 0 ? (
            <>
              <p className="-mt-2 text-meta leading-5 text-muted-foreground">{lines('오래 안 본 카드는 빛이 바래요. 닦으면(복습하면) 다시 반짝여요.')}</p>
              <Button onClick={() => onPolish(Math.min(dex.faded, POLISH_MAX))}>
                <Sparkles /> 바랜 카드 {Math.min(dex.faded, POLISH_MAX)}장 닦기
              </Button>
            </>
          ) : (
            dex.cards.length > 0 && <p className="-mt-2 text-meta text-success">바랜 카드가 없어요. 모두 반짝반짝!</p>
          )}
        </div>

        {dex.cards.length === 0 ? (
          <div className="flex flex-col items-center gap-4 py-10">
            <SceneArt name="emptydex" />
            <p className="text-center text-body leading-6 text-muted-foreground">{lines('아직 모은 카드가 없어요. 새 단어를 배우고 한 번 복습하면 도감에 카드가 생겨요.')}</p>
          </div>
        ) : (
          <>
            {/* 주제 */}
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
              {dex.topics.map((x) => (
                <button
                  key={x.topic}
                  onClick={() => setTopic(x.topic)}
                  className={cn('min-h-11 shrink-0 rounded-full border px-3 py-1.5 text-meta font-semibold whitespace-nowrap', x.topic === topic ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
                >
                  {x.topic} {x.cards.length}
                </button>
              ))}
            </div>
            {t && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3 text-meta">
                  <span className="text-muted-foreground">
                    {t.goalTotal ? `목표 단어 ${t.goalTotal}개 중 ${t.goalGot}개 모음${t.cards.length > t.goalGot ? `, 그 밖 ${t.cards.length - t.goalGot}개` : ''}` : `모은 단어 ${t.cards.length}개`}
                  </span>
                  <button className={cn('tap-44 shrink-0 rounded-full border px-3 py-1 text-cap font-semibold', onlyFaded && 'border-warning text-warning')} onClick={() => setOnlyFaded((v) => !v)} aria-pressed={onlyFaded}>
                    바랜 카드만
                  </button>
                </div>
                {t.goalTotal > 0 && <Progress label={null} value={t.goalGot / t.goalTotal} className="h-1.5" grow={160} />}
              </div>
            )}
            {pages.map((pg, pi) => {
              const lastPage = !onlyFaded && pi === pages.length - 1 && left > 0
              return (
                <section key={pi} className="flex flex-col gap-2">
                  <h3 className="flex items-center justify-between text-meta font-semibold" data-coach={pi === 0 ? 'dex-page' : undefined}>
                    <span>{onlyFaded ? '바랜 카드' : `${pi + 1}쪽`}</span>
                    {!onlyFaded && <span className={lastPage ? 'text-primary' : 'text-success'}>{lastPage ? `이 쪽 채우기까지 ${left}장` : '✓ 다 채움'}</span>}
                  </h3>
                  {/* 보통 세 칸, 글자를 키우면 두 칸 (단어가 「aband on」처럼 끊기던 것, 12/23) */}
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(max(6rem,30%),1fr))] gap-2">
                    {pg.map((c, ci) => (
                      <DexTile key={c.word.id} c={c} i={pi === 0 ? ci : 12} onOpen={() => setOpen(c)} />
                    ))}
                    {lastPage &&
                      Array.from({ length: left }, (_, i) => (
                        <div key={`e${i}`} className="flex aspect-[3/4] items-center justify-center rounded-xl border-2 border-dashed text-2xl text-muted-foreground">
                          ?
                        </div>
                      ))}
                  </div>
                </section>
              )
            })}
            {onlyFaded && pages.length === 0 && <p className="py-6 text-center text-meta text-muted-foreground">이 주제엔 바랜 카드가 없어요</p>}
          </>
        )}
      </div>
      {open && <DexSheet c={open} onClose={() => setOpen(null)} />}
      {coach && <Coach steps={COACH.dex} onDone={closeCoach} />}
    </div>
  )
}

/** i = 놓이는 차례 (12/27): 첫 쪽은 한 장씩, 그 아래 쪽은 한꺼번에 */
function DexTile({ c, i, onOpen }: { c: DexCard; i: number; onOpen: () => void }) {
  const special = c.rarity !== 'plain'
  const deal = fineMotion()
  return (
    <button
      onClick={onOpen}
      className={cn(
        'relative flex aspect-[3/4] flex-col justify-between overflow-hidden rounded-xl border p-2 text-left',
        special ? RARITY[c.rarity].back : 'bg-card',
        c.faded ? 'lab-faded' : (special || c.bright) && 'lab-shine',
        c.bright && !c.faded && !special && 'border-primary/60',
        deal && 'fx-deal',
      )}
      style={deal ? ({ '--i': Math.min(i, 12), '--r': `${i % 2 ? 3 : -3}deg` } as CSSProperties) : undefined}
      aria-label={`${c.word.lemma}${c.faded ? ', 바랜 카드' : ''}`}
    >
      <span className="flex items-center justify-between text-cap tabular-nums opacity-70">
        <span>No.{c.no}</span>
        <span>{c.word.level ?? ''}</span>
      </span>
      {/* 세 칸 카드 폭에 맞춰 긴 단어만 작게 (fitWord 와 같은 글자 폭 0.56em) */}
      <span lang="en" className="font-word leading-tight font-bold" style={{ fontSize: `min(1.0625rem, calc((var(--free) - 120px) / 3 / ${(Math.max(...c.word.lemma.split(' ').map((x) => x.length)) * 0.56).toFixed(2)}))`, overflowWrap: 'anywhere' }}>
        {c.word.lemma}
      </span>
      <span className="line-clamp-2 text-cap leading-tight opacity-80">{plainDots(c.word.ko)}</span>
      {c.betMiss && (
        <span className="absolute top-1 right-1 text-cap" aria-label="확신하고 틀린 카드">
          😳
        </span>
      )}
    </button>
  )
}

function DexSheet({ c, onClose }: { c: DexCard; onClose: () => void }) {
  return (
    <Sheet label={c.word.lemma} onClose={onClose} className="sheet-in flex w-full max-w-[440px] flex-col gap-2 rounded-t-sheet border-t bg-card px-5 pt-5 pb-sheet">
        <span className="text-cap text-muted-foreground tabular-nums">
          No.{c.no}, {RARITY[c.rarity].name}, {c.topic}
        </span>
        <h2 lang="en" className="font-word text-3xl font-bold">{c.word.lemma}</h2>
        <p className="text-body">
          <span className="text-muted-foreground">{POS_KO[c.word.pos] ?? c.word.pos}</span> {plainDots(c.word.ko)}
        </p>
        <div className="mt-2 flex flex-col gap-1">
          <span className="flex justify-between text-meta text-muted-foreground">
            <span>지금 떠올릴 확률</span>
            <b className="text-foreground tabular-nums">{Math.round(c.recall * 100)}%</b>
          </span>
          <Progress label={null} value={c.recall} className="h-2" grow={120} barClassName={c.faded ? 'bg-warning' : undefined} />
          <span className="text-meta text-muted-foreground">{c.faded ? '복습할 때가 됐어요 (빛이 바램)' : c.dueIn <= 1 ? '하루 안에 복습해요' : `${c.dueIn}일 뒤 복습해요`}</span>
        </div>
        {c.betMiss && <p className="rounded-md bg-warning/10 px-3 py-2 text-meta">😳 확신하고 틀렸던 카드예요. 다음에 맞히면 표시가 사라져요.</p>}
        <Button size="lg" variant="ghost" className="mt-2" onClick={onClose}>
          닫기
        </Button>
    </Sheet>
  )
}
