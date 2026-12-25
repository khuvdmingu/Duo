// 촘촘한 움직임 장면 표 (12/25): npm run dev 뒤 /dev/fine-sheet.html?mode=won&hp=0&from=0&to=2&n=24
//   보스 관절(bossRig.ts)을 시각별로 늘어놓아 움직임의 간격과 자세를 본다
import { BossRig, STAGE, type BossMode } from '@/fun/fine/bossRig'

const q = new URLSearchParams(location.search)
const mode = (q.get('mode') ?? 'intro') as BossMode
const hp = +(q.get('hp') ?? 3)
const from = +(q.get('from') ?? 0)
const to = +(q.get('to') ?? 1.4)
const n = +(q.get('n') ?? 24)
const p = +(q.get('p') ?? 3)
const up = +(q.get('up') ?? 34)
const root = document.getElementById('sheet')!
root.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;padding:4px'
const rig = new BossRig(mode, hp)
for (let i = 0; i < n; i++) {
  const t = from + ((to - from) * i) / Math.max(1, n - 1)
  const w = STAGE.left + STAGE.right
  const h = up + STAGE.down
  const cv = Object.assign(document.createElement('canvas'), { width: w * p, height: h * p })
  cv.style.cssText = 'display:block;background:#22242e'
  rig.to(t).draw(cv.getContext('2d')!, STAGE.left * p, up * p, p)
  const box = document.createElement('div')
  box.append(cv, `${t.toFixed(3)}초`)
  root.append(box)
}
