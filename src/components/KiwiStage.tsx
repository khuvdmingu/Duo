import { useEffect, useRef } from 'react'
import { CLAWD_MOVES, CLAWD_POOLS, DEFAULT_CHARACTER, PARTY_MAX, cacheCharacter, cacheParty, cachedParty, canFine, clawdMovePose, drawClawd, hatRows, interleave, moveSec, partyList, seasonMoves, type CharKind, type ClawdMove, type ClawdPose, type PixelKind } from './clawd'
import { PLANT_ACT_SEC, PLANT_H, drawPlant, drawPlantAct, plantActPose, plantBloomCells, plantCells, plantMotion, plantTop, type PlantAct, type PlantCell, type PlantMood } from './plant'
import { finePlant } from '../charkit/fine'
import { charDepthNow, clawdOutfitNow, clawdSkinNow, fineMovesNow, plantLookNow, refreshLooks, seasonOf, yearTreeNow } from './looks'
import { RICH_ROOM, RICH_SEC } from './clawdRich'
import { ACT_TALK, PLACE_REPLY_ODDS, TALK_ODDS, TALK_SEC, TALK_SURE, placeReply, type TalkKey } from './actTalk'
import { FRIENDS, type FriendKind } from './clawdFriends'
import { BAUBLES, TREE_H, TREE_W, TRIM_LAND, TRIM_THROW, drawFlyingBauble, drawTree, newTree } from './stageTree'
import type { PlantFace } from './plantMore'
import { loadPlant, plantNow } from '@/srs/plant'
import { getSettings } from '@/srs/session'
import { feelSfx } from '@/lib/feelSfx'
import acts from '@/data/kiwi-acts.json'

/*
 * 키위 무대: 사용자의 키위 게임(kiwi-footprints)의 키위를 그대로 옮겨, 몇 마리가 걸어 다니고 콕 쪼고 폴짝 뛴다.
 * - 몸: 게임의 kiwi.webp (public/kiwi/body.webp). 동작: 게임 동작 띠 그림(절반 크기) — 자리 맞춤(ox·oy·dw·dh)은 게임과 같은 방식
 * - 다리·발: 게임처럼 코드로 그린다 (주황 막대 + 앞으로 펼친 세 발가락), 걸을 때 번갈아 든다
 * - 누르면 그 키위가 폴짝 뛰고 동작을 한다. 「움직임 줄이기」면 가만히 서 있다. 화면에 안 보이면 멈춘다
 *   (12/20 D25: 예전엔 앱이 뒤로 갈 때만 멈췄다. 이제 스크롤 밖·paused·움직임 줄이기도 본다. 평소엔 30fps, 누르거나 반응한 뒤 잠깐만 화면 주사율)
 */
export type KiwiAct = keyof typeof acts
type Act = (typeof acts)[KiwiAct]

const LEG = '#E8972E' // 게임 tokens.beak

/**
 * 상황마다 고르는 동작 묶음 — 같은 동작만 반복하지 않게 넓게 섞는다.
 * 그림 안에 다리가 그려진 동작(sidenap·sit·legstretch·march·onefoot·footscratch·loll·belly)은
 * 다리 색을 맞추고 코드 다리를 숨긴다(legs: false) — 12/6 빨간 막대처럼 보이던 문제 해결 (scripts/kiwi-acts-import.py)
 */
export type KiwiPool = 'doze' | 'gladhop' | 'any' | 'oops' | 'study' | 'listen' | 'rain' | 'snow' | 'wind' | 'hello' | 'cheer' | 'sorry' | 'combo' | 'relief' | 'back' | 'goal' | 'wait'
const POOLS: Record<KiwiPool, KiwiAct[]> = {
  // 잘 때: 엎드려 자기·앉아 쉬기·몸 말기
  doze: ['sidenap', 'doze', 'rest', 'curlball', 'yawn', 'loll', 'belly', 'breath'],
  // 기쁠 때: 폴짝·뿌듯·빙글·인사
  gladhop: ['gladhop', 'joy', 'proud', 'spin', 'yes', 'giggle', 'groove', 'cheernod', 'tiptoe', 'idea', 'bow', 'kiss', 'holdup'],
  // 평소: 기지개·콕콕·두리번·갸웃·꼬리 흔들기·앉기·다리 뻗기…
  any: [
    'think', 'peer', 'listen', 'groove', 'idea', 'tiptoe', 'write', 'readlines', 'breath', 'eager', 'cheernod', 'curlball',
    'stretch', 'nibble', 'lookup', 'tilt', 'nod', 'blink', 'sniff', 'probe', 'lookaround', 'wiggle', 'wag', 'beakwipe',
    'sing', 'sit', 'legstretch', 'onefoot', 'footscratch', 'march', 'nuzzle', 'squint', 'counttaps', 'sunbathe',
  ],
  // 아쉬울 때(틀렸을 때·빈 화면)
  oops: ['startle', 'sigh', 'shy', 'hiccup', 'no', 'trip', 'pout', 'cower', 'think'],
  // 공부할 때(지문·결과)
  study: ['readlines', 'write', 'think', 'idea', 'counttaps', 'peer', 'nod', 'tilt'],
  // 듣기 모드
  listen: ['listen', 'sing', 'nod', 'groove', 'tilt', 'blink'],
  // 날씨 (게임 atmos.js 의 비·눈·바람과 짝)
  rain: ['rainleaf', 'shake', 'shiver', 'squint'],
  snow: ['snowcatch', 'coldfeet', 'shiver', 'sneeze'],
  wind: ['brace', 'squint', 'shake', 'cower'],
  // 인사(출석)
  hello: ['bow', 'cheernod', 'holdup', 'kiss', 'yes', 'gladhop'],
  // 학습 중 떠 있는 친구의 반응 (미리 받아 두는 몇 개만): 맞힘 · 틀림 · 연속 정답
  cheer: ['gladhop', 'yes', 'cheernod'],
  sorry: ['startle', 'shy', 'sigh'],
  combo: ['groove', 'joy'],
  // 12/25 새 순간: 겨우 맞힘(미리 받아 둔 맞힘 동작에서) · 오래 쉬다 돌아옴 · 목표를 채움 · 기다림
  relief: ['cheernod', 'yes'],
  back: ['gladhop', 'kiss', 'bow', 'holdup', 'joy'],
  goal: ['joy', 'proud', 'gladhop', 'spin', 'holdup'],
  wait: ['lookaround', 'tilt', 'wag', 'blink'],
}
/** 잘 때 머리 위에 z 를 띄우는 동작 */
const SLEEPY = new Set<string>(['sidenap', 'doze', 'rest', 'curlball', 'loll', 'belly'])

export type KiwiWeather = 'clear' | 'rain' | 'snow' | 'wind'

/** 오늘의 키위 동네 날씨: 날짜마다 같은 값(계절 따라), 실제 날씨를 조회하지 않는다 (위치 전송 없음) */
export function todayWeather(d = new Date()): KiwiWeather {
  // 시험용: 주소 뒤에 ?weather=rain|snow|wind|clear
  const forced = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('weather') : null
  if (forced === 'rain' || forced === 'snow' || forced === 'wind' || forced === 'clear') return forced
  // 12/9: 「계절에 맞게」인데 하루 종일 맑음이 뽑혀 아무것도 안 나오던 것을 고침.
  // 맑음 없이 늘 계절 날씨를 내고, 2시간마다 둘 중 하나로 바꾼다 (겨울 눈 75% · 봄 꽃바람 70% · 여름 비 70% · 가을 낙엽 바람 75%)
  const block = Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 7_200_000)
  const r = rnd(block * 7 + 3)
  const m = d.getMonth() + 1
  if (m === 12 || m <= 2) return r < 0.75 ? 'snow' : 'wind'
  if (m <= 5) return r < 0.7 ? 'wind' : 'rain'
  if (m <= 8) return r < 0.7 ? 'rain' : 'wind'
  return r < 0.75 ? 'wind' : 'rain'
}
export const WEATHER_KO: Record<KiwiWeather, string> = { clear: '맑음', rain: '비', snow: '눈', wind: '바람' }
const HIP: [number, number] = [0.02, -0.15]
const HOP = 0.42
/** 평소 그리는 간격 (12/20 D25: 120Hz 폰에서 픽셀 그림을 초당 120번 그리던 것) · 누르거나 반응한 뒤 이만큼은 묶지 않는다 */
const MIN_DT = 1000 / 30
const LIVELY_MS = 2000
const BASE = import.meta.env.BASE_URL

interface Spr {
  img: HTMLImageElement
  x: number
  y: number
  w: number
  h: number
  tilt: number
}

