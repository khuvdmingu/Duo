import { useMemo, useSyncExternalStore } from 'react'
import type { Settings } from '@/data/types'
import { getSettings } from '@/srs/session'

/**
 * 그림 스타일 (12/13): 기본(클로드·화분이와 밤 팔레트 그림) · 밈(새 밈 캐릭터의 반응 얼굴 그림) · 둘 다 랜덤.
 * 설정은 비동기로 읽혀서, 여러 화면이 같이 보는 작은 저장소에 담아 둔다. 설정 화면에서 바꾸면 setImageStyle 로 바로 알린다.
 * 밈 그림이 없는 단어·화면은 늘 기본 그림을 쓴다 (밈 그림은 감정 형용사와 앱 반응 얼굴만 있음).
 */
export type ImageStyle = NonNullable<Settings['imageStyle']>

/**
 * 밈 그림이 앱에 들어왔나. 12/13 통합 때는 한 장도 없어서(캐릭터 시안 고르기 대기) 설정의 「그림 스타일」 칸을 가려 둔다.
 * 밈 그림(public/img/meme · public/img/ui-meme)이 들어오면 true 로 바꾼다.
 */
export const MEME_READY = false

let cur: ImageStyle = 'base'
let loaded = false
const subs = new Set<() => void>()

function load() {
  if (loaded) return
  loaded = true
  getSettings()
    .then((s) => setImageStyle(s.imageStyle ?? 'base'))
    .catch(() => {})
}

export function setImageStyle(v: ImageStyle) {
  if (v === cur) return
  cur = v
  subs.forEach((f) => f())
}

export function useImageStyle(): ImageStyle {
  load()
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => cur,
  )
}

/** 이 자리에 밈 그림을 쓸까: 밈이면 늘, 둘 다 랜덤이면 반반. key 가 같은 동안은 같은 쪽 (다시 그릴 때 깜빡이지 않게) */
export function useMeme(key: string, has: boolean): boolean {
  const style = useImageStyle()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const coin = useMemo(() => Math.random() < 0.5, [key])
  return has && (style === 'meme' || (style === 'mix' && coin))
}
