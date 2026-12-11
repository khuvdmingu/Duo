// 빠른 거르기 · 어휘량 재기 모의 실험 (12/12, docs/handoff/screening-freq.md).
//   node scripts/sim-screen.mjs [--theta 0.3] [--coef 0.6] [--runs 20000]
// 가정: 단어마다 「진짜로 아는지」가 실력 모델(알 확률 = 1/(1+e^-(θ − 난이도)), 난이도 = 수준 + 길이 − coef × 빈도)대로 정해진다.
// 띠(흔한 절반 · 드문 절반)는 앱과 같이 출발 계수 0.6 으로 나눈다.
import fs from 'node:fs'

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`)
  return i > 0 ? Number(process.argv[i + 1]) : d
}
const THETA = arg('theta', 0.3)
const COEF = arg('coef', 0.6)
const RUNS = arg('runs', 20000)
const LEVEL_B = { A1: -2.2, A2: -1.3, B1: -0.4, B2: 0.5, C1: 1.4 }
const LV = Object.keys(LEVEL_B)
const words = JSON.parse(fs.readFileSync(new URL('../src/data/oxford.generated.json', import.meta.url), 'utf8')).words
const diff = (w, c) => LEVEL_B[w.level] + 0.06 * (w.lemma.length - 7) - c * (w.fz ?? 0)
const sig = (x) => 1 / (1 + Math.exp(-x))
const byLv = Object.fromEntries(LV.map((lv) => [lv, words.filter((w) => w.level === lv)]))
const cut = Object.fromEntries(
  LV.map((lv) => {
    const xs = byLv[lv].map((w) => diff(w, 0.6)).sort((a, b) => a - b)
    return [lv, xs[Math.floor((xs.length - 1) / 2)]]
  }),
)
for (const w of words) {
  w.p = sig(THETA - diff(w, COEF))
  w.hi = diff(w, 0.6) <= cut[w.level]
}
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length
const sd = (xs) => {
  const m = mean(xs)
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)))
}
const pickN = (pool, n) => {
  const a = [...pool]
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(Math.random() * (a.length - i))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a.slice(0, n)
}
const know = (w) => Math.random() < w.p

console.log(`θ ${THETA} · 빈도 계수 ${COEF} · ${RUNS}번`)
console.log('수준  단어  아는 비율  흔한 절반  드문 절반')
for (const lv of LV) {
  const hi = byLv[lv].filter((w) => w.hi)
  const lo = byLv[lv].filter((w) => !w.hi)
  console.log(`${lv}  ${String(byLv[lv].length).padStart(5)}  ${mean(byLv[lv].map((w) => w.p)).toFixed(3)}     ${mean(hi.map((w) => w.p)).toFixed(3)}     ${mean(lo.map((w) => w.p)).toFixed(3)}`)
}

// 1) 어휘량 재기: 수준마다 12개 — 무작위 / 띠에서 반반. 추정 어휘량의 흔들림(표준편차)
{
  const truth = words.reduce((s, w) => s + w.p, 0)
  const est = (strat) => {
    let t = 0
    for (const lv of LV) {
      const pool = byLv[lv]
      const sample = strat ? [...pickN(pool.filter((w) => w.hi), 6), ...pickN(pool.filter((w) => !w.hi), 6)] : pickN(pool, 12)
      t += (sample.filter(know).length / 12) * pool.length
    }
    return t
  }
  const a = Array.from({ length: RUNS }, () => est(false))
  const b = Array.from({ length: RUNS }, () => est(true))
  console.log(`\n[어휘량 재기] 참값 ${Math.round(truth)}개 · 무작위 12개: 평균 ${Math.round(mean(a))} ± ${Math.round(sd(a))} · 띠 반반: 평균 ${Math.round(mean(b))} ± ${Math.round(sd(b))}`)
}

// 2) 빠른 거르기: 예전(무작위 20, 하나 틀리면 10 더) / 새 규칙(띠 반반 + 흔한 절반만 통과)
const SAMPLE = 20
const MORE = 10
function fast(lv, isNew) {
  const pool = byLv[lv]
  const hiPool = pool.filter((w) => w.hi)
  const loPool = pool.filter((w) => !w.hi)
  const used = new Set()
  const take = (from, n) => {
    const got = pickN(from.filter((w) => !used.has(w)), n)
    got.forEach((w) => used.add(w))
    return got.map((w) => ({ w, yes: know(w) }))
  }
  let base = isNew ? [...take(hiPool, 10), ...take(loPool, 10)] : take(pool, SAMPLE)
  let miss = base.filter((a) => !a.yes).length
  if (miss === 1) {
    base = [...base, ...(isNew ? [...take(hiPool, 5), ...take(loPool, 5)] : take(pool, MORE))]
    miss = base.filter((a) => !a.yes).length
  }
  const asked = () => used.size
  const out = (target) => {
    const rest = target.filter((w) => !used.has(w))
    return { asked: asked(), bulk: rest.length, wrong: rest.reduce((s, w) => s + (1 - w.p), 0) }
  }
  if (miss <= 1) return out(pool)
  if (!isNew) return { asked: asked(), bulk: 0, wrong: 0 }
  // 흔한 절반만: 20개를 다 맞혀야 통과
  let hi = base.filter((a) => a.w.hi)
  if (hi.some((a) => !a.yes)) return { asked: asked(), bulk: 0, wrong: 0 }
  if (hi.length < SAMPLE) hi = [...hi, ...take(hiPool, SAMPLE - hi.length)]
  return hi.some((a) => !a.yes) ? { asked: asked(), bulk: 0, wrong: 0 } : out(hiPool)
}
console.log('\n[빠른 거르기] 수준마다: 한꺼번에 뺀 비율(판) · 평균 확인 수 · 평균 뺀 단어 수 · 뺀 것 중 모르는 단어 비율')
for (const lv of LV) {
  for (const isNew of [false, true]) {
    const rs = Array.from({ length: RUNS }, () => fast(lv, isNew))
    const hit = rs.filter((r) => r.bulk > 0)
    const bulk = mean(rs.map((r) => r.bulk))
    const wrong = hit.length ? mean(hit.map((r) => r.wrong)) / mean(hit.map((r) => r.bulk)) : 0
    console.log(`${lv} ${isNew ? '새 규칙' : '예전  '}  뺌 ${(100 * hit.length / RUNS).toFixed(1).padStart(5)}%  확인 ${mean(rs.map((r) => r.asked)).toFixed(1)}개  뺀 단어 ${bulk.toFixed(0).padStart(4)}개  그중 모름 ${(100 * wrong).toFixed(1)}%`)
  }
}
