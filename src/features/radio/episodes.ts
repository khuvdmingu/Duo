/*
 * 라디오 (12/13): Gemini Notebook(NotebookLM) 오디오 오버뷰로 만든 팟캐스트 회차를 듣는다.
 * - 회차 정보·썸네일·스크립트는 앱에 넣는다 (public/radio/ — episodes.json · thumbs/ · scripts/)
 * - 음성(한 편 약 9MB, opus 48kbps)은 앱에 넣지 않고 회차마다 받아 기기에 둔다 (radioFiles.ts).
 *   받기 전에는 인터넷으로 그때그때 튼다.
 * - 회차 목록은 PC 에서 scripts/radio-import.mjs 로 work/duo-assets/podcast-test/app-data 에서 가져온다.
 */
export type RadioLang = 'ko' | 'en'

export interface Episode {
  id: string
  /** words · affix · pron (나중에 늘어남 — episodes.json 의 categories 로 이름·아이콘을 더할 수 있다) */
  category: string
  /** 진행 언어: ko = 한국어 진행(기본), en = 영어 진행(어려움) */
  lang: RadioLang
  title: string
  /** 한 줄 요약 */
  summary: string
  durationSec: number
  /** 음성 파일 이름(음성 주소 뒤에 붙음) 또는 https 주소 */
  audio: string
  /** 음성 파일 크기 (받기 전에 보여 줌) */
  bytes?: number
  thumb?: string
  script?: string
  /** 스크립트에 실제 나온 목표 단어 (스크립트에서 강조) */
  words: string[]
  /** 소스에 넣은 단어 — 발음 회차는 짝 단어 일부가 스크립트에 한글 표기로만 남아서, 화면의 「이 회차 단어」는 이걸로 */
  plannedWords?: string[]
  /** 작을수록 먼저 (중요한 것부터) */
  priority: number
  createdAt: string
}

export interface Category {
  key: string
  label: string
  icon: string
}

export interface Segment {
  start: number
  end: number
  text: string
  /** 한국어 진행 회차에서 영어로 다시 받아쓴 줄 */
  lang?: 'en'
}

interface EpisodeFile {
  version: number
  /** 음성을 받을 곳 (없으면 DEFAULT_AUDIO_BASE) */
  audioBase?: string
  categories?: Category[]
  episodes: Episode[]
}

export interface RadioCatalog {
  episodes: Episode[]
  categories: Category[]
  audioBase: string
}

export const BASE_CATEGORIES: Category[] = [
  { key: 'words', label: '단어와 어원', icon: '📖' },
  { key: 'affix', label: '접두사와 접미사', icon: '🧩' },
  { key: 'pron', label: '발음', icon: '🗣️' },
  // 12/13 밤: DET 문제 유형별 요령 (빈칸 완성 · 읽고 고르기 …)
  { key: 'test', label: '문제 유형', icon: '🎯' },
]

/** 음성은 GitHub Releases 의 radio 태그에 올린다 (저장소·APK 를 무겁게 하지 않게). 미리보기 빌드는 VITE_RADIO_AUDIO_BASE 로 바꾼다 */
export const DEFAULT_AUDIO_BASE: string = (import.meta.env.VITE_RADIO_AUDIO_BASE as string | undefined) || 'https://github.com/khuvdmingu/Duo/releases/download/radio/'

const LOCAL = `${import.meta.env.BASE_URL}radio/`

let catalogP: Promise<RadioCatalog> | null = null

export function loadCatalog(): Promise<RadioCatalog> {
  catalogP ??= (async () => {
    try {
      const r = await fetch(`${LOCAL}episodes.json`, { cache: 'no-cache' })
      if (!r.ok) throw new Error(String(r.status))
      const f = (await r.json()) as EpisodeFile
      const cats = [...BASE_CATEGORIES]
      // 부모 세션 초안 형식({ id, emoji })도 받는다
      for (const raw of (f.categories ?? []) as (Partial<Category> & { id?: string; emoji?: string })[]) {
        const c = { key: raw.key ?? raw.id ?? '', label: raw.label ?? '', icon: raw.icon ?? raw.emoji ?? '📻' }
        if (!c.key) continue
        const at = cats.findIndex((x) => x.key === c.key)
        if (at < 0) cats.push(c)
        else cats[at] = { ...cats[at], label: c.label || cats[at].label, icon: c.icon || cats[at].icon }
      }
      const base = (p?: string) => (p ? p.split('/').pop() : undefined)
      const episodes = (f.episodes ?? [])
        .filter((e) => e && e.id && e.audio)
        .map((e) => ({ ...e, thumb: base(e.thumb), script: base(e.script), words: e.words ?? [], priority: e.priority ?? 99, lang: e.lang === 'en' ? 'en' : 'ko' }) as Episode)
      return { episodes, categories: cats, audioBase: f.audioBase || DEFAULT_AUDIO_BASE }
    } catch {
      catalogP = null
      return { episodes: [], categories: [...BASE_CATEGORIES], audioBase: DEFAULT_AUDIO_BASE }
    }
  })()
  return catalogP
}

export function categoryOf(c: RadioCatalog, key: string): Category {
  return c.categories.find((x) => x.key === key) ?? { key, label: key, icon: '📻' }
}

