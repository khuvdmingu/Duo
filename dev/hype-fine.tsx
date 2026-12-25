// 도파민 모드 움직임 견주기 (12/25): npm run dev 뒤 /dev/hype-fine.html
//   왼쪽 = 예전 판(간단하게), 오른쪽 = 촘촘한 판. 같은 순간에 같은 대사로 튼다. 앱 부품을 그대로 쓴다 (따로 만든 흉내가 아니다)
//   파일 하나로 뽑기: node scripts/hype-fine-page.mjs <나올.html>
//   화면 하나만 보기: ?pane=old | new
import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import '@/index.css'
import { TopBar } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import type { Word } from '@/data/types'
import { db, setKV } from '@/db/db'
import { BossBar, BossIntro, BossResult, type BossFx } from '@/fun/BossStage'
import { FinaleBurst, HighlightPanel, LastCardBar } from '@/fun/FinaleStage'
import { HypeChat } from '@/fun/HypeChat'
import { MemeStage } from '@/fun/MemeStage'
import { NextSheet } from '@/fun/NextSheet'
import { RiddleScreen } from '@/fun/RiddleScreen'
import { markCoach } from '@/fun/Coach'
import { hype, clearHype, type HypeEv } from '@/fun/hype'
import { setLab } from '@/fun/lab'
import { DEFAULT_MEMES } from '@/fun/meme'
import { SCENES } from '@/fun/memeScenes'
import { setMuted, sfx } from '@/lib/sfx'
import { dayKey } from '@/srs/streak'

declare global {
  interface Window {
    PANE?: 'old' | 'new'
    setRate: (r: number) => void
  }
}

type Cmd = { scene: string; seed: number; rate: number; sound: boolean }
const pane = window.PANE ?? (new URLSearchParams(location.search).get('pane') as 'old' | 'new' | null)

const GROUPS: { title: string; note: string; items: { id: string; name: string }[] }[] = [
  {
    title: '보스전',
    note: '족쇄가 떨어지고, 맞고, 버티고, 끊어져요. 사슬과 쇠고랑은 한 박자 늦게 따라와요.',
    items: [
      { id: 'boss-in', name: '등장' },
      { id: 'boss-hit', name: '한 칸 깎음' },
      { id: 'boss-guard', name: '버팀' },
      { id: 'boss-won', name: '끊음' },
      { id: 'boss-bar', name: '카드 위 한 줄' },
    ],
  },
  {
    title: '주접 채팅',
    note: '줄이 통통 튀어나오고, 앞 줄은 밀려 올라가요. 도장 글씨는 한 글자씩 박혀요.',
    items: [
      { id: 'chat', name: '맞힘' },
      { id: 'chat-big', name: '10연속' },
      { id: 'chat-bad', name: '틀림' },
      { id: 'chat-boss', name: '보스 끊은 순간' },
    ],
  },
  {
    title: '방송 마무리',
    note: '색종이 한 번이던 축포가, 쏘아 올려 차례로 터지는 불꽃이 됐어요.',
    items: [
      { id: 'last', name: '마지막 한 장' },
      { id: 'finale', name: '축포' },
      { id: 'recap', name: '하이라이트' },
    ],
  },
  {
    title: '다음 판, 하루 한 단어',
    note: '카드를 나눠 주듯 놓고, 고르면 나머지가 물러나요. 글자 칸은 차례로 뒤집혀요.',
    items: [
      { id: 'next', name: '다음 판 고르기' },
      { id: 'next-pick', name: '카드 고르는 순간' },
      { id: 'riddle', name: '하루 한 단어, 틀림' },
      { id: 'riddle-won', name: '하루 한 단어, 맞힘' },
    ],
  },
  {
    title: '밈 짤',
    note: '장면이 두 배로 촘촘해지고, 터지는 순간 아주 잠깐 멈춰요. 자막은 한 글자씩 박혀요.',
    items: DEFAULT_MEMES.map((m) => ({ id: `meme-${m.id}`, name: m.name })),
  },
]

