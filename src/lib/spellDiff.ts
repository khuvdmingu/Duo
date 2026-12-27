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

/** 나란한 두 글자가 뒤바뀐 것은 한 번 틀린 것으로 센다 (recieve ↔ receive = 1) */
export function typoDistance(a: string, b: string): number {
  const x = a.trim().toLowerCase()
  const y = b.trim().toLowerCase()
  for (let i = 0; i + 1 < x.length; i++) if (x[i] !== x[i + 1] && x.slice(0, i) + x[i + 1] + x[i] + x.slice(i + 2) === y) return 1
  return editDistance(x, y)
}

/** 글자 이름 끝에 받침이 있나 (엘, 엠, 엔, 알) → 조사 고르기 */
const jong = (ch: string) => 'lmnr'.includes(ch)
const eul = (ch: string) => ch + (jong(ch) ? '을' : '를')
const iga = (ch: string) => ch + (jong(ch) ? '이' : '가')
const eun = (ch: string) => ch + (jong(ch) ? '은' : '는')
const yeyo = (ch: string) => ch + (jong(ch) ? '이에요' : '예요')

/**
 * 무엇을 고치면 맞는지 한마디로 (12/21 사용자: therapy 를 theraphy 로 두 번 쓰고 「계속 틀린 걸로 채점돼」.
 * 「정답과 1글자 달라요」만으로는 어느 글자인지 안 보였다). 두 군데까지는 짚어 주고, 그보다 많으면 글자 수만
 */
export function spellAdvice(typed: string, answer: string): string {
  const x = typed.trim().toLowerCase()
  const y = answer.toLowerCase()
  const n = editDistance(x, y)
  const count = `정답과 ${n}글자 달라요`
  if (!n || !/^[a-z]+$/.test(x) || !/^[a-z]+$/.test(y)) return count
  // 나란한 두 글자가 뒤바뀜 (recieve → receive)
  let p = 0
  while (p < x.length && x[p] === y[p]) p++
  if (x.length === y.length && x[p] === y[p + 1] && x[p + 1] === y[p] && x.slice(p + 2) === y.slice(p + 2)) return `${x[p]}와 ${x[p + 1]}의 자리가 바뀌었어요`.replace(/^([lmnr])와/, '$1과')
  if (n > 2) return count
  // 앞에서부터 맞추며 고칠 곳을 모은다 (빼기 · 넣기 · 바꾸기)
  const cost = (i: number, j: number) => editDistance(x.slice(i), y.slice(j))
  const out: string[] = []
  let i = 0
  let j = 0
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j] && cost(i + 1, j + 1) === cost(i, j)) {
      i++
      j++
      continue
    }
    const left = cost(i, j)
    const prev = j > 0 ? y[j - 1] : ''
    if (i < x.length && cost(i + 1, j) === left - 1) {
      // 정답에 이미 겹글자가 있으면(kitten 을 kittten) 한 번이 아니라 두 번만 (12/22)
      out.push(x[i] === prev ? `${eun(x[i])} ${y[j - 2] === prev ? '두' : '한'} 번만 써요` : prev ? `${prev} 뒤의 ${eul(x[i])} 빼요` : `맨 앞의 ${eul(x[i])} 빼요`)
      i++
    } else if (j < y.length && cost(i, j + 1) === left - 1) {
      out.push(y[j] === prev ? `${eul(y[j])} 두 번 써요` : prev ? `${prev} 뒤에 ${iga(y[j])} 빠졌어요` : `맨 앞에 ${iga(y[j])} 빠졌어요`)
      j++
    } else {
      out.push(`${prev ? `${prev} 뒤는` : '맨 앞은'} ${iga(x[i])} 아니라 ${yeyo(y[j])}`)
      i++
      j++
    }
  }
  return out.join('. ')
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
