import type { Settings } from '@/data/types'

/*
 * 실험실 (12/8, feat/fun-ux): 재미 UX 실험 기능을 하나씩 켜고 끈다. 처음엔 모두 꺼 둔다.
 * 근거·설계는 work/리서치/Duo-재미UX/리서치-2026-12-08.md 「다시 짠 제안」.
 * 화면이 아닌 곳(연속 학습 계산 등)에서도 읽게 지금 값을 여기 담아 둔다 (getSettings 가 채움).
 */
export type LabKey = 'streak' | 'progress' | 'pack' | 'bet' | 'dex'

export const LAB_ITEMS: { key: LabKey; title: string; hint: string }[] = [
  {
    key: 'streak',
    title: '연속 기록 다시 짜기',
    hint: '카드 10장만 풀어도 연속 학습이 이어져요. 하루 빠지면 다음 날 30장으로 되살리고, 「이번 주 7일 지키기」를 걸어 지키면 쉬는 날 카드를 받아요.',
  },
  {
    key: 'progress',
    title: '진행 막대 미리 칠하기',
    hint: '한 판 진행 막대가 몸풀기 두 칸을 칠한 채 시작하고, 5장마다 마디에서 소리가 나요.',
  },
  {
    key: 'pack',
    title: '하루 팩 열기',
    hint: '새 단어 한 바퀴를 카드 팩처럼 찢어서 열고, 뒷면의 수준·주제를 보고 짐작한 다음 한 장씩 뒤집어요. 가끔 반짝이 카드가 나와요.',
  },
  {
    key: 'bet',
    title: '확신 걸기',
    hint: '복습 카드를 건드리기 전에 「확신」을 걸 수 있어요. 맞히면 두 배로 쳐서 끝 화면에 보너스, 틀리면 정답을 크게 다시 보여 주고 그 단어를 도감에 표시해요. 확신하고 틀린 답이 오히려 더 잘 고쳐져요.',
  },
  {
    key: 'dex',
    title: '단어 카드 도감',
    hint: '배운 단어가 주제별 카드로 쌓여요. 오래 안 본 카드는 빛이 바래니, 바랜 카드를 닦으면(복습하면) 다시 반짝여요.',
  },
]

let current: Partial<Record<LabKey, boolean>> = {}

/** 설정을 읽을 때마다 부른다 */
export function setLab(s: Pick<Settings, 'lab'>) {
  current = { ...(s.lab ?? {}) }
}

export function labOn(key: LabKey, s?: Pick<Settings, 'lab'>): boolean {
  return !!(s ? s.lab?.[key] : current[key])
}
