import type { CardRow, Settings, Word } from '@/data/types'

/*
 * 그림으로 묻기 (12/11)
 * 빈칸 문장(철자) 카드의 문제에서 한글 뜻 자리에 그림을 먼저 보여 준다. 「한글 뜻 보기」를 누르면 뜻이 나온다.
 * - 카드 수·복습 간격·채점은 그대로다 (문제의 단서만 바뀐다). 그래서 폰 기록을 옮길 일이 없다.
 * - 그림만 보고 단어가 떠오르는 단어에만 쓴다: 단어 자료의 그림 단서 등급(image.cue)이 2 인 것.
 *   (추상어는 그림이 비유라 엉뚱한 단어가 붙는다 — 한글 뜻이 더 빠르고 정확하다)
 * - 내게 모호한 그림은 스스로 빠진다: 그림 문제에서 한글 뜻을 잇달아 2번 열어 봤으면 그 카드는 다시 한글 뜻으로 낸다.
 *   그림만 보고 맞히면 횟수는 0 으로 돌아간다.
 * - 뜻 카드를 「빈칸으로」 낼 때는 안 쓴다 (그건 뜻을 묻는 카드라 한글 뜻이 문제의 일부다).
 */
export const PIC_CUE_MIN = 2
export const PIC_PEEK_OFF = 2

export function pictureCue(word: Pick<Word, 'image'>, card: Pick<CardRow, 'skill' | 'picPeek'>, s: Pick<Settings, 'pictureQuiz'>): boolean {
  if (!s.pictureQuiz || card.skill !== 'spelling') return false
  if (!word.image?.src || (word.image.cue ?? 0) < PIC_CUE_MIN) return false
  return (card.picPeek ?? 0) < PIC_PEEK_OFF
}

/** 답한 뒤 카드에 남길 「잇달아 열어 본 횟수」. pic: 1 = 그림만 · 2 = 뜻을 열어 봄 · 없음 = 그림 문제가 아니었음(그대로) */
export function nextPicPeek(prev: number | undefined, pic: 1 | 2 | undefined, correct: boolean): number | undefined {
  if (!pic) return prev
  if (pic === 2) return (prev ?? 0) + 1
  // 그림만 보고 맞혔으면 처음으로. 틀렸으면 그대로 둔다 (그림이 모호해서 틀렸는지 철자를 몰라서인지 모른다)
  return correct ? 0 : prev
}

/** 그림으로 물을 수 있는 단어 수 (설정 화면 안내용) */
export const hasPictureCue = (w: Pick<Word, 'image'>) => !!w.image?.src && (w.image.cue ?? 0) >= PIC_CUE_MIN
