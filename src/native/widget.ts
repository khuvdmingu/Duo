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
}

interface WidgetBridge {
  update(o: { json: string }): Promise<void>
}
const Bridge = registerPlugin<WidgetBridge>('WidgetBridge')

export async function updateWidget(p: WidgetPayload): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  try {
    await Bridge.update({ json: JSON.stringify(p) })
  } catch {
    // 위젯이 없는 옛 버전 앱이면 조용히 넘어간다
  }
}