/* ---------- 폰 하나 ---------- */
const WORD: Word = {
  id: 'reluctant#adjective',
  lemma: 'reluctant',
  pos: 'adjective',
  level: 'B2',
  ko: '꺼리는, 마지못한',
  def: 'not wanting to do something',
  examples: [{ en: 'She was [reluctant] to leave the party early.', ko: '그 사람은 파티에서 일찍 나가기를 꺼렸다.' }],
  collocations: [{ en: 'a [reluctant] smile', ko: '마지못한 미소' }],
  status: 'learning',
} as unknown as Word
const FIGHT = { word: WORD, state: { id: WORD.id, hp: 3, tries: 0 }, misses: 7, snap: null, extra: null, met: true } as unknown as Parameters<typeof BossIntro>[0]['fight']
const RECAP: Parameters<typeof HighlightPanel>[0]['h'] = {
  combo: { n: 14, lemma: 'reluctant' },
  revenge: { lemma: 'approach', why: '세 번 틀렸던 단어예요', more: 2 },
  comment: { nick: '새벽반장', text: '이걸 맞히네 ㅋㅋㅋ' },
  next: [
    { id: 'a', lemma: 'consider', ko: '고려하다' },
    { id: 'b', lemma: 'pattern', ko: '무늬, 양식' },
  ],
}
const NEXT: Parameters<typeof NextSheet>[0]['choices'] = [
  { kind: 'review', reviews: 12 },
  { kind: 'new', topic: 'nature', ids: ['a', 'b', 'c', 'd', 'e'], sample: ['habitat', 'drought'], reviews: 0 },
  { kind: 'go', to: 'riddle' },
]
/** 양쪽이 같은 대사를 뽑게 난수를 맞춘다 */
function seedRandom(seed: number) {
  let s = seed >>> 0
  Math.random = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const noop = () => {}

function Study({ children, bar }: { children?: ReactNode; bar?: ReactNode }) {
  return (
    <div data-hype-root className="flex min-h-dvh flex-col">
      <TopBar title="오늘 학습" onBack={noop} />
      {bar}
      <div className="flex flex-col items-center gap-3 px-6 pt-6 text-center">
        <h2 lang="en" className="font-word text-4xl font-bold">
          reluctant
        </h2>
        <p className="text-md">꺼리는, 마지못한</p>
        <p lang="en" className="text-note text-muted-foreground">
          She was reluctant to leave the party early.
        </p>
      </div>
      {children}
      <div className="flex-1" />
      <div className="action-bar flex gap-2">
        <Button size="lg" variant="outline" className="flex-1">
          어려움
        </Button>
        <Button size="lg" className="flex-1">
          알았어요
        </Button>
      </div>
    </div>
  )
}

/** 글을 써 넣고 확인을 누른다 (사람이 하는 것처럼) */
async function guess(text: string) {
  const el = document.querySelector<HTMLInputElement>('form input')
  if (!el) return
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, text)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  await wait(60)
  el.form?.requestSubmit()
}

