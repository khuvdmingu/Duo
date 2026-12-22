import type { Level } from '@/data/types'
import * as L from './hypeLines'
import { hypeTones } from './lab'
import type { TonePack } from './tones'

/*
 * 도파민 모드 「주접 채팅」(12/13): 학습 중 일어난 일을 받아, 가짜 시청자 채팅·하트·도장 글씨·이모지 비·후원 알림을 짠다.
 * 화면은 HypeChat.tsx 가 그린다 (켜져 있을 때만 구독하니, 꺼져 있으면 hype() 는 아무 일도 안 한다).
 *
 * 질리지 않게: 작은 반응은 거의 매번, 큰 폭발은 연속 정답 마디·확신 적중·복수·황금 카드, 그리고 가끔 아무 때나(예측 못 하게).
 * 틀렸을 때: 놀림은 늘 편들기 답글과 짝. 잇달아 3번 넘게 틀리면 놀림은 멈추고 응원만.
 * 🤖 시청자는 이름 없이 이모지로만 나온다 (GPT식 아첨 말투).
 * 말투(12/22): 인방, 주접 팬, 축구 중계, 사극, 홈쇼핑 (tones/). 설정에서 고르고, 여러 개면 반응마다 하나씩 뽑는다.
 */
export type HypeEv =
  | { t: 'correct'; w: string; level?: Level | null; combo: number; fast?: boolean; hard?: boolean; bet?: boolean; comeback?: boolean }
  | { t: 'wrong'; w: string; run: number; bet?: boolean }
  | { t: 'known'; w: string }
  | { t: 'learn'; w: string }
  | { t: 'reveal'; w: string }
  | { t: 'rare'; rarity: 'gold' | 'shine' }
  | { t: 'done' }

export interface HypeLine {
  nick: string
  text: string
  bot?: boolean
  /** 앞 줄에 단 답글 (ㄴ) */
  reply?: boolean
}

export interface HypeShow {
  lines: HypeLine[]
  /** 오른쪽에서 떠오르는 하트 수 */
  hearts: number
  heartSet: 'love' | 'pat'
  stamp?: { text: string; tone: 'good' | 'bad' | 'gold' }
  rain?: readonly string[]
  donate?: { nick: string; amount: number; msg: string; gift: TonePack['gift'] }
  /** 채팅 위 빨간 딱지 (말투마다 다름) */
  badge: string
  /** 큰 폭발 (번쩍·뿔피리 소리) */
  big?: boolean
  /** 시청자 수를 올린다 */
  viewers?: number
}

const subs = new Set<(s: HypeShow) => void>()

/** HypeChat 이 듣는다 */
export function onHype(f: (s: HypeShow) => void) {
  subs.add(f)
  return () => void subs.delete(f)
}

const clearSubs = new Set<() => void>()

/** 남은 채팅을 지우라는 신호를 듣는다 (HypeChat) */
export function onHypeClear(f: () => void) {
  clearSubs.add(f)
  return () => void clearSubs.delete(f)
}

/** 남아 있는 채팅을 흐리게 지운다 (12/21: 앞 카드 칭찬이 새 카드의 채점처럼 보이던 것) */
export function clearHype() {
  clearSubs.forEach((f) => f())
}

const evSubs = new Set<(ev: HypeEv) => void>()

/** 일 자체를 듣는다 (밈 짤 모드 MemePop, 12/13) — 채팅이 꺼져 있어도 온다 */
export function onHypeEvent(f: (ev: HypeEv) => void) {
  evSubs.add(f)
  return () => void evSubs.delete(f)
}

/** 학습 화면 곳곳에서 부른다. 채팅·밈 짤이 안 떠 있으면(도파민 모드 꺼짐) 아무것도 안 한다 */
export function hype(ev: HypeEv) {
  evSubs.forEach((f) => f(ev))
  if (!subs.size) return
  const tones = hypeTones()
  const P = tones[Math.floor(Math.random() * tones.length)]
  const show = plan(ev, P)
  if (!show) return
  subs.forEach((f) => f({ ...show, badge: P.badge }))
}

