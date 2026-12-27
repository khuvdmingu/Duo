import { Capacitor, registerPlugin } from '@capacitor/core'
import type { Character } from '@/components/clawd'
import { daysUntil } from '@/lib/utils'

/*
 * 홈 화면 위젯에 보여 줄 데이터를 안드로이드 쪽(WidgetBridgePlugin.java)으로 넘긴다.
 * 앱 홈이 열릴 때마다 부른다. 웹(PWA)에서는 아무것도 하지 않는다.
 */
export interface WidgetPayload {
  streak: number
  /** 연속에 든 마지막 날 (YYYY-MM-DD, 없으면 ''). 이날이 어제보다 앞이면 위젯은 연속을 0 으로 본다 (12/25: 앱을 안 열면 끊긴 연속이 남았다) */
  streakDay?: string
  due: number
  newLeft: number
  cheer: string
  /** 예: "실버 B2 · 상위 67%" (점검 전이면 빈 문자열) */
  rank: string
  /** 「오늘의 단어」 위젯이 돌아가며 보여 줄 단어 (배우는 중인 단어 위주, 최대 10개). 큰 위젯은 예문도 보여 준다 */
  words: { id: string; lemma: string; pos: string; ko: string; ex?: string; exKo?: string; level?: string; short?: string; alt?: string }[]
  /** 위젯 「내 등급」 (12/9): 등급 열쇠·이름·CEFR·상위 %(소수 한 자리)·다음 등급·남은 단어·등급 안 진행(0~100)·하루 변화 */
  rankKey?: string
  rankName?: string
  rankCefr?: string
  rankTop?: number | null
  rankNext?: string
  rankToNext?: number
  rankIn?: number
  rankPerDay?: number | null
  /** 이 데이터를 만든 날 (YYYY-MM-DD). 위젯이 날이 바뀐 걸 알아채서 어제 진행을 오늘로 착각하지 않게 (12/9) */
  day?: string
  /** 위젯 「시험 D-day」: 남은 날 (시험일이 지났거나 없으면 목표일), 무엇까지인지, 하루 새 단어 수 */
  dday?: number | null
  ddayLabel?: string
  dailyNew?: number
  /** 오늘 진행 0~100 (큰 위젯 막대) */
  progress?: number
  /** 오늘 목표를 채웠나 (큰 위젯 단추 글) */
  doneToday?: boolean
  /** 최고 연속 학습일 */
  best?: number
  /** 밀린 복습 (복습일이 오늘 이전인 카드) */
  overdue?: number
  /** 4x3 위젯: 다음 재미있는 지문 제목과 읽은 수 */
  readingTitle?: string
  readingSub?: string
  /** 듣기 위젯에 보여 줄 최근 배운 단어 수 (예전 판) */
  listenCount?: number
  /** 듣기 위젯 (12/7): 듣던 판의 남은 단어·분, 새 판 길이(분)·단어 수, 묶음 이름 */
  listenLeft?: number
  listenMin?: number
  listenMinutes?: number
  listenPlanned?: number
  listenSrc?: string
  /** 빠르기·배경음악과 바꾼 때 (위젯에서 바꾼 것과 맞추기: 늦은 쪽이 이김) */
  listenSpeed?: number
  listenSpeedAt?: number
  bgmOn?: boolean
  bgmAt?: number
  /** 위젯 캐릭터: 키위 그림 아니면 픽셀 친구 (새 친구들은 아직 Clawd 그림으로) */
  character?: Character
}

interface WidgetBridge {
  update(o: { json: string }): Promise<void>
  patch(o: { json: string }): Promise<void>
  controls(): Promise<WidgetControls>
  takeScreen(): Promise<{ screen: string }>
  answers(): Promise<{ json: string }>
  dropAnswers(o: { json: string }): Promise<void>
  setIcon(o: { name: string }): Promise<void>
  pinWidget(o: { name: string }): Promise<{ asked: boolean }>
  widgetCounts(): Promise<{ canPin: boolean; counts: Record<string, number> }>
}
const Bridge = registerPlugin<WidgetBridge>('WidgetBridge')

