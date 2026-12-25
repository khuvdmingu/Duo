// 감성 요소 고르기 (12/25): npm run dev 뒤 /dev/feel.html
//   새 몸짓, 화면 효과, 효과음을 한 화면에서 보고 듣고 「별로」를 고른다. 앱 코드를 그대로 쓴다 (따로 만든 흉내가 아니다)
//   파일 하나로 뽑기: node scripts/feel-pick.mjs <나올.html> [그림 목록.json]   (그림 목록을 주면 코덱스 그림도 파일 안에 담아 같이 고른다)
//   ?light=1 밝은 화면
import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import '@/index.css'
import { CHARACTERS, CHARACTER_NAME, CLAWD_MOVES, CLAWD_MOVE_NAME, clawdMovePose, drawClawd, type ClawdMove, type PixelKind } from '@/components/clawd'
import { FEEL_MOMENTS } from '@/components/clawdFeel'
import { FX_MS, FX_NAME, FX_WHEN, MomentFx, type FxKind } from '@/components/MomentFx'
import { FEEL, feelSfx, type FeelCue, type FeelSound } from '@/lib/feelSfx'
import { sfx } from '@/lib/sfx'

declare global {
  interface Window {
    /** 파일 하나로 뽑을 때 scripts/feel-pick.mjs 가 심는다: 코덱스 그림 목록 (src = 파일 안에 담은 그림) */
    FEEL_ART?: { base: string; groups: { title: string; note: string; wide?: boolean; items: { file: string; name: string; src?: string }[] }[] }
  }
}

if (new URLSearchParams(location.search).get('light')) document.documentElement.dataset.theme = 'light'
const REDUCE = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const KINDS = CHARACTERS.filter((k): k is PixelKind => k !== 'kiwi' && k !== 'plant' && k !== 'both')
const nameOf = (m: ClawdMove) => CLAWD_MOVE_NAME[m] ?? m

/* ---------- 고른 것 (이 브라우저에 남는다) ---------- */
type Marks = Record<string, 'bad' | 'use'>
const KEY = 'duo.feel.pick'
const loadMarks = (): Marks => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Marks
  } catch {
    return {}
  }
}

/* ---------- 몸짓 그리기: 화면의 모든 무대를 시계 하나로 돌린다 ---------- */
const draws = new Set<(now: number) => void>()
let ticking = false
function tick(now: number) {
  for (const f of draws) f(now)
  if (draws.size && !REDUCE) requestAnimationFrame(tick)
  else ticking = false
}
function addDraw(f: (now: number) => void) {
  draws.add(f)
  if (REDUCE) f(performance.now())
  else if (!ticking) {
    ticking = true
    requestAnimationFrame(tick)
  }
  return () => void draws.delete(f)
}

/**
 * 몸짓 무대. loop 면 되풀이(사이에 0.8초 서 있음), 아니면 playId 가 바뀔 때 한 번.
 * 움직임 줄이기면 몸짓의 가운데 장면 하나만 보인다.
 */
function Stage({ move, kind, playId = 0, loop = false, w = 240, h = 150, px = 6 }: { move: ClawdMove | null; kind: PixelKind; playId?: number; loop?: boolean; w?: number; h?: number; px?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const d = Math.min(2, Math.round(window.devicePixelRatio || 1))
    cv.width = w * d
    cv.height = h * d
    const c = cv.getContext('2d')!
    const t0 = performance.now()
    const T = move ? CLAWD_MOVES[move] : 0
    return addDraw((now) => {
      const el = (now - t0) / 1000
      let t = loop ? el % (T + 0.8) : el
      if (REDUCE) t = T * 0.45
      const on = !!move && t < T && (loop || playId > 0 || REDUCE)
      const r = on ? clawdMovePose(move!, t, 0) : { pose: { blink: el % 3.4 < 0.13 }, lift: 0 }
      c.clearRect(0, 0, cv.width, cv.height)
      c.fillStyle = 'rgba(0,0,0,0.22)'
      c.beginPath()
      c.ellipse(cv.width * 0.45, cv.height - 10 * d, px * d * 7, px * d * 0.7, 0, 0, Math.PI * 2)
      c.fill()
      drawClawd(c, cv.width * 0.45, cv.height - 10 * d - (r.lift * px * d) / 0.075, px * d, r.pose, 1, kind)
    })
  }, [move, kind, playId, loop, w, h, px])
  // 좁은 화면에서는 칸에 맞춰 줄어든다
  return <canvas ref={ref} aria-hidden style={{ width: w, maxWidth: '100%', aspectRatio: `${w} / ${h}`, imageRendering: 'pixelated' }} />
}