// ── 고르기: 같은 대사가 금방 다시 나오지 않게 (묶음 크기의 60% 동안은 건너뜀) ──
type Ctx = { w?: string; combo?: number }
const recent = new Map<readonly string[], number[]>()
/** 단어·연속 수가 없는 순간(황금 카드·한 판 끝 등)엔 {w}·{n} 이 든 대사를 건너뛴다 */
function pick(pool: readonly string[], ev: { w?: string; combo?: number } = {}): string {
  const usable = (s: string) => (ev.w || !s.includes('{w}')) && (ev.combo !== undefined || !s.includes('{n}'))
  const seen = recent.get(pool) ?? []
  const ok = pool.map((_, i) => i).filter((i) => usable(pool[i]))
  const all = ok.length ? ok : pool.map((_, i) => i)
  const free = all.filter((i) => !seen.includes(i))
  const from = free.length ? free : all
  const i = from[Math.floor(Math.random() * from.length)]
  recent.set(pool, [...seen, i].slice(-Math.max(1, Math.floor(pool.length * 0.6))))
  return pool[i]
}
const chance = (p: number) => Math.random() < p
const fill = (s: string, ev: { w?: string; combo?: number }) => s.replaceAll('{w}', ev.w ?? '').replaceAll('{n}', String(ev.combo ?? '')).replace(/\s{2,}/g, ' ').trim()

let lastNick = ''
function nick(P: TonePack): string {
  let n = P.nicks[Math.floor(Math.random() * P.nicks.length)]
  if (n === lastNick) n = P.nicks[(P.nicks.indexOf(n) + 1) % P.nicks.length]
  lastNick = n
  return n
}
const sayAs = (P: TonePack, pool: readonly string[], ev: Ctx): HypeLine => ({ nick: nick(P), text: fill(pick(pool, ev), ev) })
const bot = (pool: readonly string[], ev: { w?: string } = {}): HypeLine => ({ nick: L.BOT_NICK, text: fill(pick(pool, ev), ev), bot: true })
const night = () => {
  const h = new Date().getHours()
  return h < 5
}

function donationAs(P: TonePack, pool: readonly string[], ev: Ctx, rich: boolean): HypeShow['donate'] {
  const amounts = rich ? [5000, 10000, 10000, 30000, 50000, 100000] : [1000, 1000, 2000, 3000, 5000, 10000]
  return { nick: nick(P), gift: P.gift, amount: amounts[Math.floor(Math.random() * amounts.length)], msg: fill(pick(pool, ev), ev) }
}

