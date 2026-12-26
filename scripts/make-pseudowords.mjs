// 가짜 단어 생성기: 영어 단어 27만 개로 글자 4-gram 모델을 만들고,
// 그럴듯하지만 사전에 없는 단어를 뽑는다. (Read and Select·어휘량 시험용)
// 실행: pnpm pseudowords  →  src/data/pseudowords.json
// 만든 뒤 scripts/pseudowords-clean.py 를 꼭 돌린다 (ghana, semen, metalic 처럼 진짜 쓰이는 말과 오타 꼴을 뺀다, 12/27)
import fs from 'node:fs'
import wordListPath from 'word-list'

const ORDER = 3 // 앞 글자 3개를 보고 다음 글자를 고른다
const COUNT = 3000
const words = fs.readFileSync(wordListPath, 'utf8').split('\n').filter(Boolean)
const real = new Set(words)
// 표제어처럼 보이게 -s·-ed·-ing·-ly 로 끝나는 활용형은 학습에서 뺀다
const train = words.filter((w) => /^[a-z]{5,11}$/.test(w) && !/(s|ed|ing|ly)$/.test(w))

const model = new Map()
for (const w of train) {
  const s = '^'.repeat(ORDER) + w + '$'
  for (let i = ORDER; i < s.length; i++) {
    const ctx = s.slice(i - ORDER, i)
    const m = model.get(ctx) ?? new Map()
    m.set(s[i], (m.get(s[i]) ?? 0) + 1)
    model.set(ctx, m)
  }
}

function pick(m) {
  let total = 0
  for (const v of m.values()) total += v
  let r = Math.random() * total
  for (const [k, v] of m) if ((r -= v) < 0) return k
  return '$'
}

// 실제 단어에 흔한 끝(-s, -ed, -ing 등)을 붙인 형태도 실제 단어로 본다
function looksReal(w) {
  if (real.has(w)) return true
  for (const suf of ['s', 'es', 'ed', 'ing', 'er', 'ly']) {
    if (w.endsWith(suf) && real.has(w.slice(0, -suf.length))) return true
  }
  return false
}

function isCompound(w) {
  for (let i = 3; i <= w.length - 3; i++) if (real.has(w.slice(0, i)) && real.has(w.slice(i))) return true
  return false
}

const out = new Set()
let tries = 0
while (out.size < COUNT && tries < 2_000_000) {
  tries++
  let ctx = '^'.repeat(ORDER)
  let w = ''
  for (;;) {
    const m = model.get(ctx)
    if (!m) break
    const c = pick(m)
    if (c === '$') break
    w += c
    ctx = (ctx + c).slice(-ORDER)
    if (w.length > 11) break
  }
  if (w.length < 5 || w.length > 10) continue
  if (/(.)\1\1/.test(w)) continue // 같은 글자 3번 연속 제외
  if (looksReal(w)) continue
  if (/s$/.test(w) && !/(ss|ous|sis)$/.test(w)) continue // 복수형처럼 보이면 너무 쉽다
  if (isCompound(w)) continue // 실제 단어 둘을 붙인 꼴(pourcaster)은 뺀다
  out.add(w)
}

fs.writeFileSync(new URL('../src/data/pseudowords.json', import.meta.url), JSON.stringify([...out].sort()))
console.log(`가짜 단어 ${out.size}개 생성 (시도 ${tries}회)`)
console.log([...out].slice(0, 30).join(', '))
