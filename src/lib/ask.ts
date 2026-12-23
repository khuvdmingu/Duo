/*
 * 확인 묻기 (12/23): window.confirm 대신 우리 창으로 묻는다. 폰에서는 안드로이드 기본 창(회색 상자, 청록 글씨)이 떴다.
 * 화면이 아닌 곳(srs/session.ts)에서도 부를 수 있게 화면과 떼어 둔다. 그리는 쪽은 components/AskHost.tsx (main.tsx 에 하나).
 *
 *   if (!(await ask({ title: '이 곡을 지울까요?', yes: '지우기', danger: true }))) return
 *
 * window.confirm 과 달리 기다리는 동안 앱이 멈추지 않는다: 부른 뒤에 상태가 바뀌었을 수 있으면 돌아와서 다시 본다.
 */
export interface Ask {
  title: string
  /** 제목 아래 설명 (문장마다 줄이 바뀐다) */
  text?: string
  /** 무엇으로 바뀌는지 보여 줄 표: [이름, 값] */
  facts?: [string, string][]
  /** 하겠다는 단추. 「확인」 말고 할 일을 적는다: 지우기, 되돌리기 */
  yes: string
  /** 그만두는 단추 (기본 「취소」) */
  no?: string
  /** 지우거나 되돌릴 수 없는 일이면 빨간 단추 */
  danger?: boolean
}
export interface AskItem extends Ask {
  id: number
  done: (ok: boolean) => void
}

let queue: AskItem[] = []
let seq = 0
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

export function ask(q: Ask): Promise<boolean> {
  return new Promise((resolve) => {
    const id = ++seq
    const done = (ok: boolean) => {
      if (!queue.some((x) => x.id === id)) return // 두 번 눌러도 한 번만
      queue = queue.filter((x) => x.id !== id)
      emit()
      resolve(ok)
    }
    queue = [...queue, { ...q, id, done }]
    emit()
  })
}

/** 지금 물을 것 (여럿이면 먼저 부른 것부터 하나씩) */
export const askNow = (): AskItem | undefined => queue[0]
export function onAsk(f: () => void): () => void {
  subs.add(f)
  return () => void subs.delete(f)
}