/** 한 반응은 한 말투로만 짠다 (여러 말투를 골랐으면 반응마다 하나씩 뽑음) */
function plan(ev: HypeEv, P: TonePack): Omit<HypeShow, 'badge'> | null {
  const say = (pool: readonly string[], e: Ctx = {}) => sayAs(P, pool, e)
  const donation = (pool: readonly string[], e: Ctx, rich = false) => donationAs(P, pool, e, rich)
  switch (ev.t) {
    case 'correct': {
      const milestone = ev.combo >= 5 && ev.combo % 5 === 0
      const big = milestone || !!ev.bet || !!ev.comeback || chance(1 / 14)
      const lines: HypeLine[] = []
      if (ev.bet) lines.push(say(P.betWin, ev))
      if (ev.comeback) lines.push(say(P.comeback, ev))
      if (milestone) lines.push(say(P.combo, ev), say(P.combo, ev))
      if (ev.fast) lines.push(say(P.fast, ev))
      else if (ev.hard) lines.push(say(P.hard, ev))
      if ((ev.level === 'C1' || ev.level === 'B2') && chance(ev.level === 'C1' ? 0.6 : 0.3)) lines.push(say(P.high, ev))
      lines.push(say(P.correct, ev))
      if (chance(big ? 0.7 : 0.4)) lines.push(say(P.correct, ev))
      if (P.botCorrect && chance(big ? 0.6 : 0.22)) lines.splice(Math.floor(Math.random() * (lines.length + 1)), 0, bot(P.botCorrect, ev))
      if (P.night && night() && chance(0.15)) lines.push(say(P.night))
      if (big) lines.push(say(P.correct, ev))
      const stamp = !big
        ? undefined
        : { tone: 'good' as const, text: fill(pick(ev.bet ? P.stamp.betWin : ev.comeback ? P.stamp.comeback : milestone ? P.stamp.combo : P.stamp.correct, ev), ev) }
      return {
        lines: lines.slice(0, big ? 6 : 3),
        hearts: big ? 14 : lines.length > 1 ? 6 : 4,
        heartSet: 'love',
        stamp,
        rain: big ? L.RAIN.correct : undefined,
        donate: big && (ev.bet || ev.combo % 10 === 0 || chance(0.4)) ? donation(P.donate, ev, ev.combo >= 10) : undefined,
        big,
        viewers: big ? 300 + Math.floor(Math.random() * 900) : 20 + Math.floor(Math.random() * 80),
      }
    }
    case 'wrong': {
      // 잇달아 많이 틀리면 놀림 없이 조용히 응원만
      if (ev.run >= 3) {
        const lines = [say(P.support, ev)]
        if (chance(0.5)) lines.push(say(P.support, ev))
        if (P.botWrong && chance(0.25)) lines.push(bot(P.botWrong, ev))
        return { lines, hearts: 3, heartSet: 'pat' }
      }
      const big = !!ev.bet || chance(1 / 8)
      const lines: HypeLine[] = []
      if (ev.bet) lines.push(say(P.betLose, ev))
      if (chance(0.55)) {
        lines.push(say(P.tease, ev))
        lines.push({ ...say(P.defend, ev), reply: true })
        if (chance(0.3)) lines.push({ ...say(P.defend, ev), reply: true })
      } else {
        lines.push(say(P.wrong, ev))
        if (chance(0.5)) lines.push(say(P.wrong, ev))
      }
      if (P.botWrong && chance(big ? 0.6 : 0.3)) lines.push(bot(P.botWrong, ev))
      return {
        lines: lines.slice(0, 5),
        hearts: 3,
        heartSet: 'pat',
        stamp: big ? { tone: 'bad', text: pick(ev.bet ? P.stamp.betLose : P.stamp.wrong) } : undefined,
        rain: big ? L.RAIN.wrong : undefined,
        donate: big && chance(0.5) ? donation(P.donateWrong, ev) : undefined,
        big,
      }
    }
    case 'known':
      return { lines: chance(0.75) ? [say(P.known, ev)] : [], hearts: 3, heartSet: 'love', viewers: 10 }
    case 'learn':
      return chance(0.45) ? { lines: [say(P.learn, ev)], hearts: 2, heartSet: 'love' } : null
    case 'reveal':
      return chance(0.35) ? { lines: [say(P.reveal, ev)], hearts: 0, heartSet: 'love' } : null
    case 'rare':
      return ev.rarity === 'gold'
        ? {
            lines: [say(P.gold), say(P.gold), say(P.gold), P.botCorrect ? bot(P.botCorrect) : say(P.gold)],
            hearts: 12,
            heartSet: 'love',
            stamp: { tone: 'gold', text: pick(P.stamp.gold) },
            rain: L.RAIN.gold,
            donate: donation(P.donate, {}, true),
            big: true,
            viewers: 1500,
          }
        : { lines: [say(P.shine), say(P.shine)], hearts: 6, heartSet: 'love', viewers: 200 }
    case 'done':
      return { lines: [say(P.done), say(P.done), say(P.done), say(P.done)], hearts: 10, heartSet: 'love', rain: L.RAIN.correct }
  }
}