/* ---------- 작은 부품 ---------- */
const btn = 'inline-flex min-h-11 items-center justify-center rounded-full border px-4 text-sm font-semibold transition-colors'
function Chip({ on, onClick, children, tone = 'plain' }: { on?: boolean; onClick: () => void; children: ReactNode; tone?: 'plain' | 'bad' | 'use' }) {
  const lit = tone === 'bad' ? 'border-danger bg-danger/15 text-danger' : tone === 'use' ? 'border-success bg-success/15 text-success' : 'border-primary bg-primary/15 text-primary'
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`${btn} ${on ? lit : 'bg-card text-muted-foreground'}`}>
      {children}
    </button>
  )
}
function Section({ title, lead, children }: { title: string; lead: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-bold">{title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{lead}</p>
      </div>
      {children}
    </section>
  )
}
function Card({ title, sub, children, foot }: { title: string; sub?: string; children: ReactNode; foot: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border bg-card p-3">
      <div className="flex min-h-33 items-center justify-center overflow-hidden rounded-xl bg-background">{children}</div>
      <div>
        <p className="text-sm font-semibold">{title}</p>
        {sub && <p className="text-xs leading-snug text-muted-foreground">{sub}</p>}
      </div>
      <div className="mt-auto flex flex-wrap gap-2">{foot}</div>
    </div>
  )
}