function Pane() {
  const [cmd, setCmd] = useState<Cmd | null>(null)
  const [fx, setFx] = useState<BossFx | null>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined
    const on = (e: MessageEvent) => {
      if (e.data?.rate) window.setRate(e.data.rate as number)
      if (!e.data?.scene) return
      const c = e.data as Cmd
      seedRandom(c.seed)
      setMuted(!(c.sound && pane === 'new'))
      clearHype()
      setFx(null)
      setLab({ lab: { boss: true, finale: true, next: true, riddle: true }, labMotion: pane === 'old' ? 'simple' : undefined })
      setCmd(null)
      clearTimeout(t)
      t = setTimeout(() => setCmd(c), 60)
    }
    addEventListener('message', on)
    // 하루 한 단어는 저장된 단어를 읽는다
    void Promise.all([db.words.put(WORD), markCoach('riddle')]).finally(() => {
      setReady(true)
      parent.postMessage({ ready: pane }, '*')
    })
    return () => removeEventListener('message', on)
  }, [])
  const id = cmd?.scene ?? ''
  useEffect(() => {
    if (!cmd) return
    let live = true
    const run = async () => {
      if (id === 'boss-hit' || id === 'boss-guard' || id === 'boss-won') {
        await wait(250)
        if (live) setFx({ id: cmd.seed, ok: id !== 'boss-guard', won: id === 'boss-won', hp: id === 'boss-won' ? 0 : 2 })
      }
      if (id.startsWith('chat')) {
        await wait(250)
        const w = 'reluctant'
        const ev: HypeEv =
          id === 'chat-big' ? { t: 'correct', w, combo: 10, level: 'B2', fast: true } : id === 'chat-bad' ? { t: 'wrong', w, run: 1 } : id === 'chat-boss' ? { t: 'boss', w, ok: true, won: true } : { t: 'correct', w, combo: 3, level: 'B2', hard: true }
        // 가끔 아무 말도 안 하는 때가 있어서, 두 번까지 더 부른다
        for (let i = 0; i < 3 && live; i++) {
          seedRandom(cmd.seed + i)
          hype(ev)
          await wait(900)
          if (document.querySelector('.hype-chat')) break
        }
      }
      if (id === 'next-pick') {
        await wait(1300)
        if (live) document.querySelectorAll<HTMLButtonElement>('[role="dialog"] ul button')[1]?.click()
      }
      if (id === 'recap') {
        await wait(1900)
        if (live) document.querySelector<HTMLButtonElement>('button[aria-expanded="false"]')?.click()
      }
      if (id.startsWith('riddle')) {
        await wait(1200)
        if (live) await guess(id === 'riddle' ? 'relevance' : 'reluctant')
      }
      if (id.startsWith('meme-')) sfx.meme(DEFAULT_MEMES.find((m) => `meme-${m.id}` === id)!.sound)
    }
    void run()
    return () => {
      live = false
    }
  }, [cmd]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return null
  if (!cmd) return <Study />
  const key = cmd.seed
  if (id === 'boss-in')
    return (
      <div className="flex min-h-dvh flex-col">
        <BossIntro key={key} fight={FIGHT} onStart={noop} onSkip={noop} />
      </div>
    )
  if (id === 'boss-bar') return <Study key={key} bar={<BossBar hp={2} graded />} />
  if (id === 'last') return <Study key={key} bar={<LastCardBar />} />
  if (id === 'recap')
    return (
      <div key={key} className="flex min-h-dvh flex-col gap-4 p-4">
        <h2 className="text-title2 font-bold">오늘 학습 끝!</h2>
        <HighlightPanel h={RECAP} boss={{ ok: true, won: false, hp: 2, lemma: 'reluctant' }} />
      </div>
    )
  if (id.startsWith('riddle')) return <Riddle key={key} />
  const meme = DEFAULT_MEMES.find((m) => `meme-${m.id}` === id)
  return (
    <Study key={key}>
      {id.startsWith('chat') && <HypeChat />}
      {id === 'finale' && <Timed ms={2600}><FinaleBurst /></Timed>}
      {fx && <BossResult key={fx.id} fx={fx} onDone={() => setFx(null)} />}
      {id.startsWith('next') && <NextOnce />}
      {meme && (
        <Timed ms={SCENES[meme.id].len * 1000}>
          <div className="pointer-events-none fixed inset-0 z-[38] overflow-hidden">
            <MemeStage scene={meme.id} caption={Object.values(meme.captions).flat()[0]} />
          </div>
        </Timed>
      )}
    </Study>
  )
}
function Timed({ ms, children }: { ms: number; children: ReactNode }) {
  const [on, setOn] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setOn(false), ms)
    return () => clearTimeout(t)
  }, [ms])
  return on ? children : null
}
function NextOnce() {
  const [on, setOn] = useState(true)
  const close = () => setOn(false)
  return on ? <NextSheet choices={NEXT} tired={false} onPlan={close} onGo={close} onHome={close} onClose={close} /> : null
}
function Riddle() {
  const [ok, setOk] = useState<boolean | null>(null)
  useEffect(() => {
    setKV('riddle', { day: dayKey(new Date()), id: WORD.id, guesses: [] }).then(
      () => setOk(true),
      () => setOk(false),
    )
  }, [])
  // 앱 안의 미리보기 창처럼 저장이 막힌 곳
  if (ok === false) return <p className="p-6 pt-24 text-body leading-7 break-keep text-muted-foreground">이 장면은 파일을 크롬에서 바로 열어야 보여요. 다른 장면은 여기서도 볼 수 있어요.</p>
  return ok ? <RiddleScreen onExit={noop} /> : null
}

