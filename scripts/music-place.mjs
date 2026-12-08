#!/usr/bin/env node
/*
 * 자른 곡에 「장소(맵)」 적기 (12/8): 앱 「내 음악」에서 [맵별]로 보면 장소마다 한 줄로 모인다
 *
 *   node scripts/music-place.mjs <music-split 결과 폴더> <장소.tsv>            어떻게 나뉘는지만 봄
 *   node scripts/music-place.mjs <폴더> <장소.tsv> --apply                    태그 DUO_PLACE 를 씀 (소리는 그대로)
 *
 * 장소.tsv: 한 줄에 「곡 번호들 <탭> 장소」. 곡 번호는 파일 이름 앞 번호(= 목록.txt), 범위는 2-5, 여러 개는 2-5,7
 *   # 로 시작하는 줄은 설명. 목록에 없는 곡은 장소 없이 둔다 (앱에서는 원래 묶음에 그대로 보임)
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { readTags, rewriteTags } from './music-lib.mjs'

const [dir, tsv] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const apply = process.argv.includes('--apply')
if (!dir || !tsv) {
  console.error('쓰는 법: node scripts/music-place.mjs <폴더> <장소.tsv> [--apply]')
  process.exit(1)
}

const place = new Map() // 곡 번호 → 장소
const order = [] // 장소 차례 (tsv 에 적힌 차례)
for (const [ln, raw] of readFileSync(tsv, 'utf8').split(/\r?\n/).entries()) {
  const line = raw.trim()
  if (!line || line.startsWith('#')) continue
  const [nums, name] = line.split('\t').map((s) => s?.trim())
  if (!nums || !name) {
    console.error(`✗ ${ln + 1}번째 줄을 못 읽었어요 (번호 <탭> 장소): ${raw}`)
    process.exit(1)
  }
  if (!order.includes(name)) order.push(name)
  for (const part of nums.split(',')) {
    const [a, b] = part.split('-').map((x) => Number(x.trim()))
    if (!Number.isInteger(a) || (b !== undefined && !Number.isInteger(b))) {
      console.error(`✗ ${ln + 1}번째 줄 번호를 못 읽었어요: ${part}`)
      process.exit(1)
    }
    for (let n = a; n <= (b ?? a); n++) {
      if (place.has(n)) console.warn(`! ${n}번이 두 번 나와요: ${place.get(n)} → ${name}`)
      place.set(n, name)
    }
  }
}

const files = readdirSync(dir)
  .filter((f) => f.endsWith('.ogg') && !f.includes('.tmp.'))
  .sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }))
const rows = files.map((f) => {
  const t = readTags(path.join(dir, f))
  const n = Number(String(t.TRACKNUMBER ?? '').split('/')[0]) || Number(/^\d+/.exec(f)?.[0])
  return { f, n, title: t.TITLE ?? f, place: place.get(n) ?? null, had: t.DUO_PLACE ?? null }
})

for (const name of order) {
  const rs = rows.filter((r) => r.place === name)
  console.log(`📍 ${name} (${rs.length}곡): ${rs.map((r) => `${r.n} ${r.title}`).join(' · ') || '— 없음'}`)
}
const none = rows.filter((r) => !r.place)
if (none.length) console.log(`장소 없음 (${none.length}곡): ${none.map((r) => `${r.n} ${r.title}`).join(' · ')}`)

if (!apply) {
  console.log('\n파일은 그대로예요. 태그를 쓰려면 --apply')
  process.exit(0)
}
let k = 0
for (const r of rows) {
  if (r.place !== r.had) await rewriteTags(path.join(dir, r.f), { DUO_PLACE: r.place })
  process.stdout.write(`\r장소 쓰는 중 ${++k}/${rows.length}`)
}
console.log(`\n✓ 장소를 적었어요: ${dir}`)