/**
 * 목록용 짧은 제목 (12/22). 회차 제목은 「접두사 re- - 다시, 뒤로」처럼 앞뒤로 나뉘어 있어서, 뒤를 아랫줄로 내리고 긴 요약은 뺀다
 * (요약은 회차를 열면 보인다). 「B2 단어 10개 - a, b, c」는 단어를 앞세운다. 나뉘지 않는 제목은 요약을 그대로 쓴다
 */
export function listTitle(e: Pick<Episode, 'title' | 'summary'>): { head: string; sub: string } {
  const m = /^(.+?) [-–—] (.+)$/.exec(e.title)
  if (!m) return { head: e.title, sub: e.summary }
  return /단어 \d+개$/.test(m[1]) ? { head: m[2], sub: m[1] } : { head: m[1], sub: m[2] }
}

/** 중요한 것부터, 같으면 새것부터 */
export function sortEpisodes(xs: Episode[]): Episode[] {
  return [...xs].sort((a, b) => a.priority - b.priority || b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
}

export const thumbUrl = (e: Episode): string | null => (e.thumb ? `${LOCAL}thumbs/${e.thumb}` : null)
/** 안드로이드 위젯이 APK 안에서 썸네일을 바로 읽을 경로 */
export const thumbAsset = (e: Episode): string => (e.thumb ? `public/radio/thumbs/${e.thumb}` : '')

/** 파일 이름 (받아 둘 때 이 이름으로) */
export const audioName = (e: Episode): string => e.audio.split('/').pop()!.split('?')[0]

export const audioRemote = (e: Episode, base: string): string => (/^https?:\/\//.test(e.audio) ? e.audio : base + e.audio)

/** 장 (목차): 줄 시작 시각에 맞춘 시작(초)과 제목 */
export interface Chapter {
  start: number
  title: string
}

/** 인덱스: 목표 단어(연음 회차는 pick it up 같은 예시 구절)가 나오는 시각, 첫 등장 순 */
export interface IndexEntry {
  term: string
  ko?: string
  times: number[]
}

/** 회차 노트 (scripts/<id>.json): 받아쓰기 줄 + 목차 + 핵심 요약 + 인덱스 */
export interface ScriptDoc {
  segments: Segment[]
  chapters: Chapter[]
  keyPoints: string[]
  index: IndexEntry[]
}

const scripts = new Map<string, Promise<ScriptDoc | null>>()

export function loadScript(e: Episode): Promise<ScriptDoc | null> {
  if (!e.script) return Promise.resolve(null)
  let p = scripts.get(e.id)
  if (!p) {
    p = fetch(`${LOCAL}scripts/${e.script}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: Partial<ScriptDoc> | null): ScriptDoc | null => {
        if (!j) return null
        const segments = (j.segments ?? [])
          .filter((s) => typeof s.start === 'number' && s.text?.trim())
          .map((s) => ({ start: s.start, end: s.end ?? s.start, text: s.text.trim(), ...(s.lang === 'en' ? { lang: 'en' as const } : {}) }))
        const chapters = (j.chapters ?? []).filter((c) => typeof c.start === 'number' && c.title?.trim()).sort((a, b) => a.start - b.start)
        const keyPoints = (j.keyPoints ?? []).filter((k) => typeof k === 'string' && k.trim())
        const index = (j.index ?? []).filter((x) => x.term && x.times?.length).map((x) => ({ ...x, times: [...x.times].sort((a, b) => a - b) }))
        if (!segments.length && !chapters.length && !keyPoints.length && !index.length) return null
        return { segments, chapters, keyPoints, index }
      })
      .catch(() => {
        scripts.delete(e.id)
        return null
      })
    scripts.set(e.id, p)
  }
  return p
}

/** 지금 장 (start 가 t 이하인 마지막 장) */
export function chapterAt(chs: Chapter[], t: number): number {
  let ans = -1
  for (let i = 0; i < chs.length; i++) if (chs[i].start <= t + 0.5) ans = i
  return ans
}

/** 지금 읽는 줄 (start 가 t 이하인 마지막 줄) */
export function segmentAt(segs: Segment[], t: number): number {
  let lo = 0
  let hi = segs.length - 1
  let ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (segs[mid].start <= t + 0.05) {
      ans = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return ans
}

/** 목표 단어 강조용: 단어 + 짧은 꼬리(-s · -ed · -ing · -ion …) */
export function wordPattern(words: string[]): RegExp | null {
  const ws = words.map((w) => w.trim()).filter((w) => w.length >= 2)
  if (!ws.length) return null
  const esc = ws.sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return new RegExp(`\\b((?:${esc.join('|')})[a-z]{0,4})\\b`, 'gi')
}

export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}

export const fmtMin = (sec: number): string => `${Math.max(1, Math.round(sec / 60))}분`

export const fmtMB = (bytes: number): string => `${(bytes / 1024 / 1024).toFixed(bytes > 100 * 1024 * 1024 ? 0 : 1)}MB`

/** 화면에 보여 줄 「이 회차 단어」 (소스 단어 → 없으면 스크립트 단어) */
export const shownWords = (e: Episode): string[] => (e.plannedWords?.length ? e.plannedWords : e.words)

export const LANG_LABEL: Record<RadioLang, string> = { ko: '한국어 진행', en: '영어 진행' }