/** 앱 아이콘 바꾸기 (안드로이드만, 그림은 scripts/app-icons.py). 홈 화면에 둔 아이콘은 다시 놓아야 할 수 있다 */
export const APP_ICONS = [
  { id: 'clawd1', group: 'clawd', label: '클라드 머리띠' },
  { id: 'clawd4', group: 'clawd', label: '클라드 번쩍' },
  { id: 'clawd5', group: 'clawd', label: '발목 잡힌 클라드' },
  { id: 'clawd6', group: 'clawd', label: '뿌리치는 클라드' },
  { id: 'clawd7', group: 'clawd', label: '쇠사슬 끊은 클라드' },
  { id: 'clawd8', group: 'clawd', label: 'A를 밟은 클라드' },
  { id: 'clawd9', group: 'clawd', label: '카드에 잡힌 클라드' },
  { id: 'clawd10', group: 'clawd', label: '씩씩한 클라드' },
  { id: 'clawd11', group: 'clawd', label: '신난 클라드' },
  { id: 'clawd12', group: 'clawd', label: '풀려난 클라드' },
  { id: 'clawd13', group: 'clawd', label: 'A에 올라탄 클라드' },
  { id: 'clawd14', group: 'clawd', label: '카드를 떠난 클라드' },
  { id: 'kiwi1', group: 'kiwi', label: '키위 머리띠' },
  { id: 'kiwi4', group: 'kiwi', label: '키위 번쩍' },
  { id: 'kiwi5', group: 'kiwi', label: '발목 잡힌 키위' },
  { id: 'kiwi6', group: 'kiwi', label: '화난 키위' },
  { id: 'kiwi7', group: 'kiwi', label: '큰 발 키위' },
  { id: 'kiwi8', group: 'kiwi', label: 'a를 뽑는 키위' },
  { id: 'kiwi9', group: 'kiwi', label: '달아나는 키위' },
  { id: 'kiwi10', group: 'kiwi', label: '신난 키위' },
  { id: 'letter1', group: 'letter', label: '밧줄 a' },
  { id: 'letter2', group: 'letter', label: '운동화' },
  { id: 'letter3', group: 'letter', label: '걷는 A' },
  { id: 'letter4', group: 'letter', label: '말풍선 a' },
] as const
/** 설정에서 나눠 보여 주는 묶음 (24종이라 한 번에 다 깔면 길다) */
export const APP_ICON_GROUPS = [
  { id: 'clawd', label: '클라드' },
  { id: 'kiwi', label: '키위' },
  { id: 'letter', label: '글자' },
] as const
export type AppIcon = (typeof APP_ICONS)[number]['id']
export const appIconSupported = () => Capacitor.getPlatform() === 'android'
export async function setAppIcon(name: AppIcon): Promise<boolean> {
  if (!appIconSupported()) return false
  try {
    await Bridge.setIcon({ name })
    return true
  } catch {
    return false
  }
}

/** 폰 홈 화면에 놓인 위젯 수 (이름 → 개수). 안드로이드 앱이 아니거나 옛 버전 앱이면 null */
export async function widgetCounts(): Promise<Record<string, number> | null> {
  return (await widgetPinInfo())?.counts ?? null
}

/** 놓인 수와, 이 폰 홈 화면이 앱에서 놓기를 받아 주는지 (12/22) */
export async function widgetPinInfo(): Promise<{ canPin: boolean; counts: Record<string, number> } | null> {
  if (Capacitor.getPlatform() !== 'android') return null
  try {
    return await Bridge.widgetCounts()
  } catch {
    return null
  }
}

/** 폰에 「이 위젯을 놓을까요?」 창을 띄운다. 띄웠으면 true (정말 놓았는지는 widgetPinInfo 로 다시 본다) */
export async function pinWidget(name: string): Promise<boolean> {
  if (Capacitor.getPlatform() !== 'android') return false
  try {
    return (await Bridge.pinWidget({ name })).asked
  } catch {
    return false
  }
}

/** 위젯 단추로 앱을 열었으면 그 화면 이름(study · quick · reading · listen)을 한 번 꺼낸다 */
export async function takeWidgetScreen(): Promise<string> {
  if (!Capacitor.isNativePlatform()) return ''
  try {
    return (await Bridge.takeScreen()).screen ?? ''
  } catch {
    return ''
  }
}

