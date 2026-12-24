import { useEffect, useState } from 'react'
import { KiwiStage, type KiwiPool } from './KiwiStage'
import { cachedParty } from './clawd'
import { cn } from '@/lib/utils'

export type BuddyPos = 'top' | 'right' | 'left' | 'off'
export type BuddyShow = 'always' | 'react'
export type BuddyReact = { pool: KiwiPool; id: number; text?: string }

/*
 * 학습 중 떠 있는 친구 (키위 · Clawd). 맞히면 폴짝, 틀리면 깜짝, 연속 정답이면 춤.
 * 아래 칩: 평소엔 짧은 응원이 돌아가고, 반응할 땐 잠깐 한마디(「🎉 정답!」·「😅 아깝다」).
 * 위치(위 가운데 · 오른쪽 위 · 왼쪽 아래)와 나오는 때(늘 · 반응할 때만)는 설정에서.
 * 누르기는 막지 않는다 (아래 카드·단추를 그대로 누를 수 있게).
 */
/** 이만큼 답이 없으면 친구가 기다리는 몸짓을 한 번 한다 */
export const WAIT_MS = 25_000

const IDLE = ['💪 할 수 있어요', '📚 한 장씩 차근차근', '✨ 좋은 흐름이에요', '☕ 쉬엄쉬엄 해요', '🧠 떠올리면 남아요', '🙌 같이 가요', '🌱 조금씩 자라요', '🐢 느려도 괜찮아요', '🔁 틀려도 또 나와요', '👀 천천히 읽어 봐요', '😏 이건 알잖아요', '🎯 하나씩 맞혀 가요']