interface Agent {
  x: number
  face: 1 | -1
  state: 'idle' | 'walk' | 'peck' | 'act' | 'hop' | 'sleep'
  /** 누른 곳까지 걸어가면 콕 쪼기 */
  peckAfter?: boolean
  t: number // 이 상태에서 지난 시간
  until: number // idle 이 끝나는 시간
  to: number // walk 목표 x
  phase: number
  act: KiwiAct
  seed: number
  /** 이 친구가 키위인지 픽셀 친구인지, 화분이인지 */
  kind?: 'kiwi' | PixelKind | 'plant'
  /** 화분이: 누르거나 반응할 때 잠깐 보이는 기분 · 대사 자리(머리 높이, k 배) */
  plantMood?: PlantMood
  head?: number
  /** 화분이 몸짓 (12/8: 기지개·물 받기·나비·까딱·잎 털기·햇볕·졸기·꽃 피기) · 친구가 물 줄 때는 물방울을 따로 안 그림 */
  plantAct?: PlantAct
  byFriend?: boolean
  /** Clawd: 화분이 옆까지 걸어가서 물 주기 */
  waterAfter?: boolean
  /** 연말 트리 옆까지 걸어가서 놀기 (12/23) */
  treeAfter?: boolean
  /** 눈싸움 상대까지의 칸 수 (12/22). 짝이 없으면 없음 */
  gap?: number
  /** 이번 몸짓을 촘촘하게 그리나 (설정 「움직임 그림」, 몸짓을 시작할 때 정한다) */
  fine?: boolean
}

const imgCache = new Map<string, Promise<HTMLImageElement>>()
function load(src: string) {
  let p = imgCache.get(src)
  if (!p) {
    p = new Promise<HTMLImageElement>((res, rej) => {
      const im = new Image()
      im.onload = () => res(im)
      im.onerror = rej
      im.src = src
    })
    // 못 받은 것은 쥐고 있지 않는다: 다음에 무대가 뜰 때 다시 받는다 (12/28 Duet D33)
    p.catch(() => imgCache.delete(src))
    imgCache.set(src, p)
  }
  return p
}

/** 게임의 setKiwiSprite 와 같은 셈: 몸 그림 알파를 훑어 꼬리~부리 = 1.21k 로 맞추고, 몸 바닥을 땅 위 0.12k 에 */
function measure(img: HTMLImageElement): Spr {
  const w = img.naturalWidth
  const h = img.naturalHeight
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(img, 0, 0)
  const a = g.getImageData(0, 0, w, h).data
  const on = (x: number, y: number) => a[(y * w + x) * 4 + 3] > 60
  let x0 = w,
    x1 = 0,
    y1 = 0,
    tipY = 0
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2)
      if (on(x, y)) {
        if (x < x0) x0 = x
        if (x > x1) {
          x1 = x
          tipY = y
        }
        if (y > y1) y1 = y
      }
  let sx = 0,
    n = 0
  for (let y = y1 - Math.round(h * 0.02); y <= y1; y++) for (let x = x0; x <= x1; x++) if (on(x, y)) (sx += x), n++
  const xb = n ? sx / n : (x0 + x1) / 2
  const sc = 1.21 / Math.max(1, x1 - x0)
  const BOT = -0.12
  const bx = (x1 - xb) * sc - HIP[0]
  const by = BOT - (y1 - tipY) * sc - HIP[1]
  const R = Math.hypot(bx, by)
  const tilt = Math.asin(Math.min(0.95, -HIP[1] / R)) + Math.atan2(-by, bx)
  return { img, x: -xb * sc, y: BOT - y1 * sc, w: w * sc, h: h * sc, tilt }
}

/** 게임 setKiwiSleep 과 같은 셈: 꼬리~부리 끝 = 1.16k (깨어 있을 때보다 살짝 웅크림), 몸 가운데쯤이 발 자리 */
function measureSleep(img: HTMLImageElement) {
  const w = img.naturalWidth
  const h = img.naturalHeight
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(img, 0, 0)
  const a = g.getImageData(0, 0, w, h).data
  let x0 = w,
    x1 = 0,
    y1 = 0
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2)
      if (a[(y * w + x) * 4 + 3] > 60) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y > y1) y1 = y
      }
  const sc = 1.16 / Math.max(1, x1 - x0)
  const xm = x0 + (x1 - x0) * 0.4
  return { img, x: -xm * sc, y: 0.03 - y1 * sc, w: w * sc, h: h * sc }
}

/** Clawd 한 장면: 걷기·쉬기·잠은 여기서, 나머지 몸짓은 clawd.ts 의 표에서 */
function clawdPose(a: Agent, st: number, now: number, kk: number): { pose: ClawdPose; lift: number } {
  const t = now / 1000
  const blink = (t + a.seed * 0.37) % 3.4 < 0.13
  if (a.state === 'sleep') return { pose: { lie: true, sy: 1 + Math.sin(t * 1.6 + a.seed) * 0.03, extra: 'zzz', extraT: ((t + a.seed) % 2.4) / 2.4 }, lift: 0 }
  if (a.state === 'walk') {
    const legs: [number, number, number, number] = st > 0.25 ? [1, 0, 1, 0] : st < -0.25 ? [0, 1, 0, 1] : [0, 0, 0, 0]
    // 촘촘하게(12/25): 팔을 번갈아 반 칸씩 흔들고 가는 쪽으로 살짝 숙인다. 발을 디딜 때마다 몸이 조금 눌린다
    const fine = fineMovesNow() && a.kind !== 'worm' && a.kind !== 'cactus'
    const swing = fine ? Math.round(st * 2) / 4 : 0
    return { pose: { legs, blink, phase: a.phase, ...(fine ? { armF: swing, armB: -swing, bend: 0.18, sy: 1 - (Math.abs(st) < 0.25 ? 0.03 : 0) } : {}) }, lift: a.kind === 'worm' ? 0 : Math.abs(st) > 0.6 ? kk * 0.04 : 0 }
  }
  // 누른 곳에 도착: 손 흔들기
  if (a.state === 'peck') return { pose: { wave: Math.floor(a.t * 8) % 2 ? 2 : 1, eyes: 'happy' }, lift: 0 }
  if (a.state === 'act' && a.act in CLAWD_MOVES) {
    const r = clawdMovePose(a.act as unknown as ClawdMove, a.t, a.seed, a.fine)
    if (a.gap !== undefined) r.pose.gap = a.gap
    return { pose: r.pose, lift: r.lift * kk }
  }
  // 숨: 몸은 거의 그대로, 들숨에 윗줄이 한 톤 밝아진다 (12/12)
  return { pose: { blink, sy: 1 + Math.sin(t * 2.2 + a.seed) * 0.012, breath: Math.sin(t * 2.2 + a.seed) > 0.5, phase: t * 2 + a.seed }, lift: 0 }
}

function rnd(s: number) {
  const x = Math.sin(s * 9301 + 49297) * 233280
  return x - Math.floor(x)
}