/* ---------- 한꺼번에 보기: 순간을 누르면 몸짓, 화면 효과, 소리가 같이 나온다 ---------- */
type Scene = { key: string; label: string; pool?: string; fx?: FxKind; n?: number; mark?: 'ok' | 'no'; sound: () => void; say?: string; where: string }
const SCENES: Scene[] = [
  { key: 'cheer', label: '맞혔을 때', pool: 'cheer', fx: 'correct', mark: 'ok', sound: () => sfx.correct(), say: '🎉 정답!', where: '학습 화면' },
  { key: 'relief', label: '겨우 맞혔을 때', pool: 'relief', fx: 'relief', mark: 'ok', sound: () => feelSfx.cue('relief'), say: '😌 휴, 맞았다', where: '학습 화면' },
  { key: 'sorry', label: '틀렸을 때', pool: 'sorry', fx: 'wrong', mark: 'no', sound: () => sfx.wrong(), say: '🙂 괜찮아요', where: '학습 화면' },
  { key: 'combo3', label: '3연속', pool: 'combo', fx: 'combo', n: 3, mark: 'ok', sound: () => sfx.combo(3), say: '🔥 3연속!', where: '학습 화면' },
  { key: 'combo20', label: '20연속', pool: 'combo', fx: 'combo', n: 20, mark: 'ok', sound: () => sfx.combo(20), say: '🔥 20연속!', where: '학습 화면' },
  { key: 'regain', label: '아까 틀린 것을 맞힘', pool: 'cheer', sound: () => feelSfx.cue('regain'), say: '🔁 이번엔 맞혔어요', where: '판 끝 「한 번 더」' },
  { key: 'turn', label: '카드 넘김', fx: 'turn', sound: () => feelSfx.cue('turn'), where: '학습 화면' },
  { key: 'stage', label: '단계 넘어감', fx: 'stage', sound: () => sfx.stage(), where: '학습 화면 안내' },
  { key: 'goal', label: '목표를 채움', pool: 'goal', fx: 'goal', sound: () => feelSfx.cue('goal'), where: '끝 화면 (오늘 첫 판)' },
  { key: 'back', label: '오래 쉬다 돌아옴', pool: 'back', sound: () => feelSfx.cue('back'), say: '🥹 보고 싶었어요!', where: '홈' },
  { key: 'wait', label: '기다릴 때', pool: 'wait', sound: () => {}, where: '학습 화면 (25초쯤 답이 없을 때, 소리 없음)' },
]
function Together({ kind }: { kind: PixelKind }) {
  const [now, setNow] = useState<{ s: Scene; id: number; move: ClawdMove | null } | null>(null)
  const turn = useRef(0)
  const fire = (s: Scene) => {
    const list = FEEL_MOMENTS.find((x) => x.key === s.pool)?.moves ?? []
    const move = list.length ? list[turn.current++ % list.length] : null
    s.sound()
    setNow({ s, id: Date.now(), move })
  }
  const s = now?.s
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,360px)_1fr]">
      {/* 흉내 낸 학습 화면: 위에 친구와 한마디, 가운데 카드, 그 위에 정답 표시 */}
      <div className="relative mx-auto flex h-105 w-full max-w-90 flex-col overflow-hidden rounded-[28px] border bg-background">
        {s?.fx === 'stage' && <MomentFx kind="stage" id={now!.id} />}
        <div className="flex items-end justify-center gap-1 pt-3">
          <Stage move={now?.move ?? null} kind={kind} playId={now?.id ?? 0} w={150} h={104} px={3} />
          {s?.say && (
            <span key={now!.id} className="card-in mb-3 -ml-6 rounded-full border border-primary/40 bg-secondary/95 px-3 py-0.5 text-xs font-semibold text-secondary-foreground">
              {s.say}
            </span>
          )}
        </div>
        <div key={s?.fx === 'turn' ? now!.id : 'card'} className={`relative mx-4 mb-4 flex flex-1 flex-col gap-3 overflow-hidden rounded-2xl border bg-card p-5 ${s?.fx === 'turn' ? 'card-in' : ''}`}>
          <p lang="en" className="text-2xl font-bold">
            reluctant
          </p>
          <p className="text-sm text-muted-foreground">꺼리는, 마지못해 하는</p>
          <p lang="en" className="mt-auto text-sm leading-relaxed">
            She was reluctant to leave.
          </p>
          {s?.fx === 'turn' && <MomentFx kind="turn" id={now!.id} />}
        </div>
        {s && s.fx && s.fx !== 'stage' && s.fx !== 'turn' && (
          <div key={now!.id} className={`pointer-events-none absolute left-1/2 size-16 -translate-x-1/2 ${s.fx === 'goal' ? 'top-[44%]' : 'top-[52%]'}`}>
            <MomentFx kind={s.fx} id={now!.id} n={s.n} />
            {s.mark && (
              <div className={`flash-pop flex size-16 items-center justify-center rounded-full text-3xl font-bold text-background shadow-lg ${s.mark === 'ok' ? 'bg-success' : 'bg-danger'}`}>{s.mark === 'ok' ? '✓' : '✕'}</div>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {SCENES.map((x) => (
            <Chip key={x.key} on={s?.key === x.key} onClick={() => fire(x)}>
              {x.label}
            </Chip>
          ))}
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {s ? (
            <>
              <b className="text-foreground">{s.label}</b>: {s.where}에서 나와요.
              {now?.move && <> 몸짓은 「{nameOf(now.move)}」. 같은 단추를 다시 누르면 다음 몸짓이 나와요.</>}
            </>
          ) : (
            '단추를 누르면 그 순간의 몸짓, 화면 효과, 소리가 앱에서처럼 같이 나와요. 소리는 처음 누를 때부터 들려요.'
          )}
        </p>
      </div>
    </div>
  )
}

/* ---------- 화면 효과 하나씩 ---------- */
function FxDemo({ kind }: { kind: FxKind }) {
  const [id, setId] = useState(1)
  // 처음 한 번은 화면에 들어올 때, 그 뒤로는 3초마다 되풀이
  useEffect(() => {
    if (REDUCE) return
    const t = setInterval(() => setId((n) => n + 1), Math.max(2600, FX_MS[kind] + 1800))
    return () => clearInterval(t)
  }, [kind])
  const center = kind !== 'stage' && kind !== 'turn'
  return (
    <button type="button" aria-label={`${FX_NAME[kind]} 다시 보기`} onClick={() => setId((n) => n + 1)} className="relative flex h-33 w-full items-center justify-center">
      {center ? (
        <div className="relative size-16">
          <MomentFx kind={kind} id={id} n={kind === 'combo' ? 10 : undefined} />
          <div className={`flex size-16 items-center justify-center rounded-full text-3xl font-bold text-background ${kind === 'wrong' ? 'bg-danger' : kind === 'goal' ? 'bg-warning/20 text-foreground' : 'bg-success'}`}>
            {kind === 'wrong' ? '✕' : kind === 'goal' ? '🔥' : '✓'}
          </div>
        </div>
      ) : (
        <div className="relative mx-4 flex h-24 w-full flex-col justify-center gap-2 overflow-hidden rounded-2xl border bg-card px-4 text-left">
          <MomentFx kind={kind} id={id} />
          <span lang="en" className="text-lg font-bold">
            harvest
          </span>
          <span className="text-xs text-muted-foreground">{kind === 'stage' ? '새 단어 5개, 먼저 훑어볼게요' : '수확, 거두다'}</span>
        </div>
      )}
    </button>
  )
}

/* ---------- 화면 ---------- */
const OLD: { name: string; play: () => void }[] = [
  { name: '정답', play: () => sfx.correct() },
  { name: '오답', play: () => sfx.wrong() },
  { name: '연속 5', play: () => sfx.combo(5) },
  { name: '단계 시작', play: () => sfx.stage() },
  { name: '한 판 끝', play: () => sfx.done() },
]
function App() {
  const [kind, setKind] = useState<PixelKind>('clawd')
  const [marks, setMarks] = useState<Marks>(loadMarks)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(marks))
    } catch {
      // 저장소를 못 쓰면 이번에만 기억한다
    }
  }, [marks])
  const set = (id: string, v: 'bad' | 'use') => setMarks((m) => {
    const next = { ...m }
    if (next[id] === v) delete next[id]
    else next[id] = v
    return next
  })
  // 컴포넌트로 두면 그릴 때마다 새로 붙어서 누른 단추가 초점을 잃는다. 그래서 함수로 부른다
  const badChip = (id: string) => (
    <Chip tone="bad" on={marks[id] === 'bad'} onClick={() => set(id, 'bad')}>
      별로
    </Chip>
  )
  const art = window.FEEL_ART
  const bad = Object.entries(marks).filter(([, v]) => v === 'bad').map(([k]) => k)
  const use = Object.entries(marks).filter(([, v]) => v === 'use').map(([k]) => k)
  const report = [`[Duo 감성 요소 고르기]`, `별로 ${bad.length}개${bad.length ? ': ' + bad.join(', ') : ''}`, ...(art ? [`앱에 넣을 그림 ${use.length}장${use.length ? ': ' + use.join(', ') : ''}`] : [])].join('\n')
  const copy = () => {
    void navigator.clipboard?.writeText(report).then(
      () => setCopied(true),
      () => setCopied(false),
    )
  }
  return (
    <div className="mx-auto flex max-w-275 flex-col gap-12 px-4 py-8 break-keep text-foreground">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Duo 감성 요소 고르기</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          12월 25일에 만든 몸짓 {FEEL_MOMENTS.reduce((n, x) => n + x.moves.length, 0)}가지, 화면 효과 {Object.keys(FX_MS).length}가지, 효과음 {Object.keys(FEEL).length}가지
          {art ? `, 코덱스 그림 ${art.groups.reduce((n, g) => n + g.items.length, 0)}장` : ''}이에요. 마음에 안 드는 것에 「별로」를 누르고, 맨 아래 목록을 복사해서 보내 주세요. 표시가 없는 것은 그대로 둬요.
        </p>
        {REDUCE && <p className="text-sm font-semibold text-warning">이 기기는 움직임 줄이기가 켜져 있어요. 앱에서처럼 몸짓은 멈춘 장면만 보이고 화면 효과는 나오지 않아요.</p>}
      </header>

      <Section title="친구 고르기" lead="몸짓은 어느 친구로도 나와요. 여기서 고른 친구로 아래 몸짓이 모두 바뀌어요.">
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <Chip key={k} on={kind === k} onClick={() => setKind(k)}>
              {CHARACTER_NAME[k]}
            </Chip>
          ))}
        </div>
      </Section>

      <Section title="한꺼번에 보기" lead="순간을 누르면 몸짓, 화면 효과, 소리가 앱에서처럼 같이 나와요.">
        <Together kind={kind} />
      </Section>

      <Section title="몸짓" lead="순간마다 다른 몸짓이 나와요. 원래 있던 몸짓과 섞여서, 맞혔을 때와 연속 정답에서는 세 번에 한 번쯤, 돌아왔을 때와 목표를 채웠을 때는 세 번에 두 번쯤 새 몸짓이 나와요.">
        {FEEL_MOMENTS.map((x) => (
          <div key={x.key} className="grid gap-2 md:grid-cols-[180px_1fr] md:gap-4">
            <h3 className="text-base font-bold">
              {x.name}
              <span className="block text-sm font-normal text-muted-foreground">{x.when}</span>
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {x.moves.map((m) => (
                <Card key={m} title={nameOf(m)} sub={`${CLAWD_MOVES[m]}초`} foot={badChip(`몸짓 ${nameOf(m)}`)}>
                  <Stage move={m} kind={kind} loop />
                </Card>
              ))}
            </div>
          </div>
        ))}
      </Section>

      <Section title="화면 효과" lead="코드로만 움직여요. 누르면 다시 보여요. 움직임 줄이기를 켠 기기에서는 나오지 않아요.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {(Object.keys(FX_MS) as FxKind[]).map((k) => (
            <Card key={k} title={FX_NAME[k]} sub={`${FX_WHEN[k]} (${(FX_MS[k] / 1000).toFixed(1)}초)`} foot={badChip(`효과 ${FX_NAME[k]}`)}>
              <FxDemo kind={k} />
            </Card>
          ))}
        </div>
      </Section>

      <Section title="효과음" lead="평소 학습 흐름에서 소리가 없던 순간을 채웠어요. 전부 코드로 만든 소리이고, 「소리 끄기」를 켜면 나지 않아요. 기다릴 때는 재촉처럼 들릴 수 있어서 소리를 넣지 않았어요.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(Object.entries(FEEL) as [FeelCue, FeelSound][]).map(([k, x]) => (
            <div key={k} className="flex flex-col gap-2 rounded-2xl border bg-card p-3">
              <p className="text-sm font-semibold">{x.name}</p>
              <p className="text-xs leading-snug text-muted-foreground">
                {x.when} ({x.len}초)
              </p>
              <div className="mt-auto flex flex-wrap gap-2">
                <Chip onClick={() => feelSfx.cue(k)}>▶ 듣기</Chip>
                {badChip(`소리 ${x.name}`)}
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">원래 있던 소리와 견줘 듣기</span>
          {OLD.map((o) => (
            <Chip key={o.name} onClick={o.play}>
              ▶ {o.name}
            </Chip>
          ))}
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">주접 채팅 효과음 23가지는 「별로」로 표시된 것이 없어서 그대로 두었어요.</p>
      </Section>

      {art && (
        <Section title="코덱스 그림" lead="아직 앱에 넣지 않았어요. 앱에 넣고 싶은 그림에 「넣기」를 눌러 주세요. 표시가 없으면 넣지 않아요.">
          {art.groups.map((g) => (
            <div key={g.title} className="flex flex-col gap-2">
              <h3 className="text-base font-bold">
                {g.title} <span className="text-sm font-normal text-muted-foreground">{g.note}</span>
              </h3>
              <div className={g.wide ? 'grid grid-cols-2 gap-3 md:grid-cols-4' : 'grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-9'}>
                {g.items.map((it) => (
                  <div key={it.file} className="flex flex-col gap-2 rounded-2xl border bg-card p-2">
                    <img src={it.src ?? art.base + it.file} alt="" loading="lazy" className={`w-full rounded-xl ${g.wide ? '' : 'aspect-square bg-[#14171d] object-contain'}`} />
                    <p className="text-xs font-semibold">{it.name}</p>
                    <div className="mt-auto flex flex-wrap gap-1">
                      <Chip tone="use" on={marks[`그림 ${it.name}`] === 'use'} onClick={() => set(`그림 ${it.name}`, 'use')}>
                        넣기
                      </Chip>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </Section>
      )}

      <Section title="고른 것 보내기" lead="아래 글을 복사해서 Duo 세션에 붙여 넣어 주세요. 이 브라우저에 저장되니 창을 닫아도 남아요.">
        <pre className="rounded-2xl border bg-card p-4 text-sm leading-relaxed whitespace-pre-wrap">{report}</pre>
        <div className="flex flex-wrap items-center gap-2">
          <Chip onClick={copy}>목록 복사</Chip>
          <Chip onClick={() => setMarks({})}>표시 모두 지우기</Chip>
          {copied && <span className="text-sm text-success">복사했어요</span>}
        </div>
      </Section>
    </div>
  )
}

// 앱의 #root 는 폰 너비로 묶여 있어서 따로 둔 자리에 붙인다
createRoot(document.getElementById('feel')!).render(<App />)
