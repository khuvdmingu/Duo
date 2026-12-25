import type { ClawdOutfit } from './clawd'
import type { ClawdSkin } from './clawdLooks'
import type { PlantLook, PlantSeason } from './plant'
import type { PlantDeco } from './plantMore'
import { yearTree } from './stageTree'
import { getSettings } from '@/srs/session'
import { dayKey, getDays, streakOf } from '@/srs/streak'

/*
 * 꾸미기 (12/8): 클라드가 쓰는 것과 화분이 모습.
 * 클라드 「자동」 = 공부한 만큼 보상 + 계절
 *   연속 학습 목표(기본 30일) 달성 → 왕관 · 오늘 목표를 채움 → 학사모
 *   그 밖엔 계절: 12월 산타 모자 · 1~2월 방울 비니 · 3~4월 머리 새싹 · 5월 꽃 화관 · 6~8월 밀짚모자 · 10월 마법사 모자 · 11월 목도리
 * 화분이: 화분 색·꽃 색은 설정, 계절은 달마다 (봄 꽃잎 · 여름 열매 · 가을 단풍 · 겨울 눈)
 * 12/12: 클라드 색과 무늬 · 입체 모습 · 화분이 나무 종류 · 화분 모양 · 유약 무늬 · 장식(자동 = 달마다)
 * 무대(KiwiStage)는 매 장면 clawdOutfitNow()/plantLookNow() 를 읽는다. 첫 장면이 깜빡이지 않게 기기에도 적어 둔다
 */
export type OutfitSetting = 'auto' | 'none' | ClawdOutfit
const KEY = 'duo-looks'

type Looks = { outfit?: ClawdOutfit; plant: PlantLook; why?: string; skin?: ClawdSkin; depth?: boolean; noTree?: boolean; plain?: boolean }
let now: Looks = read()
markMoves()

function read(): Looks {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as Looks
  } catch {
    // 처음
  }
  return { plant: {} }
}

export function seasonOf(d = new Date()): Exclude<PlantSeason, 'none'> {
  const m = d.getMonth() + 1
  return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter'
}

/** 자동 꾸미기 규칙 (설정 화면 설명과 같게) */
export function autoOutfit(o: { streak: number; goal: number; doneToday: boolean; month: number }): { outfit?: ClawdOutfit; why: string } {
  if (o.streak >= o.goal) return { outfit: 'crown', why: `연속 ${o.goal}일 달성` }
  if (o.doneToday) return { outfit: 'grad', why: '오늘 목표 채움' }
  if (o.month === 12) return { outfit: 'santa', why: '12월' }
  if (o.month <= 2) return { outfit: 'beanie', why: '겨울' }
  if (o.month <= 4) return { outfit: 'sprout', why: '봄' }
  if (o.month === 5) return { outfit: 'flowers', why: '5월' }
  if (o.month <= 8) return { outfit: 'straw', why: '여름' }
  if (o.month === 10) return { outfit: 'wizard', why: '10월' }
  if (o.month === 11) return { outfit: 'scarf', why: '늦가을' }
  return { why: '' }
}

/** 화분이 장식 자동: 12월 꼬마전구와 별과 선물 더미 · 1~2월 목도리 · 3~5월 작은 새 · 6~8월 달팽이 · 9~11월 곁 버섯 */
export function autoDeco(month: number): PlantDeco[] {
  if (month === 12) return ['lights', 'star', 'gifts']
  if (month <= 2) return ['scarf']
  if (month <= 5) return ['bird']
  if (month <= 8) return ['snail']
  return ['mushrooms']
}

/** 설정·공부 기록이 바뀌면 다시 (무대가 열릴 때·설정 저장 때) */
export async function refreshLooks(): Promise<Looks> {
  const s = await getSettings()
  const days = await getDays()
  const pick = s.clawdOutfit ?? 'auto'
  const auto = autoOutfit({ streak: streakOf(days), goal: s.streakGoal ?? 30, doneToday: !!days[dayKey()]?.done, month: new Date().getMonth() + 1 })
  const outfit = pick === 'auto' ? auto.outfit : pick === 'none' ? undefined : pick
  const decoPick = s.plantDeco ?? 'auto'
  now = {
    outfit,
    why: pick === 'auto' ? auto.why : '',
    skin: s.clawdSkin,
    depth: !!s.charDepth,
    noTree: s.yearTree === false,
    plain: s.fineMoves === false,
    plant: {
      pot: s.plantPot ?? 'terra',
      flower: s.plantFlower ?? 'pink',
      season: (s.plantSeason ?? 'auto') === 'auto' ? seasonOf() : 'none',
      kind: s.plantKind ?? 'round',
      shape: s.plantShape ?? 'classic',
      glaze: s.plantGlaze ?? 'plain',
      deco: decoPick === 'auto' ? autoDeco(new Date().getMonth() + 1) : decoPick === 'none' ? [] : [decoPick],
      depth: !!s.charDepth,
    },
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(now))
  } catch {
    // 저장 못 해도 이번엔 그대로
  }
  markMoves()
  return now
}
/** 움직임 그림을 화면 뿌리에 적는다 (12/25). 지금 이 값을 보는 CSS 는 없다: 박자만 바꾼 연출(fun.css 의 data-moves='alt')을 앱에 쓰기로 하면 이것으로 가른다 */
function markMoves() {
  if (typeof document !== 'undefined') document.documentElement.dataset.moves = now.plain ? 'plain' : 'fine'
}

export function clawdOutfitNow(): ClawdOutfit | undefined {
  return now.outfit
}
export function outfitWhy(): string {
  return now.why ?? ''
}
export function plantLookNow(): PlantLook {
  return now.plant
}
/** 12/12: 클라드 색과 무늬 · 입체 모습 */
export function clawdSkinNow(): ClawdSkin | undefined {
  return now.skin
}
export function charDepthNow(): boolean {
  return !!now.depth
}
/** 움직임 그림 (12/23): 촘촘하게 = true (기본), 단순하게 = false */
export function fineMovesNow(): boolean {
  return !now.plain
}
/** 연말 트리 (12/23): 오늘 홈 무대에 세울 트리. 날짜가 아니거나 설정에서 끄면 null */
/** 홈 무대가 한 프레임에 여러 번 묻는다 → 1분에 한 번만 계산 (12/24 QA F10: 부를 때마다 주소를 읽고 날짜를 만들었다) */
let treeCache: { at: number; v: ReturnType<typeof yearTree> } = { at: -Infinity, v: null }
export function yearTreeNow(): ReturnType<typeof yearTree> {
  if (now.noTree) return null
  const t = Date.now()
  if (t < treeCache.at || t - treeCache.at > 60_000) treeCache = { at: t, v: yearTree() }
  return treeCache.v
}
