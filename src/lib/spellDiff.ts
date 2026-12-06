/*
 * 틀린 철자 보기 (말해보카 오답 노트 팁 「understadd - 정답과 1글자 달라요」)
 * - 편집 거리(Levenshtein)로 몇 글자 다른지 세고
 * - 최장 공통 부분열(LCS)로 내가 쓴 글자 중 정답과 맞지 않는 글자를 표시한다
 */
export function editDistance(a: string, b: string): number {
  const x = a.toLowerCase()
  const y = b.toLowerCase()
  const dp = Array.from({ length: x.length + 1 }, (_, i) => [i, ...Array(y.length).fill(0)] as number[])
  for (let j = 1; j <= y.length; j++) dp[0][j] = j
  for (let i = 1; i <= x.length; i++)
    for (let j = 1; j <= y.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1))
  return dp[x.length][y.length]
}

/** 내가 쓴 글자마다 정답과 맞는지 (맞지 않는 글자를 강조할 때) */
export function markTyped(typed: string, answer: string): { ch: string; ok: boolean }[] {
  const x = typed.toLowerCase()
  const y = answer.toLowerCase()
  const L = Array.from({ length: x.length + 1 }, () => Array(y.length + 1).fill(0) as number[])
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const out: { ch: string; ok: boolean }[] = []
  let i = 0
  let j = 0
  while (i < x.length) {
    if (j < y.length && x[i] === y[j]) {
      out.push({ ch: typed[i], ok: true })
      i++
      j++
    } else if (j < y.length && L[i][j + 1] >= L[i + 1][j]) j++
    else {
      out.push({ ch: typed[i], ok: false })
      i++
    }
  }
  return out
}