export function StudyBuddy({ pos, show, react }: { pos: BuddyPos; show: BuddyShow; react?: BuddyReact }) {
  const [visible, setVisible] = useState(show === 'always')
  // 홈 친구가 두 종류 이상이면 학습 중에도 둘이 응원한다 (12/8)
  const both = new Set(cachedParty()).size >= 2
  const [say, setSay] = useState<string | null>(null)
  // 평소 칩: 8초마다 다른 응원
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 8000)
    return () => clearInterval(t)
  }, [])
  const idle = IDLE[tick % IDLE.length]

  useEffect(() => {
    if (!react) return
    setSay(react.text ?? null)
    if (show === 'react') setVisible(true)
    const t1 = setTimeout(() => setSay(null), 1800)
    const t2 = show === 'react' ? setTimeout(() => setVisible(false), 2600) : undefined
    return () => {
      clearTimeout(t1)
      if (t2) clearTimeout(t2)
    }
  }, [react?.id, show]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => setVisible(show === 'always'), [show])

  // 기다림 (12/25): 한동안 답이 없으면 한 번만 발을 까딱이거나 흥얼거린다. 재촉이 아니라 곁에 있다는 표시라 말은 붙이지 않는다.
  // 답이 오면(react 가 바뀌면) 다시 센다. 「반응할 때만」이면 숨어 있으니 하지 않는다
  const [waiting, setWaiting] = useState<BuddyReact | null>(null)
  useEffect(() => {
    setWaiting(null)
    if (show !== 'always') return
    const t = setTimeout(() => setWaiting({ pool: 'wait', id: -Date.now() }), WAIT_MS)
    return () => clearTimeout(t)
  }, [react?.id, show])
  const act = waiting ?? react

  // 글을 쓰는 동안(키보드가 열림)엔 입력칸 오른쪽 끝에 작게 앉는다 — 화면이 줄어 떠 있는 친구가 문장을 가리지 않게
  const [field, setField] = useState<{ top: number; height: number; right: number } | null>(null)
  useEffect(() => {
    // 슬라이더(range)는 글 쓰는 칸이 아니다 (12/24 QA: 채점 슬라이더를 누르면 친구가 막대 오른쪽 끝으로 옮겨 앉아 「바로 앎」 쪽을 가렸다)
    const isField = (el: Element | EventTarget | null): el is HTMLElement =>
      el instanceof HTMLElement && ((el.tagName === 'INPUT' && (el as HTMLInputElement).type !== 'range') || el.tagName === 'TEXTAREA' || el.isContentEditable)
    const measure = () => {
      const el = document.activeElement
      if (!isField(el)) return setField(null)
      const r = el.getBoundingClientRect()
      setField({ top: r.top, height: r.height, right: r.right })
    }
    const later = () => setTimeout(measure, 60)
    const vv = window.visualViewport
    document.addEventListener('focusin', later)
    document.addEventListener('focusout', later)
    vv?.addEventListener('resize', measure)
    vv?.addEventListener('scroll', measure)
    window.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('resize', measure)
      document.removeEventListener('focusin', later)
      document.removeEventListener('focusout', later)
      vv?.removeEventListener('resize', measure)
      vv?.removeEventListener('scroll', measure)
      window.removeEventListener('scroll', measure)
    }
  }, [])

  // 위 가운데 (12/13): 위 막대 안에 있으면 문제 모양 칩·소리 단추를 덮어서, 막대 바로 아래 진행 막대 위에 세운다 (칩은 옆에)
  const [barBottom, setBarBottom] = useState<number | null>(null)
  useEffect(() => {
    if (pos !== 'top') return
    const measure = () => {
      const hd = document.querySelector('header.top-bar')
      if (hd) setBarBottom(hd.getBoundingClientRect().bottom)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [pos])

  // 화면을 내리면 위 가운데 친구는 숨는다 (12/14 폰 사진): 자리로 비워 둔 칸은 글과 같이 올라가는데 친구는 떠 있어서,
  // 긴 뜻 카드를 내리면 친구가 단어 · 그림을 덮었다. 맨 위로 돌아오면 다시 나온다
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    if (pos !== 'top') return
    const onScroll = () => setScrolled(window.scrollY > 16)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [pos])

  // 투명도로만 숨긴 동안엔 무대 그리기를 멈춘다 (12/20 D25: 「반응할 때만」·스크롤로 숨긴 친구가 안 보이는데도 계속 그리던 것)
  // 사라지는 0.3초 동안은 움직이게 두었다가 멈춘다. 반응이 오면 visible 이 먼저 켜지므로 바로 다시 돈다
  const hidden = !visible || (pos === 'top' && scrolled)
  const [paused, setPaused] = useState(hidden)
  useEffect(() => {
    if (!hidden) return setPaused(false)
    const t = setTimeout(() => setPaused(true), 350)
    return () => clearTimeout(t)
  }, [hidden])

  if (pos === 'off') return null
  if (field) {
    const h = 44
    return (
      <div
        aria-hidden
        className="pointer-events-none fixed z-30"
        style={{ top: field.top + (field.height - h) / 2, right: Math.max(4, window.innerWidth - field.right + 6), width: both ? 112 : 64, height: h }}
      >
        <KiwiStage count={both ? 2 : 1} height={h} scale={1.25} react={act} buddy seated />
      </div>
    )
  }
  const top = pos === 'top'
  const place =
    top
      ? 'left-[calc(50%+var(--shift))] -translate-x-1/2 flex-row items-center gap-1'
      : pos === 'right'
        ? 'top-[calc(env(safe-area-inset-top)+60px)] right-[calc(var(--gutter-r)+8px)]'
        : 'bottom-36 left-[calc(var(--gutter-l)+8px)]'
  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none fixed z-30 flex transition-[opacity,translate] duration-300',
        top ? '' : 'flex-col items-center',
        place,
        visible && !(top && scrolled) ? 'opacity-100' : 'translate-y-2 opacity-0',
      )}
      // 위 막대 아랫여백(8px)에 살짝 걸쳐 선다
      style={top ? { top: (barBottom ?? 64) - 8 } : undefined}
    >
      {/* 「둘 다」면 키위와 클라드가 나란히 */}
      {/* 친구 그림은 크기가 px 로 정해져 있으니 자리도 px: rem 이면 글자를 키울 때 말풍선이 이모지만 남을 만큼 좁아졌다 (12/23) */}
      <div className={cn(both ? 'w-[160px]' : 'w-[96px]', top && 'shrink-0')}>
        <KiwiStage count={both ? 2 : 1} height={60} scale={1.25} react={act} buddy paused={paused} />
      </div>
      {/* 칩: 평소엔 돌아가며 짧은 응원, 반응할 땐 한마디 (이모지 + 짧은 말) */}
      <span
        key={say ?? idle}
        className={cn(
          'card-in truncate rounded-full border px-3 py-0.5 text-cap font-semibold shadow-lg backdrop-blur',
          top ? (both ? '-ml-[20px] max-w-[min(11rem,calc(var(--free)-208px))]' : '-ml-[12px] max-w-[min(11rem,calc(var(--free)-160px))]') : '-mt-1 max-w-44',
          say ? 'border-primary/40 bg-secondary/95 text-secondary-foreground' : 'bg-card/90 text-muted-foreground',
        )}
      >
        {say ?? idle}
      </span>
    </div>
  )
}
