// 라디오 「단어」 탭의 자리(인덱스) 채우기 (12/25)
//
// 회차를 만드는 쪽에서 온 인덱스는 단어가 원형 그대로 나온 줄만 잡는다. 그래서 convict 를
// "Be convicted of" 로 설명하는 줄처럼 변화형으로만 나온 자리가 빠져 있었다 (68편에서 스물두 단어).
// 여기서는 규칙 변화형(-s, -es, -ed, -d, -ing, y → ies/ied, e 를 뗀 -ing)이 나온 줄의 시작 시각을 더한다.
// 이미 있는 자리에서 8초 안이면 같은 자리로 보고 더하지 않는다 (만드는 쪽도 8초보다 가까운 자리는 하나로 묶는다).
//
//   node scripts/radio-index-fill.mjs           public/radio/scripts/*.json 을 그 자리에서 채운다
//   node scripts/radio-index-fill.mjs --dry     무엇이 더해지는지만 보여 준다
// radio-import.mjs 도 회차를 들여올 때 같은 함수를 쓴다.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const NEAR = 8

/** 규칙 변화형. 너무 짧은 말(see → seed, car → cared)은 다른 단어와 겹치기 쉬워 네 글자부터만 본다. */
export function inflections(term) {
  const t = term.toLowerCase()
  if (!/^[a-z]{4,}$/.test(t)) return []
  const out = [`${t}s`, `${t}ing`]
  if (/(?:s|x|z|ch|sh)$/.test(t)) out.push(`${t}es`)
  if (t.endsWith('e')) out.push(`${t}d`, `${t.slice(0, -1)}ing`)
  else if (/[^aeiou]y$/.test(t)) out.push(`${t.slice(0, -1)}ies`, `${t.slice(0, -1)}ied`)
  else out.push(`${t}ed`)
  return out
}

/** 인덱스 한 줄에 변화형이 나온 줄의 시각을 더한다. 더한 것이 없으면 받은 것을 그대로 돌려준다. */
export function fillEntry(entry, segments) {
  const forms = inflections(entry.term)
  if (!forms.length) return entry
  const re = new RegExp(`(?<![A-Za-z])(?:${forms.sort((a, b) => b.length - a.length).join('|')})(?![A-Za-z])`, 'i')
  const times = [...entry.times]
  for (const s of segments) {
    if (!re.test(s.text)) continue
    if (times.some((x) => Math.abs(x - s.start) < NEAR)) continue
    times.push(s.start)
  }
  if (times.length === entry.times.length) return entry
  return { ...entry, times: times.sort((a, b) => a - b) }
}

export const fillIndex = (index, segments) => index.map((e) => fillEntry(e, segments))

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dry = process.argv.includes('--dry')
  const dir = path.resolve('public/radio/scripts')
  let files = 0
  let spots = 0
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const p = path.join(dir, name)
    const text = fs.readFileSync(p, 'utf8')
    const j = JSON.parse(text)
    if (!j.index?.length) continue
    const index = fillIndex(j.index, j.segments ?? [])
    const added = index.flatMap((e, i) => e.times.filter((t) => !j.index[i].times.includes(t)).map((t) => ({ term: e.term, t })))
    if (!added.length) continue
    files += 1
    spots += added.length
    for (const a of added) {
      const seg = j.segments.find((s) => s.start === a.t)
      console.log(`${name}  ${a.term}  ${a.t}  ${seg.text.slice(0, 70)}`)
    }
    if (!dry) fs.writeFileSync(p, JSON.stringify({ ...j, index }))
  }
  console.log(`${dry ? '더해질' : '더한'} 자리 ${spots}곳 (회차 ${files}편)`)
}
