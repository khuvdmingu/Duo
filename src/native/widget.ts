import { Capacitor, registerPlugin } from '@capacitor/core'

/*
 * 홈 화면 위젯에 보여 줄 데이터를 안드로이드 쪽(WidgetBridgePlugin.java)으로 넘긴다.
 * 앱 홈이 열릴 때마다 부른다. 웹(PWA)에서는 아무것도 하지 않는다.
 */
export interface WidgetPayload {
  streak: number
  due: number
  newLeft: number
  cheer: string
  /** 예: "실버 B2 · 상위 67%" (점검 전이면 빈 문자열) */
  rank: string
  /** 「오늘의 단어」 위젯이 돌아가며 보여 줄 단어 (배우는 중인 단어 위주, 최대 10개). 큰 위젯은 예문도 보여 준다 */
  words: { lemma: string; pos: string; ko: string; ex?: string; exKo?: string }[]
  /** 오늘 진행 0~100 (큰 위젯 막대) */
  progress?: number
  /** 오늘 목표를 채웠나 (큰 위젯 단추 글) */
  doneToday?: boolean
  /** 최고 연속 학습일 */
  best?: number
  /** 밀린 복습 (복습일이 오늘 이전인 카드) */
  overdue?: number
  /** 위젯 캐릭터: kiwi · clawd */
  character?: 'kiwi' | 'clawd'
}

interface WidgetBridge {
  update(o: { json: string }): Promise<void>
  takeScreen(): Promise<{ screen: string }>
}
const Bridge = registerPlugin<WidgetBridge>('WidgetBridge')

/** 위젯 단추로 앱을 열었으면 그 화면 이름(study · quick · reading · listen)을 한 번 꺼낸다 */
export async function takeWidgetScreen(): Promise<string> {
  if (!Capacitor.isNativePlatform()) return ''
  try {
    return (await Bridge.takeScreen()).screen ?? ''
  } catch {
    return ''
  }
}

export async function updateWidget(p: WidgetPayload): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  try {
    await Bridge.update({ json: JSON.stringify(p) })
  } catch {
    // 위젯이 없는 옛 버전 앱이면 조용히 넘어간다
  }
}
