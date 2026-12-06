/*
 * 어휘 등급 10단계: 추정 어휘량(5,000 기준)을 CEFR 보다 잘게 나눠, 그 등급에서 영어로 「할 수 있는 것」과
 * 그 등급에 어울리는 예문을 보여 준다. 메달(새싹~다이아)은 그대로 두고, 등급은 그 안의 세부 단계.
 * 경계는 Milton & Alexiou (2009) 구간을 따르고, B1·B2 는 둘로 나눴다 (B1 2750–3000 / B1+ 3000–3250 …).
 * 할 수 있는 것·예문은 앱에서 직접 쓴 글이다 (CEFR 자기 평가표의 결을 참고).
 */
import type { Level } from '@/data/types'

export interface Grade {
  /** 화면에 쓰는 이름 */
  label: string
  /** 이 등급이 시작하는 추정 어휘량 */
  from: number
  /** 한 줄 이름 */
  title: string
  /** 이 등급에서 할 수 있는 것 */
  can: string
  /** DET 와 이어지는 말 (B1 부터) */
  det?: string
  example: { en: string; ko: string }
}

export const GRADES: Grade[] = [
  {
    label: '입문',
    from: 0,
    title: '알파벳 다음 걸음',
    can: '인사, 숫자, 가족, 음식처럼 아주 쉬운 낱말을 알아봐요.',
    example: { en: 'I have a small dog.', ko: '나는 작은 개를 한 마리 키워요.' },
  },
  {
    label: 'A1',
    from: 750,
    title: '나를 소개하는 단계',
    can: '이름, 사는 곳, 하루 일과처럼 익숙한 이야기를 짧은 문장으로 말하고 읽어요.',
    example: { en: 'I usually get up at seven and take the bus to work.', ko: '나는 보통 7시에 일어나서 버스를 타고 출근해요.' },
  },
  {
    label: 'A2',
    from: 1500,
    title: '일상을 해결하는 단계',
    can: '가게, 식당, 길 찾기에서 필요한 말을 주고받고, 짧은 안내문과 메시지를 읽어요.',
    example: { en: 'Could you tell me where the nearest subway station is?', ko: '가장 가까운 지하철역이 어디인지 알려 주실 수 있나요?' },
  },
  {
    label: 'A2+',
    from: 2500,
    title: '지난 일과 계획을 말하는 단계',
    can: '지난 주말 이야기나 다음 계획을 풀어 말하고, 간단한 이메일을 써요.',
    example: { en: 'Last weekend I visited my grandparents, and next month I am planning a trip to Busan.', ko: '지난 주말엔 조부모님 댁에 갔고, 다음 달엔 부산 여행을 계획하고 있어요.' },
  },
  {
    label: 'B1',
    from: 2750,
    title: '내 생각을 이유와 함께 말하는 단계',
    can: '일, 여행, 취미에 관한 글의 요지를 잡고, 내 의견을 이유 하나와 함께 말해요.',
    det: 'DET 60–80점대 어휘',
    example: { en: 'I prefer working from home because I can focus without interruptions.', ko: '방해받지 않고 집중할 수 있어서 저는 재택근무가 더 좋아요.' },
  },
  {
    label: 'B1+',
    from: 3000,
    title: '흐름을 따라가는 단계',
    can: '짧은 기사나 설명문의 흐름을 따라가고, 겪은 일을 순서대로 자세히 이야기해요.',
    det: 'DET 80–95점대 어휘',
    example: { en: 'Although the plan seemed simple at first, it turned out to be much harder than we expected.', ko: '처음엔 계획이 간단해 보였지만, 생각보다 훨씬 어려웠어요.' },
  },
  {
    label: 'B2',
    from: 3250,
    title: '장단점을 견주는 단계',
    can: '낯선 주제의 글도 대부분 이해하고, 장단점을 비교해 내 입장을 펼쳐요.',
    det: 'DET 100–110점대 어휘',
    example: { en: 'While remote work offers flexibility, it can also blur the line between work and personal life.', ko: '재택근무는 유연하지만, 일과 개인 생활의 경계를 흐리게 만들 수도 있어요.' },
  },
  {
    label: 'B2+',
    from: 3500,
    title: '근거로 설득하는 단계',
    can: '사회, 기술, 환경처럼 추상적인 주제도 근거를 들어 논리적으로 쓰고 말해요.',
    det: 'DET 110–125점대 어휘',
    example: { en: 'The policy was meant to reduce traffic, but critics argue it has merely shifted the problem elsewhere.', ko: '그 정책은 교통량을 줄이려던 것이지만, 비판하는 쪽은 문제를 다른 곳으로 옮겼을 뿐이라고 말해요.' },
  },
  {
    label: 'C1',
    from: 3750,
    title: '숨은 뜻까지 읽는 단계',
    can: '길고 어려운 글의 속뜻과 말투까지 읽고, 상황에 꼭 맞는 단어를 골라 정확하게 써요.',
    det: 'DET 125–150점대 어휘 · 목표 135가 여기',
    example: { en: 'Her remarks, though seemingly supportive, revealed a lingering doubt about whether the project could succeed.', ko: '그녀의 말은 겉으로는 응원하는 듯했지만, 프로젝트가 성공할지에 대한 의심이 아직 남아 있음을 드러냈어요.' },
  },
  {
    label: 'C2',
    from: 4500,
    title: '뉘앙스를 다루는 단계',
    can: '전문적인 글과 미묘한 뉘앙스까지 거의 모국어처럼 읽고 표현해요.',
    det: 'DET 150점 넘는 어휘',
    example: { en: 'The novel’s understated prose conceals a deep ambivalence about the very idea of home.', ko: '그 소설의 담담한 문장 뒤에는 「집」이라는 생각 자체에 대한 깊은 양가감정이 숨어 있어요.' },
  },
]

