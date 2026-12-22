/*
 * 오늘의 역사 (12/21): 홈 맨 위 한마디 자리에 「몇 년 전 오늘」 있었던 일을 사진과 함께 보여 준다.
 * - 갈래 둘: media = 방송과 미디어(첫 방송, 영화, 음악, 게임, 인터넷), history = 역사적 사건
 * - 자료는 달마다 한 파일 (public/today/01.json … 12.json). scripts/today-*.mjs 로 만든다
 *   바탕: 위키백과 「오늘의 역사」와 날짜 문서(CC BY-SA 4.0), 위키데이터(CC0)
 * - 사진은 앱에 넣지 않고 위키미디어 공용에서 그때그때 받는다 (자유 이용 사진만, 화면에 지은이와 이용 조건을 적음)
 */
export type TodayKind = 'media' | 'history'
/** 설정 「홈 맨 위」: quote = 응원과 명언(기본), media, history, mix = 홈에 올 때마다 번갈아 */
export type HomeTop = 'quote' | TodayKind | 'mix'

export interface TodayImage {
  /** 폭 500 사진 주소 */
  u: string
  w: number
  h: number
  /** 사진에 찍힌 것(사건 자체가 아니라 감독이나 장소일 때도 있어서 적는다) */
  cap?: string
  /** 지은이, 이용 조건, 공용 문서 */
  by: string
  lic: string
  page: string
}

export interface TodayItem {
  /** 연도 */
  y: number
  /** 한글 제목 */
  t: string
  /** 한글 이야기 두세 문장 */
  ko: string
  /** 영어 한 문장과 해석 */
  en: string
  enKo: string
  /** 영어 문장에서 익힐 단어 */
  w: { w: string; ko: string }[]
  /** 사진이 없거나 못 받을 때 틀 안에 보일 그림 */
  e: string
  img?: TodayImage
  /** 더 읽을 문서 */
  src: string
  /** 영상 찾기 검색어 */
  yt: string
}

export type TodayDay = Partial<Record<TodayKind, TodayItem>>
type MonthFile = Record<string, TodayDay>

export const KIND_LABEL: Record<TodayKind, string> = { media: '방송과 미디어', history: '역사적 사건' }

const p2 = (n: number) => String(n).padStart(2, '0')

/** 오늘 날짜 열쇠 「12-21」. 개발 서버에선 주소에 ?today=02-29 를 붙여 다른 날을 볼 수 있다 */
export function todayKey(now = new Date()): string {
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search).get('today')
    if (q && /^\d\d-\d\d$/.test(q)) return q
  }
  return `${p2(now.getMonth() + 1)}-${p2(now.getDate())}`
}

const months = new Map<string, Promise<MonthFile>>()

export async function loadToday(key: string): Promise<TodayDay | null> {
  const m = key.slice(0, 2)
  let p = months.get(m)
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}today/${m}.json`).then((r) => {
      if (!r.ok) throw new Error(String(r.status))
      return r.json() as Promise<MonthFile>
    })
    months.set(m, p)
  }
  try {
    return (await p)[key] ?? null
  } catch {
    months.delete(m)
    return null
  }
}

/** 이번에 보여 줄 갈래. 고른 갈래가 그날 비어 있으면 다른 갈래로 */
export function kindFor(top: HomeTop, day: TodayDay | null, seed: number): TodayKind | null {
  if (!day || top === 'quote') return null
  const want: TodayKind = top === 'mix' ? (seed % 2 ? 'history' : 'media') : top
  const other: TodayKind = want === 'media' ? 'history' : 'media'
  return day[want] ? want : day[other] ? other : null
}

/** 「88년 전 오늘」 */
export function agoText(y: number, now = new Date()): string {
  const n = now.getFullYear() - y
  return n > 0 ? `${n.toLocaleString('ko-KR')}년 전 오늘` : '오늘'
}

/** 「1937년 12월 21일 화요일」 (요일은 어디서나 같은 달력을 쓴 1950년 뒤만) */
export function fullDate(y: number, key: string): string {
  const [m, d] = key.split('-').map(Number)
  const day = y >= 1950 ? ` ${'일월화수목금토'[new Date(y, m - 1, d).getDay()]}요일` : ''
  return `${y}년 ${m}월 ${d}일${day}`
}

/** 창에서 크게 볼 사진 (원본이 충분히 클 때만) */
export const bigImage = (i: TodayImage): string => (i.w > 960 ? i.u.replace(/\/500px-/, '/960px-') : i.u)

export const youtubeUrl = (q: string): string => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`
