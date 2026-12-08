// 캐릭터 시안 미리보기 (12/8): npm run dev 뒤 /dev/chars.html — 앱 그림 코드를 그대로 쓴다
import { CLAWD_MOVES, CLAWD_MOVE_NAME, CLAWD_OUTFIT_NAME, clawdMovePose, drawClawd, type ClawdMove, type ClawdOutfit } from '@/components/clawd'
import {
  PLANT_ACT_NAME,
  PLANT_ACT_SEC,
  PLANT_FLOWER_NAME,
  PLANT_POT_NAME,
  PLANT_SEASON_NAME,
  drawPlant,
  drawPlantAct,
  plantActPose,
  plantBloomCells,
  plantCells,
  plantMotion,
  plantTop,
  type PlantAct,
  type PlantFlower,
  type PlantLook,
  type PlantPot,
  type PlantSeason,
  type PlantStage,
} from '@/components/plant'

type Draw = (c: CanvasRenderingContext2D, t: number, w: number, h: number) => void
const W = 168
const H = 200
const items: { draw: Draw; c: CanvasRenderingContext2D }[] = []
const root = document.getElementById('root')!

function section(title: string, lead?: string) {
  const h = document.createElement('h2')
  h.textContent = title
  root.appendChild(h)
  if (lead) {
    const p = document.createElement('p')
    p.className = 'lead'
    p.textContent = lead
    root.appendChild(p)
  }
  const g = document.createElement('div')
  g.className = 'grid'
  root.appendChild(g)
  return g
}
function card(g: HTMLElement, code: string, name: string, draw: Draw) {
  const fig = document.createElement('figure')
  const cv = document.createElement('canvas')
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  cv.width = W * dpr
  cv.height = H * dpr
  const c = cv.getContext('2d')!
  c.scale(dpr, dpr)
  c.imageSmoothingEnabled = false
  const cap = document.createElement('figcaption')
  cap.innerHTML = `<b>${code}</b>${name}`
  fig.append(cv, cap)
  g.appendChild(fig)
  items.push({ draw, c })
}
const ground = (c: CanvasRenderingContext2D) => {
  c.fillStyle = '#232842'
  c.fillRect(0, H - 22, W, 22)
}

// 클라드 기본 숨쉬기 (꾸미기 볼 때)
const idle = (t: number) => {
  const m: ClawdMove = (['look', 'wave', 'nod', 'jelly'] as ClawdMove[])[Math.floor(t / 2.4) % 4]
  return clawdMovePose(m, t % 2.4)
}
const P = 6

// A. 클라드 꾸미기
const gA = section('A. 클라드 꾸미기', '머리·몸에 하나씩. 설정에서 고르거나 등급·연속 학습 보상(예: 골드 = 학사모, 30일 연속 = 왕관), 12월엔 산타 모자처럼 저절로.')
;(Object.keys(CLAWD_OUTFIT_NAME) as ClawdOutfit[]).forEach((o, i) =>
  card(gA, `A${i + 1}`, CLAWD_OUTFIT_NAME[o], (c, t) => {
    ground(c)
    const { pose, lift } = idle(t)
    drawClawd(c, W / 2, H - 22 - lift * P * 10, P, { ...pose, outfit: o }, 1)
  }),
)

// B. 클라드 새 몸짓
const gB = section('B. 클라드 새 몸짓', '지금 있는 20가지(점프·춤·빙글·하트·생각·타자·우산…)에 더할 후보. 상황에 맞춰 나와요 (밤엔 쿨쿨, 공부 중엔 책 읽기, 비 그치면 몸 털기 등).')
;(Object.keys(CLAWD_MOVE_NAME) as ClawdMove[]).forEach((m, i) =>
  card(gB, `B${i + 1}`, CLAWD_MOVE_NAME[m]!, (c, t) => {
    ground(c)
    const T = CLAWD_MOVES[m] + 0.6
    const { pose, lift } = clawdMovePose(m, Math.min(t % T, CLAWD_MOVES[m]))
    drawClawd(c, W / 2 - 10, H - 22 - lift * P * 10, P, pose, 1)
  }),
)