/**
 * 이 등급이면 새 단어를 어느 수준부터 꺼낼까: 그 등급에서 아직 다 채우지 못한 수준
 * (A2+ 는 A2 를 거의 채웠으니 B1, B2+ 는 B2 를 거의 채웠으니 C1, C2 는 가장 높은 C1)
 */
const STUDY_LEVEL: Record<string, Level> = {
  입문: 'A1',
  A1: 'A1',
  A2: 'A2',
  'A2+': 'B1',
  B1: 'B1',
  'B1+': 'B1',
  B2: 'B2',
  'B2+': 'C1',
  C1: 'C1',
  C2: 'C1',
}
export function studyLevelOfGrade(label: string): Level | null {
  return STUDY_LEVEL[label] ?? null
}

const ALL: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1']

/**
 * 새 단어를 꺼낼 수준 순서: 목표 수준이 먼저, 그 안에서 시작 수준(새 단어 난이도로 한 칸 아래·위)부터 위로 차례,
 * 시작보다 아래 수준은 뒤로. 화면 안내와 실제 고르기가 같은 순서를 쓴다
 */
export function newWordLevels(start: Level, goal: Level[], difficulty: 'easy' | 'normal' | 'hard' = 'normal'): Level[] {
  const shift = difficulty === 'easy' ? -1 : difficulty === 'hard' ? 1 : 0
  const si = Math.max(0, Math.min(ALL.length - 1, ALL.indexOf(start) + shift))
  const key = (lv: Level) => {
    const i = ALL.indexOf(lv)
    return (goal.length && !goal.includes(lv) ? 100 : 0) + (i >= si ? i - si : 10 + (si - i))
  }
  return [...ALL].sort((a, b) => key(a) - key(b))
}

/** 안내 글: 「B2 → C1 순서로」 (목표 수준 안의 순서만) */
export function newWordLevelsText(start: Level, goal: Level[], difficulty: 'easy' | 'normal' | 'hard' = 'normal'): string {
  const lv = newWordLevels(start, goal, difficulty).filter((l) => !goal.length || goal.includes(l))
  return lv.join(' → ')
}

/** 등급 가운데쯤의 어휘량 (직접 정한 수준을 내 어휘 위치에 쓸 때) */
export function gradeMidWords(label: string): number | null {
  const i = GRADES.findIndex((g) => g.label === label)
  if (i < 0) return null
  const next = GRADES[i + 1]?.from ?? 5000
  return Math.round((GRADES[i].from + next) / 2)
}

export function gradeIndexOf(words: number): number {
  return Math.max(0, GRADES.findLastIndex((g) => words >= g.from))
}

export function gradeOf(words: number): Grade {
  return GRADES[gradeIndexOf(words)]
}