/* ---------- 두 폰을 나란히 ---------- */
/** 폰 크기 (화면 점) */
const VIEW = { w: 360, h: 700 }
function Shell({ source }: { source: string }) {
  const frames = useRef<Record<string, HTMLIFrameElement | null>>({})
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [rate, setRate] = useState(1)
  const [sound, setSound] = useState(false)
  const [now, setNow] = useState('')
  /** 폰처럼 좁은 화면에서 새 판만 크게 */
  const [solo, setSolo] = useState(false)
  const ready = useRef(new Set<string>())
  const say = (m: object) => Object.values(frames.current).forEach((f) => f?.contentWindow?.postMessage(m, '*'))
  const play = (scene: string, o: { rate?: number; sound?: boolean } = {}) => {
    setNow(scene)
    say({ scene, seed: Date.now() % 1e6, rate: o.rate ?? rate, sound: (o.sound ?? sound) && (o.rate ?? rate) === 1 } satisfies Cmd)
  }
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (!e.data?.ready) return
      ready.current.add(e.data.ready as string)
      if (ready.current.size === 2) play('boss-in')
    }
    addEventListener('message', on)
    return () => removeEventListener('message', on)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const fit = () => {
      const el = box.current
      if (el) setScale(Math.min(1.15, solo ? el.clientWidth / VIEW.w : (el.clientWidth - 16) / 2 / VIEW.w, Math.max(0.42, (innerHeight - 90) / VIEW.h) * (innerWidth < 1024 ? 0.72 : 1)))
    }
    fit()
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [solo])
  const chip = (on: boolean) => 'min-h-10 rounded-full border px-4 text-note font-semibold ' + (on ? 'border-primary bg-primary text-primary-foreground' : 'bg-card')
  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-4 p-4 lg:flex-row lg:items-start lg:gap-6">
      <div ref={box} className="sticky top-0 z-10 flex shrink-0 justify-center gap-4 bg-background py-2 lg:top-4 lg:w-[760px] lg:py-0">
        {(['old', 'new'] as const).map((k) => (
          <figure key={k} className={k === 'old' && solo ? 'hidden' : 'flex flex-col gap-2'}>
            <figcaption className="text-note font-bold">{k === 'old' ? '예전 판' : '촘촘한 판'}</figcaption>
            <div className="overflow-hidden rounded-3xl border-2" style={{ width: VIEW.w * scale, height: VIEW.h * scale }}>
              <iframe
                title={k === 'old' ? '예전 판' : '촘촘한 판'}
                ref={(el) => void (frames.current[k] = el)}
                srcDoc={source.replace('<head>', `<head><script>window.PANE='${k}'</script>`)}
                style={{ width: VIEW.w, height: VIEW.h, border: 0, scale: String(scale), transformOrigin: '0 0' }}
              />
            </div>
          </figure>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h1 className="text-title2 font-bold break-keep">도파민 모드 움직임 견주기</h1>
          <p className="text-note leading-6 break-keep text-muted-foreground">아래에서 장면을 누르면 두 폰이 같은 순간에 같은 대사로 움직여요. 느리게 보면 차이가 잘 보여요.</p>
          <div className="flex flex-wrap gap-2">
            {([[1, '보통 빠르기'], [0.25, '4배 느리게'], [0.1, '10배 느리게']] as const).map(([r, name]) => (
              <button
                key={r}
                className={chip(rate === r)}
                onClick={() => {
                  setRate(r)
                  if (now) play(now, { rate: r })
                  else say({ rate: r })
                }}
              >
                {name}
              </button>
            ))}
            <button
              className={chip(sound)}
              aria-pressed={sound}
              onClick={() => {
                setSound(!sound)
                if (now) play(now, { sound: !sound })
              }}
            >
              {sound ? '소리 켜짐 (보통 빠르기에서만)' : '소리 꺼짐'}
            </button>
            <button className={chip(solo)} aria-pressed={solo} onClick={() => setSolo(!solo)}>
              촘촘한 판만 크게
            </button>
          </div>
        </div>
        {GROUPS.map((g) => (
          <section key={g.title} className="flex flex-col gap-2">
            <h2 className="text-md font-bold">{g.title}</h2>
            <p className="text-meta leading-5 break-keep text-muted-foreground">{g.note}</p>
            <div className="flex flex-wrap gap-2">
              {g.items.map((x) => (
                <button key={x.id} className={chip(now === x.id)} onClick={() => play(x.id)}>
                  {x.name}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}

const root = document.getElementById('fine')!
// 두 폰은 이 페이지 자신을 다시 연 것이다. 그리기 전에 떠 둔다
const source = '<!doctype html>' + document.documentElement.outerHTML
createRoot(root).render(pane ? <Pane /> : <Shell source={source} />)
