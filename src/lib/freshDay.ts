/*
 * 앱을 내려 두었다 다시 열 때 탭 화면을 다시 셀까 (12/22).
 * 안드로이드는 앱을 밤새 살려 두는 일이 많다. 홈은 열릴 때 한 번만 세서, 아침에 다시 열면 어제의 복습 수와 새 단어 수가 그대로 보였다.
 * - 날이 바뀌었으면 언제나
 * - 같은 날이면 10분 넘게 내려 두었을 때만 (그 사이 위젯에서 답했거나 복습 시간이 된 카드가 있을 수 있다)
 */
export const AWAY_MS = 10 * 60_000

export function shouldRecount(o: { day: string; today: string; hiddenAt: number | null; now: number }): boolean {
  if (o.day !== o.today) return true
  return o.hiddenAt !== null && o.now - o.hiddenAt >= AWAY_MS
}
