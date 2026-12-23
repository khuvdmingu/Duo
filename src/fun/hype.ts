import type { Level } from '@/data/types'
import * as L from './hypeLines'
import { hypeTones } from './lab'
import type { Tag, ToneKey, TonePack } from './tones'
import { PAST } from './tones/past'
import { agoWords, type Memory } from './memory'

/*
 * 도파민 모드 「주접 채팅」(12/13): 학습 중 일어난 일을 받아, 가짜 시청자 채팅·하트·도장 글씨·이모지 비·후원 알림을 짠다.
 * 화면은 HypeChat.tsx 가 그린다 (켜져 있을 때만 구독하니, 꺼져 있으면 hype() 는 아무 일도 안 한다).
 *
 * 질리지 않게: 작은 반응은 거의 매번, 큰 폭발은 연속 정답 마디·확신 적중·복수·황금 카드, 그리고 가끔 아무 때나(예측 못 하게).
 * 틀렸을 때: 놀림은 늘 편들기 답글과 짝. 잇달아 3번 넘게 틀리면 놀림은 멈추고 응원만.
 * 🤖 시청자는 이름 없이 이모지로만 나온다 (AI 챗봇이 저지르는 짓 개그). 놀림이 아니라 🤖 가 웃음거리다.
 * 말투(12/22): 인방, MBTI, 주접 팬, 축구 중계, 사극, 홈쇼핑 (tones/). 설정에서 고르고, 여러 개면 반응마다 하나씩 뽑는다.
 * 기억하는 시청자(12/23): 그 단어의 지난 기록(ev.mem)이 있으면 「이거 어제도 틀린 단어 아님?」처럼 말한다. 지금 푼 단어 이야기만 한다.
 * 진짜 채팅창처럼(12/22): 큰 순간엔 여럿이 같은 말을 도배하고, 가끔 공부와 상관없는 잡담, 알림 줄, 🤖 와의 짧은 대화가 낀다.
 */
export type HypeEv =
  | { t: 'correct'; w: string; level?: Level | null; combo: number; fast?: boolean; hard?: boolean; bet?: boolean; comeback?: boolean; mem?: Memory | null; /** 이 판의 마지막 한 장 (방송 마무리) */ last?: boolean }
  | { t: 'wrong'; w: string; run: number; bet?: boolean; mem?: Memory | null }
  /** 발목 잡은 단어 보스전: ok = 한 칸 깎음, won = 쓰러뜨림 */
  | { t: 'boss'; w: string; ok: boolean; won: boolean }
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
  /** 이름 앞 딱지 (매니저, 구독 개월 수, MBTI) */
  tag?: Tag
  /** 채팅창 알림 (들어왔습니다 등). 말한 사람이 없다 */
  sys?: boolean
  /** 도배 줄: 빠르게 뜬다 */
  wave?: boolean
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
  tone: ToneKey
  /** 큰 폭발 (번쩍, 말투마다 다른 큰 소리) */
  big?: boolean
  /** 이 순간에 더하는 효과음 (hypeSfx.ts 의 CUE) */
  cue?: 'fast' | 'comeback' | 'betWin' | 'betLose'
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
  subs.forEach((f) => f({ ...show, badge: P.badge, tone: P.key }))
}

// ── 고르기: 같은 대사가 금방 다시 나오지 않게 (묶음 크기의 60% 동안은 건너뜀) ──
type Ctx = { w?: string; combo?: number; mem?: Memory | null }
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
const fill = (s: string, ev: Ctx) => {
  const out = s.replaceAll('{w}', ev.w ?? '').replaceAll('{n}', String(ev.combo ?? ''))
  const m = ev.mem
  return (m ? out.replaceAll('{k}', String(m.misses)).replaceAll('{d}', String(m.seenDays)).replaceAll('{agodo}', agoWords(m.missDays).also).replaceAll('{ago}', agoWords(m.missDays).ago) : out).replace(/\s{2,}/g, ' ').trim()
}

/** 방금 말한 사람들 (같은 사람이 잇달아 말하지 않게) */
let lastNicks: string[] = []
function nickOf(all: readonly string[], avoid?: string): string {
  // 답글을 단 사람은 원글 쓴 사람이 아니게 (12/24 QA H3: 둘뿐인 중계석에서 캐스터가 자기 말에 「ㄴ」 답글을 달았다)
  const xs = avoid && all.some((n) => n !== avoid) ? all.filter((n) => n !== avoid) : all
  const free = xs.filter((n) => !lastNicks.includes(n))
  // 둘뿐인 중계석처럼 사람이 적으면 직전 사람만 피한다
  const from = free.length ? free : xs.filter((n) => n !== lastNicks[lastNicks.length - 1])
  const n = (from.length ? from : xs)[Math.floor(Math.random() * (from.length || xs.length))]
  lastNicks = [...lastNicks, n].slice(-6)
  return n
}
const nick = (P: TonePack) => nickOf(P.nicks)
/** 이 대사를 하는 사람을 찾아 닉네임과 딱지를 붙인다 */
function lineOf(P: TonePack, raw: string, ev: Ctx = {}, avoid?: string): HypeLine {
  const who = P.speaker?.(raw)
  const n = nickOf(who?.nicks ?? P.nicks, avoid)
  return { nick: n, text: fill(raw, ev), tag: who?.tag ?? P.tagOf?.(n) }
}
/** 여러 번 뽑아 보고 조건에 맞는 첫 대사를 쓴다 (안 맞으면 마지막 것) */
function sayAs(P: TonePack, pool: readonly string[], ev: Ctx, ok: (raw: string) => boolean = () => true, avoid?: string): HypeLine {
  let raw = pick(pool, ev)
  for (let i = 0; i < 12 && !ok(raw); i++) raw = pick(pool, ev)
  return lineOf(P, raw, ev, avoid)
}
const any = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]
const shuffled = <T,>(xs: readonly T[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])

