/*
 * 친구 규격 검사 (12/23). 새 친구가 docs/char-system.md 의 규격을 지키는지 본다. 어긋난 것을 글로 돌려준다 (없으면 빈 목록)
 *   node scripts/charkit.mjs check americano   ·   시험 charkit.test.ts 는 모든 친구에 돌린다
 */
import type { ClawdPose } from '../components/clawd'
import { EYE } from './body'
import { GRID, type FriendDef } from './friend'

type C = { c: number; r: number; w: number; h: number; color: string; z: number }
function cells(def: FriendDef, pose: ClawdPose): C[] {
  const out: C[] = []
  def.body(pose, (c, r, w, h, color, z) => void out.push({ c, r, w, h, color, z: z ?? 0 }))
  // 그리는 차례: 먼 팔(-1) → 몸(0) → 얼굴과 무늬(1)
  return [...out.filter((k) => k.z < 0), ...out.filter((k) => !k.z), ...out.filter((k) => k.z > 0)]
}
const lum = (hex: string) => {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]
}
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
/** (x, y) 에 마지막으로 칠한 색 (눈은 빼고) */
const under = (list: C[], x: number, y: number) => list.filter((k) => k.color !== EYE && k.color[0] === '#' && x >= k.c && x < k.c + k.w && y >= k.r && y < k.r + k.h).pop()?.color
const on = (n: number) => Math.abs(n * 2 - Math.round(n * 2)) < 1e-6

/** 바탕과 구별되는가: 밝기 대비가 약해도 노랑처럼 색이 다르면 보인다. 그래서 색 거리(0~441)로 잰다 */
const apart = (a: string, b: string) => Math.hypot(...[1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)))
/** 무대 바탕 (어두운 화면 · 밝은 화면) */
const STAGE = ['#14171D', '#F3F4F7'] as const

export function checkFriend(kind: string, def: FriendDef): string[] {
  const bad: string[] = []
  const say = (ok: boolean, text: string) => void (ok || bad.push(text))
  const idle = cells(def, {})
  const solid = idle.filter((k) => k.color[0] === '#')

  // 1. 이름
  say([...def.name].length <= 5, `이름은 다섯 글자까지 (${def.name})`)
  // 2. 자리: 옆으로 두 칸, 머리 위로 다섯 줄, 땅 아래로는 안 나간다
  const l = Math.min(...solid.map((k) => k.c)), r = Math.max(...solid.map((k) => k.c + k.w))
  const t = Math.min(...solid.map((k) => k.r)), b = Math.max(...solid.map((k) => k.r + k.h))
  say(l >= -GRID.side && r <= GRID.cols + GRID.side, `가로가 넘친다: ${l}~${r} (허용 ${-GRID.side}~${GRID.cols + GRID.side})`)
  say(t >= -GRID.above - 1, `너무 높다: ${t}줄 (허용 ${-GRID.above - 1})`)
  say(b === GRID.rows, `발이 땅(${GRID.rows}줄)에 닿지 않는다: ${b}`)
  // 3. 격자: 반 칸보다 잘게 쪼개지 않는다
  const off = idle.find((k) => ![k.c, k.r, k.w, k.h].every(on))
  say(!off, `반 칸 격자에서 벗어난 칸: ${JSON.stringify(off)}`)
  // 4. 몸통: 눈 줄 둘레가 여덟 칸보다 넓다 (모자와 볼터치가 앉을 자리)
  const row = def.spots.eye
  const wide = Array.from({ length: 36 }, (_, i) => under(solid, i / 2 + 0.25, row + 0.25)).filter(Boolean).length / 2
  say(wide >= 6, `눈 줄의 몸 너비가 ${wide}칸 (6칸부터)`)
  // 5. 눈: 둘이고, 자리표의 줄과 같고, 밑색과 대비가 3 이상
  const eyes = idle.filter((k) => k.color === EYE && k.w === 1 && k.h === 2)
  say(eyes.length === 2, `눈이 ${eyes.length}개`)
  for (const e of eyes) {
    say(e.r === row, `자리표의 눈 줄(${row})과 그린 눈 줄(${e.r})이 다르다`)
    const u = under(idle, e.c + 0.5, e.r + 0.5)
    say(!!u && contrast(EYE, u) >= 3, `눈 밑색 ${u} 과의 대비가 ${u ? contrast(EYE, u).toFixed(1) : 0} (3 이상)`)
  }
  // 6. 볼터치와 눈물이 몸 위에 있다
  const [bl, br, brow, bw] = def.spots.blush
  for (const c of [bl, br]) say(!!under(solid, c + 0.25, brow + 0.25) && !!under(solid, c + bw - 0.25, brow + 0.25), `볼터치가 몸 밖: ${c}칸 ${brow}줄`)
  const [tl, tr, trow] = def.spots.tear
  for (const c of [tl, tr]) say(!!under(solid, c + 0.5, trow + 0.5), `눈물이 몸 밖: ${c}칸 ${trow}줄`)
  // 7. 자세를 듣는가: 팔 넷 높이, 걷기, 앉기, 눈
  const same = (p: ClawdPose, q: ClawdPose) => JSON.stringify(cells(def, p)) === JSON.stringify(cells(def, q))
  for (const arm of ['armF', 'armB'] as const) for (const h of [-1, 1, 2, 3]) say(!same({ [arm]: h }, { [arm]: 0 }), `${arm} ${h} 이 가만히와 같다`)
  say(!same({ eyes: 'happy' }, {}), '웃는 눈이 없다')
  if (!def.legless) {
    say(!same({ legs: [1, 0, 1, 0] }, { legs: [0, 1, 0, 1] }), '걸어도 다리가 안 바뀐다')
    const sit = Math.max(...cells(def, { sit: true }).map((k) => k.r + k.h))
    say(sit <= GRID.legRow + 0.5, `앉았는데 다리가 남아 있다 (${sit}줄)`)
  }
  // 8. 어두운 화면과 밝은 화면에서 보인다: 몸의 35% 이상이 바탕과 구별되는 색이다 (흰 눈사람이 밝은 화면에서 39%)
  for (const bg of STAGE) {
    const area = new Map<string, number>()
    for (let x = 0; x < GRID.cols; x += 0.5) for (let y = -4; y < 8; y += 0.5) {
      const u = under(solid, x + 0.25, y + 0.25)
      if (u) area.set(u, (area.get(u) ?? 0) + 1)
    }
    const all = [...area.values()].reduce((p, q) => p + q, 0)
    const seen = [...area].filter(([k]) => apart(k, bg) >= 60).reduce((p, [, n]) => p + n, 0)
    say(seen / all >= 0.35, `${bg === STAGE[0] ? '어두운' : '밝은'} 화면에서 몸의 ${Math.round((seen / all) * 100)}%만 보인다 (${kind})`)
  }
  return bad
}
