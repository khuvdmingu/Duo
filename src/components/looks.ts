import type { ClawdOutfit } from './clawd'
import type { PlantLook, PlantSeason } from './plant'
import { getSettings } from '@/srs/session'
import { dayKey, getDays, streakOf } from '@/srs/streak'

/*
 * 꾸미기 (12/8): 클라드가 쓰는 것과 화분이 모습.
 * 클라드 「자동」 = 공부한 만큼 보상 + 계절
 *   연속 학습 목표(기본 30일) 달성 → 왕관 · 오늘 목표를 채움 → 학사모
 *   그 밖엔 계절: 12월 산타 모자 · 1~2월 방울 비니 · 3~4월 머리 새싹 · 11월 목도리
 * 화분이: 화분 색·꽃 색은 설정, 계절은 달마다 (봄 꽃잎 · 여름 열매 · 가을 단풍 · 겨울 눈)
 * 무대(KiwiStage)는 매 장면 clawdOutfitNow()/plantLookNow() 를 읽는다. 첫 장면이 깜빡이지 않게 기기에도 적어 둔다
 */
export type OutfitSetting = 'auto' | 'none' | ClawdOutfit
const KEY = 'duo-looks'

type Looks = { outfit?: ClawdOutfit; plant: PlantLook; why?: string }
let now: Looks = read()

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
  if (o.month === 11) return { outfit: 'scarf', why: '늦가을' }
  return { why: '' }
}

/** 설정·공부 기록이 바뀌면 다시 (무대가 열릴 때·설정 저장 때) */
export async function refreshLooks(): Promise<Looks> {
  const s = await getSettings()
  const days = await getDays()
  const pick = s.clawdOutfit ?? 'auto'
  const auto = autoOutfit({ streak: streakOf(days), goal: s.streakGoal ?? 30, doneToday: !!days[dayKey()]?.done, month: new Date().getMonth() + 1 })
  const outfit = pick === 'auto' ? auto.outfit : pick === 'none' ? undefined : pick
  now = {
    outfit,
    why: pick === 'auto' ? auto.why : '',
    plant: { pot: s.plantPot ?? 'terra', flower: s.plantFlower ?? 'pink', season: (s.plantSeason ?? 'auto') === 'auto' ? seasonOf() : 'none' },
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(now))
  } catch {
    // 저장 못 해도 이번엔 그대로
  }
  return now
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