/** 도배: 서너 명이 같은 말을 조금씩 다르게 */
function wave(P: TonePack, waves: TonePack['waves']): HypeLine[] {
  if (!waves?.length) return []
  return shuffled(any(waves)).slice(0, 3 + Math.round(Math.random())).map((text) => {
    const n = nickOf(P.waveNicks ?? P.nicks)
    return { nick: n, text, tag: P.tagOf?.(n), wave: true }
  })
}
/** 잡담 한마디와 답글 */
function chatter(P: TonePack): HypeLine[] {
  if (!P.chatter?.length) return []
  const [a, b] = any(P.chatter)
  return [lineOf(P, a), ...(b ? [{ ...lineOf(P, b), reply: true }] : [])]
}
/** 시청자와 🤖 의 짧은 대화 */
function botChat(P: TonePack): HypeLine[] {
  if (!P.botChat?.length) return []
  const n = nick(P)
  return any(P.botChat).map((text, i) => (i % 2 ? { nick: L.BOT_NICK, text, bot: true } : { nick: n, text, tag: P.tagOf?.(n) }))
}
/** 채팅창 알림 한 줄 */
function system(P: TonePack): HypeLine[] {
  if (!P.system?.length) return []
  const text = any(P.system)
    .replace('{u}', nick(P))
    .replace('{m}', String(2 + Math.floor(Math.random() * 22)))
    .replace('{r}', String(1 + Math.floor(Math.random() * 9)))
  return [{ nick: '', text, sys: true }]
}
const bot = (pool: readonly string[], ev: { w?: string } = {}): HypeLine => ({ nick: L.BOT_NICK, text: fill(pick(pool, ev), ev), bot: true })
const night = () => {
  const h = new Date().getHours()
  return h < 5
}

function donationAs(P: TonePack, pool: readonly string[], ev: Ctx, rich: boolean): HypeShow['donate'] {
  const amounts = rich ? [5000, 10000, 10000, 30000, 50000, 100000] : [1000, 1000, 2000, 3000, 5000, 10000]
  const by = lineOf(P, pick(pool, ev), ev)
  return { nick: by.nick, gift: P.gift, amount: any(amounts), msg: by.text }
}

/** 지난 기록이 있는 단어에서 그 이야기를 꺼낼 확률. 매번 하면 감시받는 느낌이 든다 */
const MEM_CHANCE = 0.5
/** 맞혔을 때 꺼낼 이야기. 어제 틀린 것이 먼저, 그다음 여러 번 틀린 것, 오랜만인 것 */
const rightPool = (m: Memory): 'rightAfter' | 'rightCount' | 'long' | null => (m.lastWrong && m.missDays <= 14 ? 'rightAfter' : m.misses >= 3 ? 'rightCount' : m.seenDays >= 14 ? 'long' : null)
/** 틀렸을 때. misses 는 방금 것까지 센 수 */
const wrongPool = (m: Memory): 'wrongDay' | 'wrongCount' | null => {
  const day = m.missDays <= 7
  return m.misses >= 3 && (!day || chance(0.5)) ? 'wrongCount' : day ? 'wrongDay' : null
}

