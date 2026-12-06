// 한글 뜻·예문 파일(data/content/*.tsv) 점검
// - 목표 단어(data/todo) 가 빠짐없이 한 번씩 있는지
// - 칸 4개, 예문 [괄호] 한 쌍, 괄호 안이 그 단어(활용형 포함)인지
// - 뜻에 영어가 섞였는지, 품사 표시가 아는 것인지
// 실행: node scripts/check-content.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const CONTENT = path.join(ROOT, 'data', 'content')
const TODO = path.join(ROOT, 'data', 'todo')
const POS = new Set(['n', 'v', 'adj', 'adv', 'prep', 'conj', 'pron', 'det', 'exclam', 'num', 'phr'])

const problems = []
const warnings = []
const seen = new Map()
for (const f of fs.readdirSync(CONTENT).filter((f) => f.endsWith('.tsv')).sort()) {
  const lines = fs.readFileSync(path.join(CONTENT, f), 'utf8').split(/\r?\n/)
  lines.forEach((line, i) => {
    if (!line.trim()) return
    const where = `${f}:${i + 1}`
    const parts = line.split('|')
    if (parts.length !== 4 || parts.some((p) => !p.trim())) return problems.push(`${where} 칸이 4개가 아님`)
    const [id, senses, ex, exKo] = parts.map((p) => p.trim())
    if (seen.has(id)) problems.push(`${where} ${id} 가 ${seen.get(id)} 에도 있음`)
    seen.set(id, where)
    const lemma = id.split('#')[0].toLowerCase()
    for (const s of senses.split(';')) {
      const m = s.trim().match(/^([a-z]+):/)
      if (m && !POS.has(m[1])) problems.push(`${where} ${id} 모르는 품사 표시 ${m[1]}:`)
      // 괄호 안 영어 구 힌트(on behalf of 등)는 허용
      if (/[A-Za-z]{3,}/.test(s.trim().replace(/^[a-z]+:/, '').replace(/\([^)]*\)/g, ''))) problems.push(`${where} ${id} 뜻에 영어가 섞임: ${s.trim()}`)
    }
    const br = ex.match(/\[([^\]]+)\]/g) ?? []
    if (br.length !== 1) return problems.push(`${where} ${id} 예문 괄호가 ${br.length}개`)
    const target = br[0].slice(1, -1).toLowerCase()
    const stem = lemma.replace(/[^a-z]/g, '').slice(0, Math.min(3, lemma.length))
    // 불규칙 활용형(dig→dug)은 첫 글자만 같으면 경고로만
    if (!target.replace(/[^a-z]/g, '').startsWith(stem) && !lemma.split(' ').every((w) => target.includes(w))) {
      if (target[0] === lemma[0]) warnings.push(`${where} ${id} 불규칙형? [${target}]`)
      else problems.push(`${where} ${id} 괄호 안이 다른 단어 같음: [${target}]`)
    }
    if (/[\[\]]/.test(exKo)) problems.push(`${where} ${id} 해석에 괄호가 남음`)
  })
}

let missing = []
if (fs.existsSync(TODO)) {
  for (const f of fs.readdirSync(TODO)) {
    for (const line of fs.readFileSync(path.join(TODO, f), 'utf8').split(/\r?\n/)) {
      const id = line.split('\t')[0]
      if (id && !seen.has(id)) missing.push(id)
    }
  }
}

console.log(`뜻 있는 단어 ${seen.size}개, 빠진 목표 단어 ${missing.length}개, 문제 ${problems.length}건`)
if (missing.length) console.log('빠짐:', missing.slice(0, 20).join(', '), missing.length > 20 ? '…' : '')
for (const p of problems.slice(0, 60)) console.log(' -', p)
if (warnings.length) console.log(`경고 ${warnings.length}건 (확인용):`, warnings.slice(0, 15).join(' / '))
process.exitCode = problems.length || missing.length ? 1 : 0