/** 위젯 단어 카드에서 고른 알았어 · 몰랐어를 읽는다 (안드로이드만). DB 에 넣은 뒤 dropWidgetAnswers 로 뺀다 */
export async function readWidgetAnswers(): Promise<{ id: string; known: boolean; at: number }[]> {
  if (!Capacitor.isNativePlatform()) return []
  try {
    const r = await Bridge.answers()
    const xs = JSON.parse(r.json || '[]') as { id?: string; known?: boolean; at?: number }[]
    return xs.filter((x) => typeof x.id === 'string').map((x) => ({ id: x.id!, known: !!x.known, at: x.at ?? 0 }))
  } catch {
    return []
  }
}

/** DB 에 넣은 답을 위젯 목록에서 뺀다. 실패해도 괜찮다: 다음에 다시 읽어도 결과가 같다 (srs/widgetAnswers.ts) */
export async function dropWidgetAnswers(xs: { id: string; at: number }[]): Promise<void> {
  if (!xs.length || !Capacitor.isNativePlatform()) return
  try {
    await Bridge.dropAnswers({ json: JSON.stringify(xs.map(({ id, at }) => ({ id, at }))) })
  } catch {
    // 다음에 다시 뺀다
  }
}

export interface WidgetControls {
  speed: number
  speedAt: number
  bgmOn: boolean
  bgmAt: number
}

/** 위젯에서 바꾼 빠르기·배경음악 (안드로이드만, 아니면 null) */
export async function widgetControls(): Promise<WidgetControls | null> {
  if (!Capacitor.isNativePlatform()) return null
  try {
    return await Bridge.controls()
  } catch {
    return null
  }
}

/** 위젯 데이터 일부만 바꾸기 (듣기 진행·빠르기·배경음악) */
export async function patchWidget(p: Partial<WidgetPayload>): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  try {
    await Bridge.patch({ json: JSON.stringify(p) })
  } catch {
    // 옛 버전 앱이면 조용히 넘어간다
  }
}

/** 위젯 「시험 D-day」에 보낼 값: 남은 날(시험일이 지났거나 없으면 목표일)과 무엇까지인지. 홈과 끝 화면이 같이 쓴다 */
export function widgetDday(s: { examDate?: string; goalDate?: string }, now = new Date()): { dday: number | null; ddayLabel: string } {
  const exam = s.examDate ? daysUntil(s.examDate, now) : -1
  const dday = exam >= 0 ? exam : s.goalDate ? daysUntil(s.goalDate, now) : null
  return { dday: dday !== null && dday >= 0 ? dday : null, ddayLabel: exam >= 0 ? 'DET 시험까지' : '목표일까지' }
}

/**
 * 한 판을 끝까지 했을 때 달라진 값만: 끝 화면에서 앱을 닫아도 위젯이 바뀌게 (12/25: 홈을 다시 열어야 바뀌었다). 응원은 비워서 위젯의 기본 글로.
 * 날짜(day)를 끝낸 날로 바꾸므로 D-day 도 그날 기준으로 같이 보낸다. 위젯이 day 부터 지난 날만큼 빼서 보인다 (12/26 코덱스 검토: 자정을 넘겨 끝내면 날짜만 오늘이 되고
 * 남은 날은 어제 값이라, 홈을 다시 열 때까지 위젯의 D-day 가 하루 많았다)
 */
export function widgetRoundDone(s: { streak: number; best: number }, day: string, when?: { examDate?: string; goalDate?: string }): Promise<void> {
  return patchWidget({ streak: s.streak, streakDay: day, best: s.best, day, doneToday: true, progress: 100, cheer: '', ...(when ? widgetDday(when, new Date(`${day}T12:00:00`)) : {}) })
}

export async function updateWidget(p: WidgetPayload): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  try {
    await Bridge.update({ json: JSON.stringify(p) })
  } catch {
    // 위젯이 없는 옛 버전 앱이면 조용히 넘어간다
  }
}