/** 한 반응은 한 말투로만 짠다 (여러 말투를 골랐으면 반응마다 하나씩 뽑음) */
function plan(ev: HypeEv, P: TonePack): Omit<HypeShow, 'badge' | 'tone'> | null {
  const spoke = new Set<string>()
  const say = (pool: readonly string[], e: Ctx = {}, prev?: HypeLine) => {
    const ln = sayAs(P, pool, e, (raw) => {
      const who = P.speaker?.(raw)
      if (P.oneEach && who?.tag && spoke.has(who.tag.text)) return false
      // 사관, 화면자막처럼 혼자인 사람도 한 반응에 한 번만
      if (who?.nicks.length === 1 && spoke.has(who.nicks[0])) return false
      return !prev || !P.replyOk || P.replyOk(raw, prev.tag)
    }, prev?.nick)
    if (ln.tag) spoke.add(ln.tag.text)
    spoke.add(ln.nick)
    return ln
  }
  const donation = (pool: readonly string[], e: Ctx, rich = false) => donationAs(P, pool, e, rich)
  const past = PAST[P.key]
  switch (ev.t) {
    case 'correct': {
      const milestone = ev.combo >= 5 && ev.combo % 5 === 0
      const big = milestone || !!ev.bet || !!ev.comeback || !!ev.last || chance(1 / 14)
      // 잔잔한 순간에 가끔: 🤖 와의 대화나 잡담 (공부 반응 한 줄 뒤에). 할 말이 있는 단어(지난 기록)면 그 이야기가 먼저다
      if (!big && !ev.fast && !ev.hard && !(ev.mem && rightPool(ev.mem)) && chance(0.16)) {
        const talk = chance(0.5) ? botChat(P) : chatter(P)
        if (talk.length) return { lines: talk.length > 3 ? talk : [say(P.correct, ev), ...talk], hearts: 3, heartSet: 'love', viewers: 30 }
      }
      const lines: HypeLine[] = []
      if (ev.bet) lines.push(say(P.betWin, ev))
      if (ev.comeback) lines.push(say(P.comeback, ev))
      else if (ev.mem && chance(MEM_CHANCE)) {
        const pool = rightPool(ev.mem)
        if (pool) lines.push(say(past[pool], ev))
      }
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
        : { tone: ev.last ? ('gold' as const) : ('good' as const), text: fill(pick(ev.bet ? P.stamp.betWin : ev.comeback ? P.stamp.comeback : milestone ? P.stamp.combo : P.stamp.correct, ev), ev) }
      return {
        // 도배가 먼저 우르르, 읽을 만한 말은 그 뒤에 남는다
        lines: big ? [...wave(P, P.waves), ...lines.slice(0, 5), ...(chance(0.35) ? system(P) : [])] : [...lines.slice(0, 3), ...(chance(0.06) ? system(P) : [])],
        hearts: big ? 14 : lines.length > 1 ? 6 : 4,
        heartSet: 'love',
        stamp,
        rain: big ? L.RAIN.correct : undefined,
        donate: big && (ev.bet || ev.last || ev.combo % 10 === 0 || chance(0.4)) ? donation(P.donate, ev, ev.combo >= 10) : undefined,
        big,
        // 「슝」은 빨리 맞힐 때마다 나면 질린다: 셋에 하나
        cue: ev.bet ? 'betWin' : ev.comeback ? 'comeback' : !big && ev.fast && chance(0.35) ? 'fast' : undefined,
        viewers: big ? 300 + Math.floor(Math.random() * 900) : 20 + Math.floor(Math.random() * 80),
      }
    }
    case 'wrong': {
      // 잇달아 많이 틀리면 놀림 없이 조용히 응원만
      if (ev.run >= 3) {
        const lines = [say(P.support, ev)]
        if (chance(0.5)) lines.push(say(P.support, ev))
        return { lines, hearts: 3, heartSet: 'pat' }
      }
      const big = !!ev.bet || chance(1 / 8)
      const lines: HypeLine[] = []
      if (ev.bet) lines.push(say(P.betLose, ev))
      const memPool = ev.mem && chance(MEM_CHANCE) ? wrongPool(ev.mem) : null
      if (memPool || chance(0.55)) {
        // 지난 기록을 들먹이는 말도 놀림이라 늘 편들기 답글과 짝
        const tease = memPool ? say(past[memPool], ev) : say(P.tease, ev)
        lines.push(tease, { ...say(P.defend, ev, tease), reply: true })
        if (chance(0.3)) lines.push({ ...say(P.defend, ev, tease), reply: true })
      } else {
        lines.push(say(P.wrong, ev))
        if (chance(0.5)) lines.push(say(P.wrong, ev))
      }
      if (P.botWrong && chance(big ? 0.6 : 0.3)) lines.push(bot(P.botWrong, ev))
      return {
        lines: [...(big || chance(0.12) ? wave(P, P.wavesWrong) : []), ...lines.slice(0, 5)],
        hearts: 3,
        heartSet: 'pat',
        stamp: big ? { tone: 'bad', text: pick(ev.bet ? P.stamp.betLose : P.stamp.wrong) } : undefined,
        rain: big ? L.RAIN.wrong : undefined,
        donate: big && chance(0.5) ? donation(P.donateWrong, ev) : undefined,
        big,
        cue: ev.bet ? 'betLose' : undefined,
      }
    }
    case 'boss': {
      if (!ev.ok) return { lines: [say(past.bossMiss, ev), ...(chance(0.6) ? [say(P.support, ev)] : [])], hearts: 4, heartSet: 'pat' }
      if (!ev.won) return { lines: [...wave(P, P.waves), say(past.bossHit, ev), say(past.bossHit, ev)], hearts: 10, heartSet: 'love', cue: 'comeback', viewers: 400 }
      return {
        lines: [...wave(P, P.waves), say(past.bossWin, ev), say(past.bossWin, ev), say(P.comeback, ev), say(past.bossWin, ev)],
        hearts: 14,
        heartSet: 'love',
        stamp: { tone: 'gold', text: pick(P.stamp.comeback) },
        rain: L.RAIN.gold,
        donate: donation(P.donate, ev, true),
        big: true,
        viewers: 1500,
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
            lines: [...wave(P, P.waves), say(P.gold), say(P.gold), say(P.gold), P.botCorrect ? bot(P.botCorrect) : say(P.gold)],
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
