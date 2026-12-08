import { todayWeather, type KiwiWeather } from '@/components/KiwiStage'
import type { Settings } from '@/data/types'

/*
 * 홈 무대 날씨.
 * - live: 고른 도시의 지금 날씨 (Open-Meteo, 키 없는 무료 API). 기기 위치는 보내지 않고 도시 좌표만 쓴다.
 * - random(「계절에 맞게」): 늘 계절 날씨 (겨울 눈, 여름 비, 봄·가을 바람. 2시간마다 둘 중 하나, 인터넷 없이)
 * - pick(「직접 고르기」, 12/9): 고른 날씨(눈 · 비 · 바람) 그대로
 * - off: 날씨 효과 없음
 * 30분 동안은 받아 둔 값을 쓰고, 못 받으면 random 으로.
 */

export const CITIES: Record<string, [number, number]> = {
  서울: [37.57, 126.98],
  수원: [37.26, 127.03],
  성남: [37.42, 127.13],
  용인: [37.24, 127.18],
  화성: [37.2, 126.83],
  인천: [37.46, 126.71],
  대전: [36.35, 127.38],
  대구: [35.87, 128.6],
  광주: [35.16, 126.85],
  부산: [35.18, 129.08],
  제주: [33.5, 126.53],
}

export interface StageWeather {
  weather: KiwiWeather
  /** 무대 위 작은 글: 「서울 지금 비」·「눈」 */
  label: string
}

const KO: Record<KiwiWeather, string> = { clear: '맑음', rain: '비', snow: '눈', wind: '바람' }

/** WMO 날씨 코드 → 무대 날씨. 비(이슬비·소나기·뇌우)·눈, 아니면 바람이 세면(25km/h 넘게) 바람 */
function fromCode(code: number, wind: number): KiwiWeather {
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) return 'rain'
  if (wind >= 25) return 'wind'
  return 'clear'
}

async function fetchLive(city: string): Promise<KiwiWeather | null> {
  const key = 'duo-weather'
  try {
    const c = JSON.parse(localStorage.getItem(key) ?? 'null') as { city: string; at: number; w: KiwiWeather } | null
    if (c && c.city === city && Date.now() - c.at < 30 * 60_000) return c.w
  } catch {
    /* 저장된 값이 없거나 읽을 수 없으면 새로 받는다 */
  }
  const [lat, lon] = CITIES[city] ?? CITIES['서울']
  try {
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), 6000)
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code,wind_speed_10m`, { signal: ctl.signal })
    clearTimeout(t)
    if (!r.ok) return null
    const j = (await r.json()) as { current?: { weather_code?: number; wind_speed_10m?: number } }
    if (j.current?.weather_code === undefined) return null
    const w = fromCode(j.current.weather_code, j.current.wind_speed_10m ?? 0)
    try {
      localStorage.setItem(key, JSON.stringify({ city, at: Date.now(), w }))
    } catch {
      /* 못 적어도 이번엔 쓴다 */
    }
    return w
  } catch {
    return null
  }
}

/** 지금 무대에 쓸 날씨 */
export async function stageWeather(s: Pick<Settings, 'weatherMode' | 'weatherCity' | 'weatherPick'>): Promise<StageWeather> {
  const mode = s.weatherMode ?? 'live'
  // 시험용: 주소 뒤 ?weather=rain|snow|wind|clear
  const forced = new URLSearchParams(location.search).get('weather')
  if (forced === 'rain' || forced === 'snow' || forced === 'wind' || forced === 'clear') return { weather: forced, label: `시험 날씨 · ${KO[forced]}` }
  if (mode === 'off') return { weather: 'clear', label: '' }
  if (mode === 'pick') return { weather: s.weatherPick ?? 'snow', label: '' }
  if (mode === 'live') {
    const city = s.weatherCity ?? '서울'
    const w = await fetchLive(city)
    if (w) return { weather: w, label: w === 'clear' ? '' : `${city} 지금 ${KO[w]}` }
  }
  const w = todayWeather()
  // 12/7: 「오늘의 날씨 놀이」 글자는 빼고 날씨만
  return { weather: w, label: w === 'clear' ? '' : KO[w] }
}