// C. 화분이 꾸미기
const CELL = 5
const plantIdle = (c: CanvasRenderingContext2D, t: number, stage: PlantStage, look: PlantLook, mood: 'smile' | 'grin' = 'smile') => {
  ground(c)
  const blink = (t % 3.2) < 0.12
  const cells = plantCells(stage, 'ok', mood, blink, look)
  const m = plantMotion(mood, t)
  drawPlant(c, cells, W / 2, H - 22, CELL, { ...m, t })
}
const gC = section('C. 화분이 꾸미기', '화분 색과 꽃 색은 설정에서 고르고, 계절은 달마다 저절로 바뀌게 할 수 있어요 (지금은 12월 = 겨울 눈).')
let n = 0
;(Object.keys(PLANT_POT_NAME) as PlantPot[]).forEach((p) => card(gC, `C${++n}`, `화분 · ${PLANT_POT_NAME[p]}`, (c, t) => plantIdle(c, t, 6, { pot: p })))
;(Object.keys(PLANT_FLOWER_NAME) as PlantFlower[]).forEach((fl) => card(gC, `C${++n}`, `꽃 · ${PLANT_FLOWER_NAME[fl]}`, (c, t) => plantIdle(c, t, 7, { flower: fl })))
;(Object.keys(PLANT_SEASON_NAME) as PlantSeason[])
  .filter((x) => x !== 'none')
  .forEach((se) => card(gC, `C${++n}`, `계절 · ${PLANT_SEASON_NAME[se]}`, (c, t) => plantIdle(c, t, 6, { season: se })))

// D. 화분이 새 몸짓
const gD = section('D. 화분이 새 몸짓', '지금은 기분(웃음·목마름·시듦·의욕·잠)마다 흔들림·폴짝만 있어요. 여기에 더할 후보.')
;(Object.keys(PLANT_ACT_NAME) as PlantAct[]).forEach((a, i) =>
  card(gD, `D${i + 1}`, PLANT_ACT_NAME[a], (c, t) => {
    ground(c)
    const T = PLANT_ACT_SEC[a] + 0.8
    const u = Math.min(t % T, PLANT_ACT_SEC[a])
    const stage: PlantStage = a === 'bloom' ? 7 : 6
    const p = plantActPose(a, u)
    let cells = plantCells(stage, 'ok', p.mood, p.blink)
    if (p.bloomN !== undefined) cells = plantBloomCells(cells, p.bloomN)
    drawPlant(c, cells, W / 2, H - 22, CELL, { sway: p.sway, lift: p.lift, sy: p.sy, t: u })
    drawPlantAct(c, a, u, W / 2, H - 22, CELL, plantTop(cells))
  }),
)

// E. 둘이 같이
const gE = section('E. 둘이 같이 (덤)', '클라드와 화분이를 같이 넣었을 때 가끔 나오는 장면.')
card(gE, 'E1', '클라드가 화분이에게 물 주기', (c, t) => {
  ground(c)
  const u = t % 3.6
  const { pose } = clawdMovePose('water', Math.min(u, 3))
  drawClawd(c, 44, H - 22, 4, pose, 1)
  const p = plantActPose('water', Math.min(u, 3))
  const cells = plantCells(5, 'ok', p.mood, p.blink)
  drawPlant(c, cells, 118, H - 22, 3, { sway: p.sway, lift: p.lift, sy: p.sy })
})
card(gE, 'E2', '화분이 옆에서 책 읽기', (c, t) => {
  ground(c)
  const { pose } = clawdMovePose('read', t % 4.8)
  drawClawd(c, 50, H - 22, 4, pose, 1)
  const p = plantActPose('groove', t % 3.2)
  const cells = plantCells(6, 'ok', 'smile', (t % 3) < 0.1)
  drawPlant(c, cells, 120, H - 22, 3, { sway: Math.sin(t * 1.3) * 0.5 })
  void p
})
card(gE, 'E3', '음악 들으며 같이 까딱', (c, t) => {
  ground(c)
  const { pose, lift } = clawdMovePose('sing', t % 2.4)
  drawClawd(c, 48, H - 22 - lift * 40, 4, { ...pose, extra: 'headphones' }, 1)
  const u = t % 3.2
  const p = plantActPose('groove', u)
  const cells = plantCells(6, 'ok', p.mood, p.blink)
  drawPlant(c, cells, 120, H - 22, 3, { sway: p.sway, lift: p.lift, sy: p.sy })
  drawPlantAct(c, 'groove', u, 120, H - 22, 3, plantTop(cells))
})

const t0 = performance.now()
function frame(now: number) {
  const t = (now - t0) / 1000
  for (const it of items) {
    it.c.clearRect(0, 0, W, H)
    it.draw(it.c, t, W, H)
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
