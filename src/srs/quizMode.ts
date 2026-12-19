import type { QuizMode, Settings } from '@/data/types'
import { getKV, setKV } from '@/db/db'

/*
 * 문제 모양 (12/9): 시작 창에서 고르고, 학습 중에도 위 칩으로 바꾼다. 고른 것은 다음 공부의 기본값이 된다.
 * - 자동: 지금처럼 기술마다 정해진 모양 (뜻 = 카드 뒤집기, 철자 = 빈칸 문장, 듣기 = 듣고 쓰기)
 * - 카드만: 손가락으로 넘기기만. 빈칸 문장·듣기 카드는 이번 공부에 안 내고 그대로 남긴다 (복습 날짜는 그대로라 다음 공부에 나온다)
 * - 빈칸으로: 뜻 카드도 예문 빈칸에 쓴다 (예전 설정 「복습 퀴즈 방식: 단어 채우기」와 같다). 예문 없는 단어는 카드
 */
export const QUIZ_MODES: { key: QuizMode; label: string; short: string; desc: string }[] = [
  { key: 'auto', label: '자동', short: '자동', desc: '지금처럼 섞어서 내요. 뜻은 카드, 철자는 빈칸 문장, 듣기는 듣고 쓰기예요.' },
  { key: 'card', label: '카드만', short: '카드만', desc: '넘기기만 해요. 빈칸 문장, 듣기 카드는 다음 공부로 미뤄요.' },
  { key: 'fill', label: '빈칸으로', short: '빈칸', desc: '뜻 카드도 예문 빈칸에 직접 써요 (DET 형식). 예문 없는 단어는 카드로 나와요.' },
]

/** 고른 적 없으면 예전 「복습 퀴즈 방식」을 따른다 (단어 채우기 = 빈칸으로) */
export const quizModeOf = (s: Partial<Settings>): QuizMode => s.quizMode ?? (s.reviewQuiz === 'fill' ? 'fill' : 'auto')

export async function saveQuizMode(m: QuizMode) {
  const cur = await getKV<Partial<Settings>>('settings', {})
  await setKV('settings', { ...cur, quizMode: m })
}

/**
 * 이번 공부에 안 내고 미루는 카드
 * - 카드만: 빈칸 문장 · 듣기
 * - 소리를 껐을 때 (12/9, 이어폰이 없거나 직접 끔): 듣기 (못 듣는 채로 풀면 틀린 기록만 쌓인다)
 */
export const heldBy = (m: QuizMode, skill: string, silent = false) => (m === 'card' && (skill === 'spelling' || skill === 'listening')) || (silent && skill === 'listening')
