// Oxford 'by CEFR level' PDF → 읽는 순서대로의 텍스트 (단마다 위에서 아래로, 수준 제목은 한 줄)
// pdftotext 는 Xpdf/Poppler 판마다 순서·줄바꿈이 달라서, 어디서 돌려도 같은 pdf.js 로 위치를 읽어 맞춘다.
// 사용: node scripts/pdf-to-text.mjs <in.pdf> <out.txt>
import fs from 'node:fs'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

export async function pdfToText(pdfPath) {
  const data = new Uint8Array(fs.readFileSync(pdfPath))
  const doc = await getDocument({ data, verbosity: 0, useSystemFonts: false }).promise
  const out = []
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n)
    const items = (await page.getTextContent()).items
      .filter((i) => 'str' in i && i.str.trim())
      .map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], h: i.height }))
    // 제목·설명·쪽 번호·저작권 줄은 parse_oxford.py 의 NOISE 가 걸러 낸다
    // 단 나누기: 표제어는 단의 왼쪽 끝에 맞춰 시작하므로, 가장 많이 나오는 x 위치 4곳이 단의 시작이다
    const freq = new Map()
    for (const it of items) {
      const k = Math.round(it.x)
      freq.set(k, (freq.get(k) ?? 0) + 1)
    }
    const starts = []
    for (const [x] of [...freq.entries()].sort((a, b) => b[1] - a[1])) {
      if (starts.every((s) => Math.abs(s - x) > 40)) starts.push(x)
      if (starts.length === 4) break
    }
    starts.sort((a, b) => a - b)
    const cols = starts.map(() => [])
    for (const it of items) {
      let c = 0
      for (let k = 0; k < starts.length; k++) if (it.x >= starts[k] - 2) c = k
      cols[c].push(it)
    }
    for (const col of cols) {
      col.sort((a, b) => b.y - a.y || a.x - b.x)
      let line = []
      let lineY = null
      const flush = () => {
        if (!line.length) return
        line.sort((a, b) => a.x - b.x)
        // 쉼표·마침표 앞에는 띄지 않는다
        out.push(line.map((t) => t.s).join(' ').replace(/\s+([,.])/g, '$1').replace(/\s+/g, ' ').trim())
        line = []
      }
      for (const it of col) {
        if (lineY === null || Math.abs(it.y - lineY) > 2) {
          flush()
          lineY = it.y
        }
        // 수준 제목(A1~C1)은 큰 글씨로 따로 한 줄
        if (it.h >= 14 && /^(A1|A2|B1|B2|C1)$/.test(it.s.trim())) {
          flush()
          out.push(it.s.trim())
          lineY = null
          continue
        }
        line.push(it)
      }
      flush()
    }
  }
  return out.join('\n') + '\n'
}

if (process.argv[1] && process.argv[1].endsWith('pdf-to-text.mjs')) {
  const [, , input, output] = process.argv
  fs.writeFileSync(output, await pdfToText(input))
}
