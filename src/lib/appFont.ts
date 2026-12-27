import Dexie, { type Table } from 'dexie'
import type { FontArea, Settings } from '@/data/types'
import type { Screen } from '@/features/home/Home'
import { isZip, listZip } from '@/lib/unzip'

/*
 * 앱 글꼴 (12/22 사용자: 게임 느낌 글꼴 + 어디에 쓸지 고르기).
 * - 고른 글꼴은 html 의 --font-sans(글), --font-word(영어 단어) 두 변수만 바꿔 앱 전체에 적용한다 (글꼴 파일은 src/fonts/fonts.css)
 * - 쓸 곳(FontArea)은 아래 메뉴 네 탭 + 학습 + 설정. 화면이 바뀔 때마다 그 화면이 속한 곳을 보고 켜고 끈다
 * - 글꼴에 없는 글자(발음 기호, 이모지 등)는 원래 글꼴로 나온다
 * - 라이선스: public/licenses/fonts.txt. 재배포를 막는 글꼴(예: 토스 머니그라피)은 저장소와 APK 에 넣지 않는다.
 *   대신 「내 글꼴 파일」로 이 폰에만 넣어 쓴다 (따로 둔 IndexedDB 'duo-font', 백업 파일에는 안 들어감)
 */
export interface AppFont {
  key: string
  /** 글꼴 이름 그대로 (설정에 보이는 제목) */
  name: string
  family: string
  /** 영어 글자가 있는가: 없으면 영어 단어에는 쓰지 않는다 */
  latin: boolean
}

export const DEFAULT_FONT: AppFont = { key: 'pretendard', name: 'Pretendard', family: 'Pretendard Variable', latin: false }
export const FONTS: AppFont[] = [
  DEFAULT_FONT,
  { key: 'nemo', name: '네모반듯체', family: 'NemoBandeut App', latin: false },
  { key: 'dunggeunmo', name: '둥근모꼴+ Fixedsys', family: 'DungGeunMo App', latin: true },
  { key: 'pixel13', name: '픽셀꽉찬체13', family: 'PixelKkwakchan13 App', latin: true },
  { key: 'denkichip', name: '전기칩 한글', family: 'DenkiChipHangul App', latin: true },
]

export const FONT_AREAS: { key: FontArea; name: string }[] = [
  { key: 'home', name: '오늘' },
  { key: 'study', name: '학습' },
  { key: 'practice', name: '연습' },
  { key: 'hear', name: '듣기' },
  { key: 'records', name: '기록' },
  { key: 'settings', name: '설정' },
]

/** 화면마다 속한 곳. 새 화면을 만들면 여기에 안 적었을 때 타입 오류가 난다 */
const AREA_OF: Record<Screen, FontArea> = {
  home: 'home',
  study: 'study',
  practice: 'practice', mistakes: 'practice', 'mistakes-today': 'practice', confuse: 'practice', 'confuse-meaning': 'practice', riddle: 'practice',
  compose: 'practice', translate: 'practice', speak: 'practice', reading: 'practice', screening: 'practice', placement: 'practice', add: 'practice',
  hear: 'hear', listen: 'hear', radio: 'hear', sound: 'hear',
  records: 'records', stats: 'records', rank: 'records', words: 'records', decisions: 'records', dex: 'records',
  settings: 'settings', lab: 'settings', guide: 'settings', tour: 'settings', widgets: 'settings',
}
export const areaOf = (s: Screen): FontArea => AREA_OF[s]

const SANS = "'Pretendard Variable', Pretendard, system-ui, sans-serif"
const WORD = "'Atkinson Hyperlegible', 'Pretendard Variable', sans-serif"

type Pref = Pick<Settings, 'font' | 'fontAreas' | 'fontWord'>
let pref: Pref = {}
let area: FontArea = 'home'
let mine: AppFont[] = []

export const fontOf = (key?: string): AppFont => [...FONTS, ...mine].find((f) => f.key === key) ?? DEFAULT_FONT

/** 지금 화면에서 두 변수에 넣을 값. null 이면 원래 글꼴 */
export function fontVars(p: Pref, at: FontArea, font = fontOf(p.font)): { sans: string | null; word: string | null } {
  const on = font.key !== DEFAULT_FONT.key && (!p.fontAreas || p.fontAreas.includes(at))
  return { sans: on ? `'${font.family}', ${SANS}` : null, word: on && font.latin && p.fontWord !== false ? `'${font.family}', ${WORD}` : null }
}

function paint() {
  if (typeof document === 'undefined') return
  const v = fontVars(pref, area)
  const st = document.documentElement.style
  for (const [k, x] of [['--font-sans', v.sans], ['--font-word', v.word]] as const) x ? st.setProperty(k, x) : st.removeProperty(k)
  if (v.sans) document.documentElement.dataset.font = pref.font
  else delete document.documentElement.dataset.font
}

export function applyFont(s: Pref) {
  pref = { font: s.font, fontAreas: s.fontAreas, fontWord: s.fontWord }
  paint()
  // 내 글꼴 파일은 고른 사람만 읽는다
  if (s.font?.startsWith('my:') && !mine.length) void loadMyFonts().then(paint)
}

export function setFontScreen(s: Screen) {
  area = areaOf(s)
  paint()
}

/** 쓸 곳 하나를 켜고 끈다. 다 켜면 undefined(앱 전체), 마지막 하나는 끄지 않는다 */
export function toggleArea(now: FontArea[] | undefined, a: FontArea): FontArea[] | undefined {
  const cur = now ?? FONT_AREAS.map((x) => x.key)
  const next = cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a]
  if (!next.length) return cur
  return next.length === FONT_AREAS.length ? undefined : FONT_AREAS.map((x) => x.key).filter((x) => next.includes(x))
}