export function KiwiStage({
  count,
  mood = 'breath',
  height = 96,
  className,
  pool,
  weather = 'clear',
  party,
  react,
  buddy = false,
  scale = 1,
  say,
  paused = false,
  seated = false,
  tree = false,
  chatty = false,
}: {
  count?: number
  mood?: KiwiAct
  height?: number
  className?: string
  /** 이 상황의 동작 묶음 (없으면 평소 묶음) */
  pool?: KiwiPool
  /** 날씨 효과: 비·눈·바람 (게임 atmos.js 와 같은 수치·색) */
  weather?: KiwiWeather
  /** 친구 목록을 정해서 보여 줄 때 (설정 미리보기). 없으면 설정 「홈 친구」를 따른다 */
  party?: CharKind[]
  /** 바로 반응: id 가 바뀔 때마다 이 묶음의 동작을 한다 (학습 중 친구) */
  react?: { pool: KiwiPool; id: number }
  /** 학습 중 떠 있는 친구: 반응 동작을 미리 받아 둔다 */
  buddy?: boolean
  /** 무대 높이에 비해 캐릭터를 크게 (떠 있는 친구는 1.25) */
  scale?: number
  /** 첫 번째 친구 머리 위에 띄우는 짧은 대사 (말풍선 없이 따라다님). 공백에서 짧게 줄바꿈 */
  say?: string | (string | null)[]
  /** 그리기를 잠깐 멈춤 (12/20 D25): 투명도로만 숨기는 학습 중 친구처럼, 붙어 있지만 안 보일 때. 무대를 다시 만들지 않는다 */
  paused?: boolean
  /** 좁은 자리(입력칸 오른쪽 끝)에 나란히 앉는다: 돌아다니지 않고 저마다 제 칸에 (12/21 폰: 화분이와 Clawd 가 겹쳐 보였다) */
  seated?: boolean
  /** 연말(12월 1일~1월 7일)에 오른쪽 구석에 큰 트리를 세운다 (12/23, 홈만). 친구들이 다가가 장식을 달고 구경한다 */
  tree?: boolean
  /** 몸짓에 맞춰 한마디씩 하고 옆 친구가 받아 준다 (12/23, 홈만). 그동안 say 는 가린다 */
  chatty?: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const moodRef = useRef(mood)
  moodRef.current = mood
  const poolRef = useRef(pool)
  poolRef.current = pool
  const weatherRef = useRef(weather)
  weatherRef.current = weather
  const sayRef = useRef(say)
  sayRef.current = say
  const reactRef = useRef(react)
  reactRef.current = react
  // paused 는 효과 deps 에 넣지 않는다 (넣으면 무대·친구 자리가 처음부터 다시 만들어진다) → ref 로 읽고, 풀릴 때 kick 으로 다시 돌린다
  const pausedRef = useRef(paused)
  pausedRef.current = paused
  const kickRef = useRef<() => void>(() => {})

  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let alive = true
    let spr: Spr | null = null
    // 그릴 때만 돈다 (12/20 D25): 앱이 앞에 있고 · 화면 안에 있고 · paused 가 아닐 때. 움직임 줄이기면 한 장 그리고 멈춘다
    let onScreen = true
    let livelyUntil = 0
    const want = () => alive && !document.hidden && onScreen && !pausedRef.current
    const kick = () => {
      if (raf || !want()) return
      last = performance.now() - MIN_DT // 첫 프레임은 바로 그린다
      raf = requestAnimationFrame(frame)
    }
    const stop = () => {
      cancelAnimationFrame(raf)
      raf = 0
    }
    // 캐릭터 (설정 「캐릭터」): 키위 · Clawd · 둘 다 (둘 다면 키위와 Clawd 가 번갈아 서고, 적어도 둘)
    // 홈 친구 (설정에서 캐릭터마다 마릿수를 고른다, 12/8). 같은 친구끼리 붙지 않게 섞어 세운다
    let list = interleave(party ?? cachedParty())
    const isC = (a: Agent) => !!a.kind && a.kind !== 'kiwi' && a.kind !== 'plant'
    const isPlant = (a: Agent) => a.kind === 'plant'
    const kindAt = (i: number): CharKind => list[i % list.length] ?? 'kiwi'
    // 화분이: 공부 기록으로 자란 모습 (srs/plant.ts). 그리는 칸은 모양이 바뀔 때만 다시 계산
    const plantCache = new Map<string, PlantCell[]>()
    const plantCellsFor = (mood: PlantMood, blink: boolean, face?: PlantFace) => {
      const v = plantNow()
      const look = plantLookNow()
      // 꼬마전구는 0.5초마다 깜빡 (12/12)
      const tick = look.deco?.includes('lights') ? Math.floor(performance.now() / 500) % 2 : 0
      const key = `${v?.stage ?? 0}|${v?.health ?? 'ok'}|${mood}|${blink}|${look.pot}|${look.flower}|${look.season}|${look.kind}|${look.shape}|${look.glaze}|${look.deco?.join()}|${look.depth}|${face}|${tick}`
      let cells = plantCache.get(key)
      if (!cells) {
        cells = plantCells(v?.stage ?? 0, v?.health ?? 'ok', mood, blink, { ...look, face, tick })
        plantCache.set(key, cells)
      }
      return cells
    }
    void loadPlant().then(() => {
      plantCache.clear()
      kick() // 움직임 줄이기면 멈춰 있으니 한 장 다시 (12/20 D25)
    })
    // 꾸미기 (클라드 모자·화분이 계절): 공부 기록·설정으로 다시 (looks.ts)
    void refreshLooks().then(() => {
      plantCache.clear()
      kick()
    })
    /** 화분이가 혼자 하는 몸짓: 듣기 = 까딱, 밤 = 졸기, 비 = 잎 털기, 낮 = 기지개·햇볕·나비·잎 털기, 꽃 핀 나무 = 꽃 피기 */
    const plantIdleAct = (a: Agent): PlantAct => {
      const v = plantNow()
      const named = poolRef.current
      const r = rnd(a.seed++)
      const big = (v?.stage ?? 0) >= 4
      if (named === 'listen' && r < 0.75) return r < 0.4 ? 'groove' : 'dance'
      if ((moodRef.current === 'doze' || named === 'doze') && r < 0.7) return r < 0.3 ? 'doze' : r < 0.5 ? 'yawn' : big ? 'firefly' : 'doze'
      // 날씨 (12/12): 비 맞기 · 눈 맞기 · 바람에 휘청
      const w = weatherRef.current
      if (w === 'rain' && r < 0.5) return r < 0.25 ? 'shake' : 'rain'
      if (w === 'snow' && r < 0.5) return 'snow'
      if (w === 'wind' && r < 0.5) return 'wind'
      if (named === 'study' && r < 0.3) return big ? 'letters' : 'grow'
      const h = new Date().getHours()
      const opts: PlantAct[] =
        h < 11
          ? ['stretch', 'stretch', 'sun', 'butterfly', 'shake', 'yawn', 'grow', 'wave']
          : h < 18
            ? ['sun', 'butterfly', 'butterfly', 'shake', 'stretch', 'wave', 'hop', 'twinkle', 'sneeze']
            : ['butterfly', 'shake', 'stretch', 'doze', 'yawn', 'twinkle']
      // 나무가 되면 손님이 온다: 새 · 꿀벌 · 무당벌레 · 다람쥐
      if (big) opts.push('bird', 'bee', 'ladybug', h >= 18 ? 'firefly' : 'bird')
      if ((v?.stage ?? 0) >= 6) opts.push('squirrel', seasonOf() === 'autumn' ? 'leaffall' : 'squirrel')
      if ((v?.stage ?? 0) >= 7) opts.push('bloom', 'bloom', plantLookNow().kind === 'cherry' ? 'petalfall' : 'fruit')
      return pick(opts, a)
    }
    const startPlantAct = (a: Agent, act: PlantAct, byFriend = false) => {
      a.state = 'act'
      a.t = 0
      a.plantAct = act
      a.plantMood = undefined
      a.byFriend = byFriend
      a.until = PLANT_ACT_SEC[act]
    }
    if (!party)
      void getSettings().then((s) => {
        cacheCharacter(s.character ?? DEFAULT_CHARACTER)
        const next = interleave(partyList(s))
        cacheParty(partyList(s))
        if (next.join() === list.join()) return
        list = next
        if (spr) place()
        kick()
      })
    let sleepSpr: ReturnType<typeof measureSleep> | null = null
    const sheets = new Map<KiwiAct, HTMLImageElement>()
    let agents: Agent[] = []
    let last = performance.now()
    let seenReact = reactRef.current?.id
    let sayShown = ''
    let sayT = 0
    // 날씨 입자 (게임 atmos.js: 빗줄기·눈송이·나뭇잎)
    let drops: { x: number; y: number; life: number; age: number; len: number }[] = []
    const flakes: { x: number; y: number; r: number; ph: number; sp: number }[] = []
    const leaves: { x: number; y: number; rot: number; spin: number; sp: number; c: string; s: number }[] = []
    let clock = 0

    const size = () => {
      const d = Math.min(2, window.devicePixelRatio || 1)
      const W = cv.clientWidth || 300
      cv.width = Math.round(W * d)
      cv.height = Math.round(height * d)
      return { W: cv.width, H: cv.height, d }
    }
    let dim = size()
    // 연말 트리 (12/23): 그림은 stageTree.ts. 칸은 친구들과 같게, 무대보다 크면 줄인다
    const treeState = newTree()
    let guest: Agent | null = null
    /** 처음엔 곧 한 명이 다가간다 (홈은 잠깐만 보니까) */
    let treeSoon = true
    const treeKind = () => (tree ? yearTreeNow() : null)
    const treeCell = () => Math.max(1, Math.min(Math.round(k() * 0.075), Math.floor((ground() * 0.99) / TREE_H)))
    const treeX = () => dim.W - (TREE_W / 2 + 0.5) * treeCell()
    /** 트리에서 놀 때 서는 자리 */
    const treeSpot = () => treeX() - treeCell() * 9 - Math.max(1, Math.round(k() * 0.075)) * 6.5
    // 몸짓 대사 (12/23, actTalk.ts): 몸짓 하나에 한 번 골라 두고 때가 되면 띄운다. src = 말을 꺼낸 몸짓 (끊기면 대사도 지운다)
    // keep = 몸짓이 먼저 끝나도 지우지 않는 말 (톡 눌렀을 때의 맞장구: 톡 몸짓은 1초짜리도 있다)
    let chats: { a: Agent; line: string; at: number; src: Agent; act: KiwiAct; keep?: boolean }[] = []
    let clockMs = performance.now()
    const talk = (a: Agent, key: TalkKey, both = false) => {
      const cues = chatty ? ACT_TALK[key] : undefined
      if (!cues || (!both && chats.length) || Math.random() > (TALK_SURE[key] ?? TALK_ODDS)) return
      const pal = key === 'water' ? agents.find(isPlant) : agents.filter((b) => b !== a && b.state !== 'sleep').sort((p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x))[0]
      // 대사 때는 촘촘한 장면에 맞춰 적혀 있다. 단순한 그림이면 짧아진 만큼 당긴다
      const rich = RICH_SEC[key]
      const pace = rich && !a.fine && key in CLAWD_MOVES ? CLAWD_MOVES[key as ClawdMove] / rich : 1
      // 톡 눌렀을 때는 그 친구만의 말이 있으면 그 말을 더 자주 한다 (FriendDef.talk)
      const def = key === 'poke' ? FRIENDS[a.kind as FriendKind] : undefined
      const own = def?.talk
      // 또 눌렀으면 아직 안 나온 맞장구는 접는다
      if (key === 'poke') chats = chats.filter((c) => !c.keep || c.at <= clockMs)
      for (const [sec, who, every] of cues) {
        const b = who === 'me' ? a : pal
        const list = own && Math.random() < 0.7 ? own : every
        if (b) chats.push({ a: b, line: list[Math.floor(Math.random() * list.length)], at: clockMs + sec * pace * 1000, src: a, act: a.act })
        // 우리 동네 친구가 제 이야기를 하면 옆 친구가 그 고장 이야기로 받아 준다
        if (list === own && def?.place && pal && Math.random() < PLACE_REPLY_ODDS) {
          const back = placeReply(def.place, FRIENDS[pal.kind as FriendKind]?.place === def.place)
          chats.push({ a: pal, line: back[Math.floor(Math.random() * back.length)], at: clockMs + (sec + TALK_SEC + 0.1) * 1000, src: a, act: a.act, keep: true })
        }
      }
    }
    /** 지금 떠 있을 한마디 (겹치면 나중 것) */
    const chatNow = (now: number) => {
      chats = chats.filter((c) => now < c.at + TALK_SEC * 1000 && (now >= c.at || c.keep || (c.src.state === 'act' && c.src.act === c.act)))
      return chats.filter((c) => now >= c.at).pop()
    }
    const k = () => dim.H * 0.5 * scale // 키위 크기 (꼬리~부리 1.21k) — 12/6 사용자 요청으로 0.8배
    const ground = () => dim.H * 0.94

    const newIdle = (a: Agent) => {
      a.state = 'idle'
      a.t = 0
      // 잠깐만 쉬고 다시 움직인다 (혼자서도 무대를 돌아다니게)
      a.until = 0.6 + rnd(a.seed++) * 1.8
    }
    /**
     * 다음 할 일 고르기. 조건마다 주사위를 따로 굴린다
     * (12/7: 하나로 여러 조건을 보다가 밤·상황 묶음이 있으면 걷기가 아예 안 나오던 문제)
     */
    const start = (a: Agent) => {
      const m = moodRef.current
      const named = poolRef.current
      const w = weatherRef.current
      const margin = k() * 0.8
      const hi = laneRight(margin)
      // 물 주러 가다 끊긴 걸음의 「도착하면 물 주기」도 지운다 (12/24 QA F8: 다음 산책 끝에 화분과 먼 곳에서 물을 줬다)
      a.treeAfter = a.waterAfter = false
      const dozy = m === 'doze' || named === 'doze'
      // 날씨에 가끔 반응
      if (w !== 'clear' && rnd(a.seed++) < 0.15) return playFrom(a, w)
      // Clawd 는 가끔 화분이 옆까지 걸어가서 물을 준다 (12/8, 물뿌리개 물줄기가 화분에 닿는 자리로)
      const pot = agents.find(isPlant)
      if (!seated && a.kind === 'clawd' && pot && pot.state === 'idle' && plantNow()?.health !== 'wilting' && !dozy && named !== 'listen' && rnd(a.seed++) < 0.14) {
        const reach = Math.max(1, Math.round(k() * 0.075)) * 12.5
        let side = a.x < pot.x ? -1 : 1
        if (pot.x + side * reach < margin || pot.x + side * reach > dim.W - margin) side = -side
        const to = pot.x + side * reach
        if (to >= margin && to <= dim.W - margin) {
          a.state = 'walk'
          a.t = 0
          a.to = to
          a.face = a.to > a.x ? 1 : -1
          a.waterAfter = true
          return
        }
      }
      // 연말 트리 옆으로 걸어가서 놀기 (한 번에 한 명, 트리 왼쪽에 선다)
      if (!guest && treeKind() && !isPlant(a) && (treeSoon ? agents.every((b) => isPlant(b) || b.x <= a.x) : rnd(a.seed++) < (dozy ? 0.08 : 0.17))) return goTree(a)
      // 밤엔 가끔 누워서 짧게 잔다
      if (dozy && (sleepSpr || isC(a)) && rnd(a.seed++) < 0.25) {
        a.state = 'sleep'
        a.t = 0
        a.until = 5 + rnd(a.seed++) * 5
        return
      }
      const r = seated ? 0.45 + rnd(a.seed++) * 0.55 : rnd(a.seed++)
      if (r < 0.45) {
        // 절반쯤은 걸어 다닌다. 너무 가까운 곳이면 반대쪽으로 (움직임이 눈에 띄게)
        const lo = laneLeft(margin)
        const span = Math.max(1, hi - lo)
        let to = lo + rnd(a.seed++) * span
        if (Math.abs(to - a.x) < span * 0.2) to = a.x < lo + span / 2 ? lo + span * (0.6 + rnd(a.seed++) * 0.4) : lo + span * rnd(a.seed++) * 0.4
        a.state = 'walk'
        a.t = 0
        a.to = apart(a, to, lo, hi)
        a.face = a.to > a.x ? 1 : -1
      } else if (r < 0.58) {
        a.state = 'peck'
        a.t = 0
      } else if (named && r < 0.8) playFrom(a, named)
      else if (dozy) playFrom(a, 'doze')
      else if (isC(a) && rnd(a.seed++) < 0.22) playClawd(a, pick(seasonMoves(seasonOf(), new Date().getMonth() + 1), a))
      else if (isC(a)) playFrom(a, m === 'gladhop' ? 'gladhop' : 'any')
      else play(a, rnd(a.seed++) < 0.3 ? m : pick(m === 'gladhop' ? POOLS.gladhop : POOLS.any, a))
    }
    const pick = <T,>(pool: T[], a: Agent) => pool[Math.floor(rnd(a.seed++) * pool.length)]
    /** 상황 묶음에서 하나: 키위는 게임 동작, Clawd 는 코드 몸짓 */
    const playFrom = (a: Agent, pool: KiwiPool) =>
      isPlant(a) ? plantReact(a, pool) : isC(a) ? playClawd(a, pick(CLAWD_POOLS[pool] ?? CLAWD_POOLS.any, a)) : play(a, pick(POOLS[pool], a))
    /** 화분이 반응 (12/12): 건강하면 상황에 맞는 몸짓, 아니면 예전처럼 잠깐 기분만 */
    const PLANT_REACT: Partial<Record<KiwiPool | 'tap', PlantAct[]>> = {
      hello: ['wave', 'wave', 'hop'],
      tap: ['hearts', 'spin', 'shy', 'surprise', 'wave', 'hop', 'twinkle'],
      cheer: ['cheer', 'grow', 'twinkle', 'hop'],
      combo: ['cheer', 'dance', 'letters', 'twinkle'],
      gladhop: ['hop', 'dance', 'cheer'],
      study: ['letters', 'grow'],
      listen: ['dance', 'groove'],
      relief: ['hop', 'twinkle'],
      back: ['wave', 'hearts', 'hop'],
      goal: ['cheer', 'dance', 'twinkle'],
      wait: ['wave'],
    }
    const plantReact = (a: Agent, pool: KiwiPool | 'tap') => {
      const v = plantNow()
      const opts = PLANT_REACT[pool]
      const ok = !reduce && (v?.health ?? 'ok') === 'ok' && (v?.mood ?? 'sleep') !== 'sleep' && a.state !== 'walk'
      if (!ok || !opts) return plantAct(a, pool === 'sorry' || pool === 'oops' ? 'worried' : 'grin')
      // 글자가 열리는 몸짓은 나무가 된 뒤에만
      const list = (v?.stage ?? 0) >= 4 ? opts : opts.filter((x) => x !== 'letters')
      startPlantAct(a, pick(list.length ? list : opts, a))
    }
    /** 화분이 반응: 잠깐 그 기분의 움직임 (기쁨 = 폴짝, 걱정 = 축 처짐) */
    const plantAct = (a: Agent, mood: PlantMood) => {
      a.state = 'act'
      a.t = 0
      a.until = 1.6
      a.plantMood = mood
    }
    // 시험용: 주소 뒤에 ?act=letter 처럼 적으면 쉬다가 하는 몸짓이 모두 그것이 된다
    const forcedAct = new URLSearchParams(location.search).get('act') as ClawdMove | null
    const playClawd = (a: Agent, move: ClawdMove, words?: TalkKey) => {
      let m = forcedAct && forcedAct in CLAWD_MOVES && move !== 'snowback' && move !== 'trim' && words !== 'poke' ? forcedAct : move
      a.fine = fineMovesNow() && canFine(a.kind)
      const ahead = (d: number) => (d > 0 ? (treeKind() ? treeX() - treeCell() * 10 : dim.W) - a.x : a.x)
      // 어느 쪽으로도 펼칠 자리가 없는 작은 무대(학습 화면의 공부 친구)에서는 단순한 판으로 한다 (12/25)
      if (a.fine && (RICH_ROOM[m] ?? 0) * Math.max(1, Math.round(k() * 0.075)) > Math.max(ahead(1), ahead(-1))) a.fine = false
      // 편지 장면은 촘촘하게만 있다
      if (m === 'letter' && !a.fine) m = 'gift'
      a.state = 'act'
      a.t = 0
      a.act = m as unknown as KiwiAct
      a.until = moveSec(m, a.fine)
      a.gap = undefined
      // 앞에 펼칠 것이 많은 몸짓은 넓은 쪽을 보고 한다
      const need = (a.fine ? (RICH_ROOM[m] ?? 0) : 0) * Math.max(1, Math.round(k() * 0.075))
      if (need > ahead(a.face) && ahead(-a.face) > ahead(a.face)) a.face = a.face > 0 ? -1 : 1
      // 양쪽 다 넓으면 친구가 적은 쪽을 본다 (편지나 눈사람이 친구 얼굴을 덮지 않게)
      else if (need && need <= ahead(-a.face)) {
        const crowd = (d: number) => agents.filter((b) => b !== a && (b.x - a.x) * d > 0 && (b.x - a.x) * d < need + k() * 0.5).length
        if (crowd(-a.face) < crowd(a.face)) a.face = a.face > 0 ? -1 : 1
      }
      if (m === 'snowfight') snowPair(a)
      if (m !== 'snowback') talk(a, words ?? m, m === 'snowfight' || words === 'poke')
    }
    /** 트리 옆 자리로 걸어간다 */
    const goTree = (a: Agent) => {
      treeSoon = false
      guest = a
      a.state = 'walk'
      a.t = 0
      a.to = treeSpot()
      a.face = a.to > a.x ? 1 : -1
      a.peckAfter = false
      a.waterAfter = false
      a.treeAfter = true
      // 자리에 먼저 서 있던 친구는 비켜 준다
      for (const b of agents) if (b !== a && !isPlant(b) && b.state !== 'act' && Math.abs(b.x - a.to) < k() * 0.95) stepBack(b)
    }
    /** 트리 옆자리를 비우고 제 구역으로 돌아간다 */
    const stepBack = (a: Agent) => {
      const margin = k() * 0.8
      const lo = laneLeft(margin)
      const hi = laneRight(margin)
      a.state = 'walk'
      a.t = 0
      a.peckAfter = a.waterAfter = a.treeAfter = false
      a.to = apart(a, hi - rnd(a.seed++) * (hi - lo) * 0.6, lo, hi)
      a.face = a.to > a.x ? 1 : -1
    }
    /** 트리 옆에 도착: 빈 가지가 있으면 대개 방울을 달고, 아니면 구경 · 선물 · 종. 키위는 올려다본다 */
    const playTree = (a: Agent) => {
      a.face = 1
      if (!isC(a)) {
        treeState.flash = Math.max(treeState.flash, 1.6)
        return play(a, pick(['lookup', 'joy', 'eager'] as KiwiAct[], a))
      }
      const room = treeState.hung < BAUBLES.length && !treeState.full
      if (room && rnd(a.seed++) < 0.7) {
        a.seed = Math.ceil(a.seed / 4) * 4 + (treeState.hung % 4) // 손에 든 방울 색 = 달릴 방울 색
        return playClawd(a, 'trim')
      }
      // 새해 첫 주엔 구경하며 새해 인사를 나눈다
      if (treeKind() === 'newyear') playClawd(a, pick(['treegaze', 'treegaze', 'carol', 'sunrise'], a), 'newyear')
      else playClawd(a, pick(['treegaze', 'treegaze', 'gift', 'carol'], a))
      treeState.flash = Math.max(treeState.flash, 1.6)
    }
    /** 트리 시간: 날아간 방울이 걸리는 때, 번쩍임, 다 달린 뒤 다시 비우기 */
    const tickTree = (dt: number) => {
      const s = treeState
      s.flash = Math.max(0, s.flash - dt)
      s.pop = Math.max(0, s.pop - dt)
      if (s.full > 0) {
        s.full -= dt
        if (s.full <= 0) Object.assign(s, newTree())
      }
      const g = guest
      if (!g) return
      if (g.state === 'act' && (g.act as string) === 'trim') {
        if (g.t >= TRIM_LAND && g.t - dt < TRIM_LAND && s.hung < BAUBLES.length) {
          s.hung++
          s.pop = 0.7
          s.flash = 0.8
          if (s.hung === BAUBLES.length) {
            // 다 달았다: 전구가 번쩍이고 다 같이 기뻐한다. 한참 뒤에 다시 처음처럼
            s.flash = 5
            s.full = 45
            chats = []
            for (const b of agents) if (b !== g && b.state !== 'sleep' && !isPlant(b)) playFrom(b, 'gladhop')
            chats = []
            talk(g, 'treefull')
          }
        }
      } else if (!g.treeAfter && g.state !== 'act') {
        guest = null
        if (g.state === 'idle' && Math.abs(g.x - treeSpot()) < k() * 0.5) stepBack(g)
      }
    }
    /** 눈싸움 (12/22): 놀고 있는 픽셀 친구가 가까이 있으면 마주 보고 서로 던진다. 없으면 혼자 멀리 던지고 날아온 눈에 맞는다 */
    const snowPair = (a: Agent) => {
      const kk = k()
      const free = (b: Agent) => b !== a && isC(b) && (b.state === 'idle' || b.state === 'peck' || (b.state === 'walk' && !b.waterAfter && !b.treeAfter))
      const far = (b: Agent) => Math.abs(b.x - a.x)
      const foe = agents.filter((b) => free(b) && far(b) > kk * 1.1).sort((b, d) => far(b) - far(d))[0]
      if (!foe) return
      a.face = foe.x > a.x ? 1 : -1
      playClawd(foe, 'snowback')
      foe.face = a.face === 1 ? -1 : 1
      a.gap = foe.gap = Math.round(far(foe) / Math.max(1, Math.round(kk * 0.075)))
      chats = []
      talk(foe, 'snowback', true)
    }
    // 띠 그림은 그 동작을 처음 할 때 받는다 (받는 동안은 그냥 서 있다가 다음에)
    const play = (a: Agent, act: KiwiAct) => {
      if (!acts[act]) return newIdle(a)
      if (!sheets.get(act)) {
        void load(`${BASE}kiwi/${act}.webp`).then((im) => sheets.set(act, im)).catch(() => {})
        return newIdle(a)
      }
      a.state = 'act'
      a.t = 0
      a.act = act
    }

    /** 학습 중 무대는 좁아서 화분이와 겹친다 (12/21) → 화분이는 왼쪽 끝에 두고 친구는 그 오른쪽에서만 걷는다. 화분이가 없으면 여백까지 */
    const laneLeft = (margin: number) => {
      const p = buddy ? agents.find(isPlant) : undefined
      return p ? Math.min(p.x + k() * 1.25, dim.W - margin) : margin
    }
    /** 연말 트리가 서면 트리 옆 한 자리를 비워 두고 그 왼쪽까지만 */
    const laneRight = (margin: number) => {
      const edge = dim.W - margin
      return treeKind() ? Math.min(edge, treeSpot() - k() * 1.05) : edge
    }
    /** 멈춰 설 자리가 다른 친구와 겹치면 옆으로 비킨다 (12/22: 클라드가 화분이 앞을 가리고 섰다). 자리가 없으면 고른 그대로 */
    const apart = (a: Agent, to: number, lo: number, hi: number) => {
      const gap = k() * 1.05
      const spots = agents.filter((q) => q !== a).map((q) => (q.state === 'walk' ? q.to : q.x))
      const free = (x: number) => x >= lo && x <= hi && spots.every((q) => Math.abs(q - x) >= gap - 0.5)
      if (free(to)) return to
      const tries = spots.flatMap((q) => [q - gap, q + gap]).filter(free)
      return tries.length ? tries.reduce((m, x) => (Math.abs(x - to) < Math.abs(m - to) ? x : m)) : to
    }
    const place = () => {
      const kk = k()
      guest = null
      treeSoon = true
      chats = []
      const n = Math.max(1, Math.min(PARTY_MAX, count ?? list.length))
      const right = laneRight(kk * 0.8)
      const mid = (kk * 0.8 + right) / 2
      const span = Math.min(right - kk * 0.8, kk * 1.5 * (n - 1))
      agents = Array.from({ length: n }, (_, i) => ({
        x: mid - span / 2 + (n > 1 ? (span * i) / (n - 1) : 0),
        face: (i % 2 ? -1 : 1) as 1 | -1,
        state: 'idle',
        t: 0,
        until: 0.4 + i * 0.7,
        to: 0,
        phase: i,
        act: moodRef.current,
        seed: Math.floor(Math.random() * 1000) + i * 17,
        kind: kindAt(i),
      }))
      if (seated) {
        for (const [i, a] of agents.entries()) a.x = (dim.W * (i + 0.5)) / n
        return
      }
      // 화분이는 왼쪽에 서 있고, 친구들은 오른쪽을 돌아다닌다
      const p = agents.find(isPlant)
      if (p) p.x = n > 1 ? (buddy ? kk * 0.8 : Math.max(kk * 0.9, dim.W * 0.22)) : mid
      if (p && buddy && n > 1) {
        const lo = laneLeft(kk * 0.8)
        const others = agents.filter((a) => a !== p)
        for (const [i, a] of others.entries()) a.x = lo + ((dim.W - kk * 0.8 - lo) * (i + 0.5)) / others.length
      }
    }

    const drawLegs = (c: CanvasRenderingContext2D, kk: number, st: number, bob: number) => {
      c.strokeStyle = LEG
      for (const [hx, sgn] of [
        [-0.1, -1],
        [0.1, 1],
      ]) {
        const fx = hx * kk + sgn * st * 0.09 * kk
        const fy = -Math.max(0, sgn * st) * 0.05 * kk
        c.lineWidth = 0.035 * kk
        c.beginPath()
        c.moveTo(hx * kk, -0.16 * kk - bob)
        c.lineTo(fx, fy)
        c.stroke()
        c.lineWidth = 0.045 * kk
        c.beginPath()
        for (const [tx, ty] of [
          [0.13, -0.005],
          [0.12, 0.04],
          [0.075, 0.072],
          [-0.03, 0.012],
        ]) {
          c.moveTo(fx, fy)
          c.lineTo(fx + tx * kk, fy + ty * kk)
        }
        c.stroke()
      }
    }

    const frame = (now: number) => {
      raf = 0
      if (!want()) return
      // 30fps 로 묶기: 그린 프레임에서만 last 를 바꾸므로 dt 는 실제 지난 시간 그대로 (움직임 줄이기는 한 장이라 묶지 않음)
      if (!reduce && now >= livelyUntil && now - last < MIN_DT - 1) {
        raf = requestAnimationFrame(frame)
        return
      }
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      clockMs = now
      const c = cv.getContext('2d')!
      c.clearRect(0, 0, dim.W, dim.H)
      // 바로 반응 (맞힘·틀림): 자고 있어도 깨서
      const rq = reactRef.current
      if (rq && rq.id !== seenReact) {
        seenReact = rq.id
        livelyUntil = now + LIVELY_MS
        if (!reduce) for (const a of agents) playFrom(a, rq.pool)
      }
      if (spr) {
        const kk = k()
        const G = ground()
        // 연말 트리는 친구들 뒤에. 새해 첫 주엔 선물 대신 새해 숫자판
        const tk = treeKind()
        if (tk) {
          if (!reduce) tickTree(dt)
          c.save()
          c.fillStyle = 'rgba(0,0,0,0.28)'
          c.beginPath()
          c.ellipse(treeX(), G + 0.02 * kk, treeCell() * 9, kk * 0.07, 0, 0, Math.PI * 2)
          c.fill()
          c.restore()
          drawTree(c, treeX(), G, treeCell(), treeState, reduce ? 0 : now / 1000, tk === 'newyear' ? new Date().getFullYear() : undefined)
        }
        // 넓게 펼치는 몸짓을 하는 친구는 맨 앞에 그린다 (소품이 옆 친구에 가리지 않게)
        const wide = (a: Agent) => a.state === 'act' && a.fine && a.act in RICH_ROOM
        for (const a of agents.some(wide) ? [...agents.filter((b) => !wide(b)), ...agents.filter(wide)] : agents) {
          if (isPlant(a)) {
            // 화분이: 기분은 자란 모습(srs/plant.ts)에서, 누르거나 반응하면 잠깐 바뀐다.
            // 작을 땐(첫 가지까지) 화분째 깡총깡총 뛰어 옮겨 다니고, 가지를 뻗기 시작하면 제자리에 서 있다 (12/8)
            a.t += dt
            const v = plantNow()
            const small = !seated && !(buddy && agents.length > 1) && (v?.stage ?? 0) <= 3
            if (a.state === 'act' && a.t > a.until) {
              a.state = 'idle'
              a.plantMood = undefined
              a.plantAct = undefined
              a.t = 0
              a.until = 2 + rnd(a.seed++) * 3
            }
            // 쉬다가 가끔 혼자 몸짓 (건강할 때만 — 목마르거나 시들면 그 모습 그대로). 작으면 반쯤은 깡총 옮겨 다니기
            const healthy = (v?.health ?? 'ok') === 'ok' && (v?.mood ?? 'sleep') !== 'sleep'
            if (!reduce && healthy && a.state === 'idle' && a.t > a.until && (!small || rnd(a.seed++) < 0.5)) startPlantAct(a, plantIdleAct(a))
            else if (!reduce && small && a.state === 'idle' && a.t > a.until && (v?.mood ?? 'sleep') !== 'sleep') {
              const margin = kk * 0.8
              const hi = laneRight(margin)
              a.to = apart(a, margin + rnd(a.seed++) * Math.max(1, hi - margin), margin, hi)
              a.face = a.to > a.x ? 1 : -1
              a.state = 'walk'
              a.t = 0
              a.phase = 0
            } else if (a.state === 'walk') {
              if (!small || reduce) a.state = 'idle'
              else {
                a.phase += dt / 0.42
                const step = kk * 0.55 * dt
                if (Math.abs(a.to - a.x) <= step) {
                  a.x = a.to
                  a.state = 'idle'
                  a.t = 0
                  a.until = 2.5 + rnd(a.seed++) * 3.5
                } else a.x += Math.sign(a.to - a.x) * step
              }
            }
            const t = now / 1000 + a.seed
            // 촘촘하게(12/25): 화분이 몸짓에도 사이 장면 (뜨기 전 움츠림, 착지 눌림, 흔들림 되튐)
            const actAt = (x: number) => plantActPose(a.plantAct!, x)
            const ap = a.state === 'act' && a.plantAct && !reduce ? (fineMovesNow() ? finePlant(actAt, a.t, PLANT_ACT_SEC[a.plantAct]) : actAt(a.t)) : null
            const mood: PlantMood = ap ? ap.mood : a.state === 'act' && a.plantMood ? a.plantMood : (v?.mood ?? 'sleep')
            const blink = ap ? ap.blink : mood !== 'grin' && t % 3.4 < 0.13
            let cells = plantCellsFor(mood, blink, ap?.face)
            if (ap?.bloomN !== undefined) cells = plantBloomCells(cells, ap.bloomN, plantLookNow())
            // 칸 크기: 친구들과 같게, 나무가 커서 무대를 넘으면 그만큼 줄인다 (씨앗·새싹 화분이 너무 작지 않게)
            const cell = Math.max(1, Math.floor(Math.min(kk * 0.075, (G * 0.97) / (PLANT_H - plantTop(cells) + 1))))
            const hop = a.state === 'walk' ? Math.abs(Math.sin(a.phase * Math.PI)) : 0
            const m = reduce
              ? {}
              : a.state === 'walk'
                ? { sway: -a.face * hop * 0.9, lift: hop * 2.4, sy: hop < 0.12 ? 0.92 : 1 }
                : ap
                  ? { sway: ap.sway, lift: ap.lift, sy: ap.sy, dx: ap.dx, sx: ap.sx }
                  : plantMotion(mood, a.state === 'act' ? a.t : t)
            c.save()
            c.fillStyle = 'rgba(0,0,0,0.28)'
            c.beginPath()
            c.ellipse(a.x, G + cell * 0.5, cell * 6.5, cell * 1.1, 0, 0, Math.PI * 2)
            c.fill()
            c.restore()
            drawPlant(c, cells, a.x, G, cell, { ...m, t })
            if (ap && a.plantAct && !(a.plantAct === 'water' && a.byFriend)) drawPlantAct(c, a.plantAct, a.t, a.x, G, cell, plantTop(cells))
            a.head = ((PLANT_H - plantTop(cells)) * cell) / kk
            continue
          }
          if (!reduce) {
            a.t += dt
            if (a.state === 'idle' && a.t > a.until) start(a)
            else if (a.state === 'walk') {
              a.phase += dt * (Math.PI / 0.16)
              const v = kk * 0.9 * dt
              if (Math.abs(a.to - a.x) <= v) {
                a.x = a.to
                const pot = a.waterAfter ? agents.find(isPlant) : undefined
                a.waterAfter = false
                if (pot) {
                  a.face = pot.x > a.x ? 1 : -1
                  playClawd(a, 'water')
                  if (pot.state !== 'walk') startPlantAct(pot, 'water', true)
                } else if (a.treeAfter) {
                  a.treeAfter = false
                  playTree(a)
                } else if (a.peckAfter) {
                  a.peckAfter = false
                  a.state = 'peck'
                  a.t = 0
                } else newIdle(a)
              } else a.x += Math.sign(a.to - a.x) * v
            } else if (a.state === 'peck' && a.t > 0.9) newIdle(a)
            else if (a.state === 'sleep' && a.t > a.until) newIdle(a)
            else if (a.state === 'hop' && a.t > HOP && isC(a)) playFrom(a, 'gladhop')
            else if (a.state === 'hop' && a.t > HOP) play(a, moodRef.current === 'doze' ? 'breath' : moodRef.current === 'breath' ? 'eager' : moodRef.current)
            else if (a.state === 'act') {
              const ac = acts[a.act] as Act | undefined
              if (!ac || isC(a) ? a.t > a.until : a.t > ac.n / ac.fps) newIdle(a)
            }
          }
          const moving = a.state === 'walk'
          const st = moving ? Math.sin(a.phase) : 0
          const bob = moving ? Math.abs(st) * 0.035 * kk : Math.sin(now / 1000 * 2.2 + a.seed) * 0.006 * kk
          const hopY = a.state === 'hop' ? Math.sin((a.t / HOP) * Math.PI) * 0.35 * kk : 0
          // 그림자
          c.save()
          c.fillStyle = 'rgba(0,0,0,0.28)'
          c.beginPath()
          c.ellipse(a.x, G + 0.02 * kk, kk * 0.42 * (1 - hopY / kk / 2), kk * 0.07, 0, 0, Math.PI * 2)
          c.fill()
          c.restore()

          if (isC(a)) {
            const { pose, lift } = clawdPose(a, st, now, kk)
            // 듣기 모드에선 헤드폰을 쓴다 (12/19: 디제잉은 헤드폰이 이미 있고, 디스코는 미러볼을 그대로 둔다)
            if (poolRef.current === 'listen' && pose.extra !== 'djdeck' && pose.extra !== 'discoball') pose.extra = 'headphones'
            const outfit = clawdOutfitNow()
            const phones = pose.extra === 'headphones' || pose.extra === 'djdeck'
            if (outfit && !(phones && outfit !== 'scarf' && outfit !== 'glasses')) pose.outfit = outfit
            // 12/12: 색과 무늬(Clawd 만) · 입체 모습(친구들도)
            if (a.kind === 'clawd') {
              pose.skin = clawdSkinNow()
              pose.skinT = now / 1000
            }
            if (charDepthNow()) pose.depth = 2
            // 선인장은 바퀴로 굴러가니 걸을 때 몸이 뜨지 않는다
            drawClawd(c, a.x, G - hopY - (a.kind === 'cactus' && a.state === 'walk' ? 0 : lift), Math.max(1, Math.round(kk * 0.075)), pose, a.face < 0 ? -1 : 1, a.kind as PixelKind)
            // 트리로 던진 방울: 손을 떠나 가지에 걸릴 때까지
            if (tk && a === guest && a.state === 'act' && (a.act as string) === 'trim' && a.t >= TRIM_THROW && a.t < TRIM_LAND && treeState.hung < BAUBLES.length) {
              const p = Math.max(1, Math.round(kk * 0.075))
              drawFlyingBauble(c, treeX(), G, treeCell(), [a.x + p * 7, G - p * 13], treeState.hung, (a.t - TRIM_THROW) / (TRIM_LAND - TRIM_THROW))
            }
            continue
          }
          if (a.state === 'sleep' && sleepSpr) {
            const sit = Math.min(1, a.t / 0.45)
            const breath = Math.sin(now / 1000 * 1.6 + a.seed) * 0.018
            c.save()
            c.translate(a.x, G)
            c.scale(a.face, 1 + breath + (1 - sit) * 0.08)
            c.drawImage(sleepSpr.img, sleepSpr.x * kk, sleepSpr.y * kk, sleepSpr.w * kk, sleepSpr.h * kk)
            c.restore()
            continue
          }
          c.save()
          c.translate(a.x, G - hopY)
          c.scale(a.face, 1)
          c.lineCap = 'round'
          c.lineJoin = 'round'
          const ac = a.state === 'act' ? (acts[a.act] as Act) : null
          if (!ac || ac.legs) drawLegs(c, kk, st, bob)
          c.translate(0, -bob)
          const peck = a.state === 'peck' ? Math.abs(Math.sin((a.t / 0.9) * Math.PI * 2)) : 0
          if (peck) {
            c.translate(HIP[0] * kk, HIP[1] * kk)
            c.rotate(peck * spr.tilt)
            c.translate(-HIP[0] * kk, -HIP[1] * kk)
          }
          if (moving) {
            c.translate(0, -0.15 * kk)
            c.rotate(st * 0.035)
            c.translate(0, 0.15 * kk)
          }
          const sheet = ac && sheets.get(a.act)
          if (ac && sheet) {
            const i = Math.min(ac.n - 1, Math.floor(a.t * ac.fps))
            const u = spr.w / spr.img.naturalWidth
            c.drawImage(sheet, (i % ac.cols) * ac.fw, Math.floor(i / ac.cols) * ac.fh, ac.fw, ac.fh, spr.x * kk + ac.ox * u * kk, spr.y * kk + ac.oy * u * kk, ac.dw * u * kk, ac.dh * u * kk)
          } else c.drawImage(spr.img, spr.x * kk, spr.y * kk, spr.w * kk, spr.h * kk)
          c.restore()
        }
      }
      // 대사: 친구마다 머리 위에 한 줄 (배열이면 i 번째 친구, 바뀌면 0.3초 동안 떠오르며 나타남)
      const said = sayRef.current
      const talks = Array.isArray(said) ? said : [said ?? null]
      const sayKey = talks.join('|')
      if (sayKey !== sayShown) {
        sayShown = sayKey
        sayT = now
      }
      // 몸짓 대사가 떠 있으면 그것만, 아니면 평소 대사
      const chat = reduce ? undefined : chatNow(now)
      const bubbles = chat ? [{ a: chat.a, line: chat.line, since: chat.at }] : talks.map((line, i) => ({ a: agents[i], line, since: sayT }))
      if (spr)
        bubbles.forEach(({ a, line, since }) => {
          if (!line || !a) return
          const kk = k()
          const G = ground()
          // 한 줄로만 (12/7 사용자): 무대보다 길면 글자를 줄여서 맞춘다
          let fs = Math.round(Math.max(11, Math.min(14, kk * 0.3)) * dim.d)
          c.save()
          const setFont = () => (c.font = `700 ${fs}px Pretendard Variable, Pretendard, system-ui, sans-serif`)
          setFont()
          while (fs > 9 * dim.d && c.measureText(line).width > dim.W - 16 * dim.d) {
            fs -= dim.d
            setFont()
          }
          c.textAlign = 'center'
          c.textBaseline = 'bottom'
          const w = c.measureText(line).width
          // Clawd 는 모자 높이까지 (12/22). 몸은 10칸이고 옷마다 솟은 칸이 다르다 (12/28)
          const hatTop = ((10 + hatRows(clawdOutfitNow())) * Math.max(1, Math.round(kk * 0.075))) / kk
          const headOf = (q: Agent) => (isPlant(q) ? (q.head ?? 0.8) + 0.05 : q.kind === 'clawd' ? Math.max(1.0, hatTop) : q.state === 'sleep' ? 0.62 : 1.0)
          // 움직임 줄이기면 한 장만 그리므로 떠오르기 없이 바로 보인다 (12/20 D25: 첫 장이 투명하게 남던 것)
          const p = reduce ? 1 : Math.min(1, (now - since) / 300)
          // 연말 트리를 가리지 않게, 들어가면 트리 왼쪽에 띄운다
          const right = treeKind() && w < treeX() - treeCell() * 8 - 8 * dim.d ? treeX() - treeCell() * 8 : dim.W - 4 * dim.d
          const x = Math.max(w / 2 + 4 * dim.d, Math.min(right - w / 2, a.x))
          // 글자 폭 안에 선 친구 중 가장 높은 머리 위로 (12/22: 작은 화분이의 말이 옆 Clawd 머리에 겹쳤다)
          const head = Math.max(headOf(a), ...agents.filter((q) => Math.abs(q.x - x) < w / 2 + kk * 0.45).map(headOf))
          const y = Math.max(fs + 3 * dim.d, G - head * kk - 6 * dim.d) + (1 - p) * 6 * dim.d
          c.globalAlpha = p
          c.lineJoin = 'round'
          c.lineWidth = 3 * dim.d
          c.strokeStyle = 'rgba(15,17,21,0.85)'
          c.fillStyle = '#eceef2'
          c.strokeText(line, x, y)
          c.fillText(line, x, y)
          c.restore()
        })
      // 잘 때: 머리 위에 z z (게임 drawSleep 과 같은 색)
      if (spr) {
        const kk = k()
        const G = ground()
        for (const a of agents) {
          if (isPlant(a)) continue
          const sleeping = a.state === 'sleep' && a.t > 1.2 && a.t < a.until - 0.3
          if (!sleeping && (a.state !== 'act' || !SLEEPY.has(a.act))) continue
          if (!sleeping) {
            const dur = (acts[a.act] as Act).n / (acts[a.act] as Act).fps
            if (a.t < 0.9 || a.t > dur - 0.5) continue
          }
          c.save()
          c.lineJoin = 'round'
          c.fillStyle = '#fff8ea'
          c.strokeStyle = 'rgba(70, 48, 28, 0.45)'
          c.lineWidth = Math.max(1, kk * 0.022)
          for (let i = 0; i < 2; i++) {
            const ph = ((a.t - 0.9) * 0.55 + i * 0.5) % 1
            const size = kk * (0.16 + i * 0.06)
            c.globalAlpha = Math.sin(ph * Math.PI)
            c.font = `bold ${size}px sans-serif`
            const x = a.x + a.face * (0.25 + ph * 0.25 + i * 0.12) * kk
            const y = G - (0.7 + ph * 0.45 + i * 0.1) * kk
            c.strokeText(i ? 'Z' : 'z', x, y)
            c.fillText(i ? 'Z' : 'z', x, y)
          }
          c.restore()
        }
      }
      // 날씨 (게임 atmos.js 의 수치를 작은 무대에 맞게: u = 화면 배율)
      {
        const W = dim.W
        const H = dim.H
        const u = dim.d * 0.8
        const area = (W * H) / 1e6
        const w = reduce ? 'clear' : weatherRef.current
        clock += dt
        if (w === 'rain') {
          const n = 260 * area * dt * 10
          for (let i = 0; i < n; i++) if (Math.random() < 0.1) drops.push({ x: Math.random() * W, y: Math.random() * H * 0.9, life: 0.26 + Math.random() * 0.14, age: 0, len: (16 + Math.random() * 10) * u })
        }
        for (const d of drops) d.age += dt
        drops = drops.filter((d) => d.age < d.life)
        if (drops.length) {
          c.save()
          c.lineWidth = Math.max(1, 1.2 * u)
          c.lineCap = 'round'
          c.strokeStyle = 'rgb(232,238,244)'
          for (const d of drops) {
            const kq = d.age / d.life
            c.globalAlpha = Math.sin(Math.PI * kq) * 0.45
            c.beginPath()
            c.moveTo(d.x + d.len * 0.4 * kq, d.y + d.len * kq)
            c.lineTo(d.x + d.len * 0.4 * (kq + 0.5), d.y + d.len * (kq + 0.5))
            c.stroke()
          }
          c.restore()
        }
        const nSnow = w === 'snow' ? Math.round(170 * area * 3) : 0
        while (flakes.length < nSnow) flakes.push({ x: Math.random() * W, y: Math.random() * H, r: (1.4 + Math.random() * 2.2) * u, ph: Math.random() * 6.28, sp: (10 + Math.random() * 14) * u })
        if (flakes.length > nSnow) flakes.length = nSnow
        if (flakes.length) {
          for (const f of flakes) {
            f.y += f.sp * dt
            f.x += Math.sin(clock * 0.8 + f.ph) * 12 * u * dt
            if (f.y > H + 5) {
              f.y = -5
              f.x = Math.random() * W
            }
          }
          c.save()
          c.fillStyle = 'rgba(255,255,255,0.92)'
          c.beginPath()
          for (const f of flakes) {
            c.moveTo(f.x + f.r, f.y)
            c.arc(f.x, f.y, f.r, 0, 6.29)
          }
          c.fill()
          c.restore()
        }
        const nLeaf = w === 'wind' ? Math.round(26 * Math.sqrt(area * 2)) : 0
        while (leaves.length < nLeaf) leaves.push({ x: -20 - Math.random() * W * 0.5, y: Math.random() * H * 0.85, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 6, sp: (90 + Math.random() * 90) * u, c: Math.random() < 0.6 ? '#5E7F68' : '#D9A960', s: (4 + Math.random() * 3) * u })
        if (leaves.length > nLeaf) leaves.length = nLeaf
        for (const l of leaves) {
          l.x += l.sp * dt
          l.y += Math.sin(clock * 2 + l.rot) * 20 * u * dt
          l.rot += l.spin * dt
          if (l.x > W + 20) {
            l.x = -20
            l.y = Math.random() * H * 0.85
          }
          c.save()
          c.translate(l.x, l.y)
          c.rotate(l.rot)
          c.fillStyle = l.c
          c.beginPath()
          c.ellipse(0, 0, l.s, l.s * 0.45, 0, 0, 6.29)
          c.fill()
          c.restore()
        }
      }
      if (!reduce) raf = requestAnimationFrame(frame)
    }

    // 누르면 가장 가까운 키위가 폴짝
    const onTap = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect()
      const x = (e.clientX - r.left) * dim.d
      // 트리를 누르면 전구가 번쩍이고, 놀고 있던 가까운 친구가 다가간다
      if (!reduce && treeKind() && Math.abs(x - treeX()) < treeCell() * 9) {
        livelyUntil = performance.now() + LIVELY_MS
        treeState.flash = 2.4
        const free = agents.filter((g) => !isPlant(g) && g.state !== 'act' && g.state !== 'sleep').sort((p, q) => q.x - p.x)[0]
        if (!guest && free) goTree(free)
        return
      }
      const near = agents.reduce<Agent | null>((b, g) => (!b || Math.abs(g.x - x) < Math.abs(b.x - x) ? g : b), null)
      if (!near || reduce) return
      livelyUntil = performance.now() + LIVELY_MS
      const kk = k()
      // 화분이를 누르면 기뻐서 폴짝 (걸어가지는 않는다)
      if (isPlant(near) && Math.abs(near.x - x) < kk * 0.7) {
        feelSfx.cue('poke')
        return plantReact(near, 'tap')
      }
      const a = isPlant(near) ? agents.filter((g) => !isPlant(g)).reduce<Agent | null>((b, g) => (!b || Math.abs(g.x - x) < Math.abs(b.x - x) ? g : b), null) : near
      if (!a) return
      if (Math.abs(a.x - x) < kk * 0.45 && a.state !== 'sleep') {
        // 직접 눌렀으면 반가워하는 몸짓 (12/25: 콕 하는 작은 소리도)
        chats = []
        feelSfx.cue('poke')
        if (isC(a)) playClawd(a, pick(CLAWD_POOLS.tap, a), 'poke')
        else play(a, pick(['cheernod', 'tilt', 'nod', 'giggle', 'wag'] as KiwiAct[], a))
        return
      }
      const margin = kk * 0.6
      a.treeAfter = a.waterAfter = false
      a.to = Math.max(margin, Math.min(laneRight(margin), x))
      a.face = a.to > a.x ? 1 : -1
      a.state = 'walk'
      a.t = 0
      a.peckAfter = true
    }
    cv.addEventListener('pointerdown', onTap)
    const ro = new ResizeObserver(() => {
      const old = dim.W
      dim = size()
      if (old) for (const a of agents) a.x = (a.x / old) * dim.W
      kick() // 크기가 바뀌면 캔버스가 지워지므로 멈춰 있어도 한 장 다시
    })
    ro.observe(cv)
    const onVis = () => (document.hidden ? stop() : kick())
    document.addEventListener('visibilitychange', onVis)
    // 스크롤 밖으로 나가면 멈춤 (12/20 D25). 투명도(opacity-0)는 여기서 못 알아채므로 paused 를 따로 받는다
    const io =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(([e]) => {
            onScreen = !!e && e.isIntersecting
            if (onScreen) kick()
            else stop()
          })
    io?.observe(cv)
    kickRef.current = kick

    void load(`${BASE}kiwi/sleep.webp`).then((img) => {
      if (!alive) return
      sleepSpr = measureSleep(img)
      kick() // 움직임 줄이기면 한 장만 그리므로 받은 뒤 다시 (12/20 D25)
    }).catch(() => {})
    void load(`${BASE}kiwi/body.webp`).then((img) => {
      if (!alive) return
      spr = measure(img)
      place()
      kick()
    }).catch(() => {})
    // 학습 중 친구: 반응 동작을 미리 (처음 맞혔을 때 바로 움직이게)
    if (buddy && list.includes('kiwi'))
      for (const act of [...POOLS.cheer, ...POOLS.sorry, ...POOLS.combo])
        void load(`${BASE}kiwi/${act}.webp`).then((im) => sheets.set(act, im)).catch(() => {})
    // 지금 기분의 동작만 먼저 받아 둔다 (나머지는 할 때 받음)
    const mood0 = moodRef.current
    void load(`${BASE}kiwi/${mood0}.webp`)
      .then((im) => {
        sheets.set(mood0, im)
        kick()
      })
      .catch(() => {})
    // 대사 글꼴이 늦게 오면 한 장 다시 (움직임 줄이기)
    void document.fonts?.ready.then(() => kick())
    kick()

    return () => {
      alive = false
      stop()
      kickRef.current = () => {}
      cv.removeEventListener('pointerdown', onTap)
      document.removeEventListener('visibilitychange', onVis)
      ro.disconnect()
      io?.disconnect()
    }
  }, [count, height, party?.join(), buddy, scale, seated, tree, chatty])

  // paused 가 풀리거나, 반응·대사·묶음(듣기면 헤드폰)이 바뀌면 다시 돌린다 (돌고 있으면 그대로). 움직임 줄이기면 바뀐 모습을 한 장 그린다 (12/20 D25)
  const sayKey = Array.isArray(say) ? say.join('|') : (say ?? '')
  useEffect(() => {
    kickRef.current()
  }, [paused, react?.id, sayKey, pool])

  return <canvas ref={ref} aria-hidden className={className} style={{ width: '100%', height, display: 'block', touchAction: 'manipulation' }} />
}