/* ---------------- 내 글꼴 파일 ---------------- */

interface FontRow {
  id: string
  name: string
  blob: Blob
  /** 한글 폭을 기본 글꼴과 맞추는 크기(%): 넓은 글꼴이면 줄이 더 갈리니까 */
  adjust: number
  latin: boolean
}
class FontDB extends Dexie {
  files!: Table<FontRow, string>
  constructor() {
    super('duo-font')
    this.version(1).stores({ files: 'id' })
  }
}
let fdb: FontDB | null = null
const files = () => (fdb ??= new FontDB()).files
const urls = new Map<string, string>()

function publish(rows: FontRow[]) {
  let el = document.getElementById('my-fonts')
  if (!el) {
    el = document.createElement('style')
    el.id = 'my-fonts'
    document.head.appendChild(el)
  }
  mine = rows.map((r) => ({ key: `my:${r.id}`, name: r.name, family: `my-${r.id}`, latin: r.latin }))
  el.textContent = rows
    .map((r) => {
      if (!urls.has(r.id)) urls.set(r.id, URL.createObjectURL(r.blob))
      return `@font-face{font-family:'my-${r.id}';src:url('${urls.get(r.id)}');size-adjust:${r.adjust}%;font-display:swap}`
    })
    .join('\n')
}

export async function loadMyFonts(): Promise<AppFont[]> {
  try {
    publish(await files().toArray())
  } catch {
    // 저장소를 못 열면 내 글꼴 없이
  }
  return mine
}

const FONT_FILE = /\.(ttf|otf|woff2?)$/i

/** 글꼴을 읽어 한글 폭과 영어가 있는지 잰다. 글꼴이 아니면 던진다 */
async function probe(buf: ArrayBuffer): Promise<{ adjust: number; latin: boolean }> {
  const face = new FontFace('duo-probe', buf)
  await face.load()
  document.fonts.add(face)
  try {
    const c = document.createElement('canvas').getContext('2d')!
    const w = (font: string, t: string) => ((c.font = `100px ${font}`), c.measureText(t).width)
    const ko = '가나다라마바사'
    await document.fonts.load("100px 'Pretendard Variable'", ko)
    const adjust = Math.round((w("'Pretendard Variable'", ko) / w("'duo-probe'", ko)) * 100)
    // 영어가 없으면 뒤에 적은 글꼴로 나오므로, 뒤 글꼴을 바꿨을 때 폭이 달라진다
    const latin = w("'duo-probe', monospace", 'abcimw') === w("'duo-probe', serif", 'abcimw')
    return { adjust: Math.min(115, Math.max(80, adjust || 100)), latin }
  } finally {
    document.fonts.delete(face)
  }
}

/** 고른 파일(zip 이면 안의 글꼴)을 넣는다. 넣은 글꼴의 key 들과 못 넣은 파일을 돌려준다 */
export async function addMyFonts(picked: File[]): Promise<{ added: string[]; failed: string[] }> {
  const failed: string[] = []
  const found = new Map<string, Blob>()
  const put = (path: string, b: Blob) => {
    const file = path.split(/[\\/]/).pop() ?? path
    const name = file.replace(FONT_FILE, '')
    // 같은 글꼴이 여러 형식으로 들어 있으면 하나만. 맥 압축 찌꺼기(._이름)는 뺀다
    if (FONT_FILE.test(file) && !file.startsWith('.') && !found.has(name)) found.set(name, b)
  }
  for (const f of picked) {
    if (!isZip(f)) {
      if (FONT_FILE.test(f.name)) put(f.name, f)
      else failed.push(`${f.name}(글꼴 파일이 아님)`)
    } else if (f.size >= 60 * 1024 * 1024) failed.push(`${f.name}(60MB 넘음)`)
    else
      try {
        // 하나가 깨져도 나머지는 넣는다 (12/28)
        const fonts = (await listZip(f)).filter((e) => FONT_FILE.test(e.name) && !e.name.startsWith('.'))
        if (!fonts.length) failed.push(`${f.name}(글꼴 없음)`)
        for (const e of fonts) put(e.name, new Blob([(await e.read()) as BlobPart]))
      } catch {
        failed.push(`${f.name}(못 푼 압축 파일)`)
      }
  }
  const added: string[] = []
  /** 갈아 끼운 글꼴의 옛 주소: 새 글꼴을 건 뒤에 놓아준다 (12/24 QA M8: 놓지 않아 글꼴 파일이 통째로 메모리에 남았다) */
  const old: string[] = []
  const have = await files().toArray()
  for (const [name, blob] of found) {
    try {
      const p = await probe(await blob.arrayBuffer())
      const id = have.find((r) => r.name === name)?.id ?? Math.random().toString(36).slice(2, 10)
      const u = urls.get(id)
      if (u) old.push(u)
      urls.delete(id)
      await files().put({ id, name, blob, ...p })
      added.push(`my:${id}`)
    } catch (e) {
      console.warn('글꼴을 못 읽음', name, e)
      failed.push(name)
    }
  }
  await loadMyFonts()
  paint()
  for (const u of old) URL.revokeObjectURL(u)
  return { added, failed }
}

export async function removeMyFont(key: string) {
  const id = key.slice(3)
  await files().delete(id)
  const u = urls.get(id)
  urls.delete(id)
  await loadMyFonts()
  paint()
  if (u) URL.revokeObjectURL(u)
}
