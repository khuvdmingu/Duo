// 캐릭터 시안 미리보기 (12/8): npm run dev 뒤 /dev/chars.html — 앱 그림 코드를 그대로 쓴다
import { CLAWD_MOVES, CLAWD_MOVE_NAME, CLAWD_OUTFIT_NAME, clawdMovePose, drawClawd, type ClawdMove, type ClawdOutfit, type PixelKind } from '@/components/clawd'
import { CLAWD_SKIN_NAME, type ClawdSkin } from '@/components/clawdLooks'
import { CLAWD_MOVES2 } from '@/components/clawdMoves'
import { PLANT_ACT_NAME2, PLANT_DECO_NAME, PLANT_KIND_NAME, POT_GLAZE_NAME, POT_SHAPE_NAME, type PlantDeco, type PlantKind, type PotGlaze, type PotShape } from '@/components/plantMore'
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
const items: { draw: Draw; c: CanvasRenderingContext2D; w: number; h: number }[] = []
/** ?still=1 이면 움직이지 않고 몸짓마다 잘 보이는 한 장면에 멈춘다 (스크린샷·겹침 확인용) */
const STILL = new URLSearchParams(location.search).has('still')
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
  items.push({ draw, c, w: W, h: H })
}
/** 한 줄을 다 쓰는 넓은 그림 (친구·옷 나란히 보기) */
function wide(g: HTMLElement, code: string, name: string, w: number, h: number, draw: Draw) {
  const fig = document.createElement('figure')
  fig.style.gridColumn = '1 / -1'
  const cv = document.createElement('canvas')
  cv.style.maxWidth = `${w}px`
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  cv.width = w * dpr
  cv.height = h * dpr
  const c = cv.getContext('2d')!
  c.scale(dpr, dpr)
  c.imageSmoothingEnabled = false
  const cap = document.createElement('figcaption')
  cap.innerHTML = `<b>${code}</b>${name}`
  fig.append(cv, cap)
  g.appendChild(fig)
  items.push({ draw, c, w, h })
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

// F. 12/11 새 몸짓 8가지를 친구들도 (소품 자리가 몸에 맞는지)
const NEW_1211: ClawdMove[] = ['blush', 'tilt', 'greet', 'sparkle', 'confetti', 'sniff', 'idea', 'snack']
/** 멈춘 장면에서 보여 줄 때(초): 물음표·전구·쿠키 한 입 등이 잘 보이는 순간 */
const KEY_T: Partial<Record<ClawdMove, number>> = { blush: 0.4, tilt: 1.2, greet: 0.9, sparkle: 0.5, confetti: 1.0, sniff: 1.0, idea: 1.6, snack: 1.3 }
const KINDS: { kind: PixelKind; name: string }[] = [
  { kind: 'clawd', name: 'Clawd' },
  { kind: 'mushroom', name: '버섯이' },
  { kind: 'hermit', name: '꽃게' },
  { kind: 'bookworm', name: '책벌레' },
  { kind: 'cactus', name: '선인장' },
  { kind: 'worm', name: '자벌레' },
  { kind: 'snowman', name: '눈사람' },
  { kind: 'penguin', name: '펭귄' },
  { kind: 'reindeer', name: '순록' },
  { kind: 'chick', name: '병아리' },
  { kind: 'octopus', name: '문어' },
  { kind: 'pumpkin', name: '호박이' },
]
const SLOT = 112
const moveT = (m: ClawdMove, t: number) => (STILL ? (KEY_T[m] ?? 0) : Math.min(t % (CLAWD_MOVES[m] + 0.6), CLAWD_MOVES[m]))
const baseline = (c: CanvasRenderingContext2D, w: number, y: number) => {
  c.fillStyle = '#232842'
  c.fillRect(0, y, w, 4)
}
const gF = section('F. 12/11 새 몸짓 · 친구들', 'ClaudeDesk 에서 옮긴 8가지. 친구들도 같은 몸짓을 하니 볼터치·눈물·쿠키·물음표 자리가 몸에 맞는지 봐요. (?still=1 로 열면 멈춘 장면)')
NEW_1211.forEach((m, i) =>
  wide(gF, `F${i + 1}`, `${CLAWD_MOVE_NAME[m]} — ${KINDS.map((k) => k.name).join(' · ')}`, SLOT * KINDS.length, 140, (c, t, w) => {
    baseline(c, w, 118)
    KINDS.forEach(({ kind }, j) => {
      const { pose, lift } = clawdMovePose(m, moveT(m, t), 0)
      drawClawd(c, SLOT * j + SLOT / 2, 118 - lift * 40, 4, pose, 1, kind)
    })
  }),
)

// G. 머리 위 소품 × 꾸미기 (12월은 산타 모자가 자동이라 꼭 확인)
const HATS: (ClawdOutfit | undefined)[] = [undefined, 'grad', 'santa', 'beanie', 'sprout', 'crown', 'bow', 'glasses']
const HAT_SLOT = 100
const gG = section('G. 물음표·전구 × 꾸미기', '모자와 닿으면 물음표는 뒤쪽·옆으로 비키고, 전구는 위로 올라가요. 왼쪽을 볼 때 물음표가 거울 글자가 되지 않는지도 봐요.')
const hatStrip = (code: string, name: string, m: ClawdMove, at: number, face: 1 | -1) =>
  wide(gG, code, `${name} — 없음 · ${HATS.slice(1).map((o) => CLAWD_OUTFIT_NAME[o!]).join(' · ')}`, HAT_SLOT * HATS.length, 160, (c, t, w) => {
    baseline(c, w, 136)
    HATS.forEach((o, j) => {
      const tt = STILL ? at : Math.min(t % (CLAWD_MOVES[m] + 0.6), CLAWD_MOVES[m])
      const { pose, lift } = clawdMovePose(m, tt, 0)
      drawClawd(c, HAT_SLOT * j + HAT_SLOT / 2, 136 - lift * 40, 4, { ...pose, outfit: o }, face)
    })
  })
hatStrip('G1', '갸우뚱 (오른쪽 보기)', 'tilt', 1.2, 1)
hatStrip('G2', '갸우뚱 (왼쪽 보기)', 'tilt', 1.2, -1)
hatStrip('G3', '번뜩 — 생각 점', 'idea', 0.62, 1)
hatStrip('G4', '번뜩 — 전구', 'idea', 1.6, 1)
hatStrip('G5', '빵빠레', 'confetti', 1.0, 1)

/* ---------- 12/12: 입체 모습 · 색과 무늬 · 새 몸짓 46 · 화분이 나무 · 화분 · 장식 · 새 몸짓 ---------- */
const flat = idle
const gH = section('H. 입체 모습 (12/12)', '설정 → 꾸미기 → 모습에서 켜요. 클라드와 친구들은 뒤쪽 옆면, 화분이는 오른쪽 옆면이 보여요.')
card(gH, 'H1', '평면 (지금)', (c, t) => {
  ground(c)
  const { pose, lift } = flat(t)
  drawClawd(c, W / 2, H - 22 - lift * P * 10, P, pose, 1)
})
;([1, -1] as const).forEach((face, i) =>
  card(gH, `H${i + 2}`, `입체 · ${face === 1 ? '오른쪽' : '왼쪽'} 보기`, (c, t) => {
    ground(c)
    const { pose, lift } = flat(t)
    drawClawd(c, W / 2, H - 22 - lift * P * 10, P, { ...pose, depth: 2 }, face)
  }),
)
KINDS.slice(1).forEach(({ kind, name }, i) =>
  card(gH, `H${i + 4}`, `입체 · ${name}`, (c, t) => {
    ground(c)
    const { pose, lift } = flat(t)
    drawClawd(c, W / 2, H - 22 - lift * P * 10, P, { ...pose, depth: 2 }, 1, kind)
  }),
)
card(gH, 'H9', '입체 · 화분이', (c, t) => plantIdle(c, t, 6, { depth: true }))

const gI = section('I. 클라드 색과 무늬 (12/12)', '설정 → 꾸미기 → 클라드 색과 무늬. 황금·밤하늘은 반짝여요.')
;(Object.keys(CLAWD_SKIN_NAME) as ClawdSkin[]).forEach((sk, i) =>
  card(gI, `I${i + 1}`, CLAWD_SKIN_NAME[sk], (c, t) => {
    ground(c)
    const { pose, lift } = flat(t)
    drawClawd(c, W / 2, H - 22 - lift * P * 10, P, { ...pose, skin: sk, skinT: t }, 1)
  }),
)

const NEW_1212 = Object.keys(CLAWD_MOVES2) as ClawdMove[]
const gJ = section('J. 클라드 새 몸짓 46가지 (12/12)', '주제: 공부 · 기쁨·응원 · 놀이 · 운동·쉼 · 시무룩 · 계절. 주소 끝에 ?kind=mushroom 처럼 붙이면 친구가 같은 몸짓을 해요 (hermit · bookworm · cactus · worm), ?depth=1 이면 입체로.')
const Q = new URLSearchParams(location.search)
const J_KIND = (Q.get('kind') ?? 'clawd') as PixelKind
const J_DEPTH = Q.has('depth') ? 2 : 0
NEW_1212.forEach((m, i) =>
  card(gJ, `J${i + 1}`, CLAWD_MOVE_NAME[m]!, (c, t) => {
    ground(c)
    const T = CLAWD_MOVES[m] + 0.6
    const { pose, lift } = clawdMovePose(m, STILL ? CLAWD_MOVES[m] * 0.55 : Math.min(t % T, CLAWD_MOVES[m]))
    drawClawd(c, W / 2 - 22, H - 22 - lift * 4 * (1 / 0.075), 4, { ...pose, depth: J_DEPTH }, 1, J_KIND)
  }),
)

const gK = section('K. 화분이 나무 종류 (12/12)', '첫 가지가 날 때부터 종류마다 다르게 자라요. 왼쪽부터 첫 가지 · 가지 뻗기 · 잎 차오름 · 풍성한 나무 · 꽃 핀 나무.')
;(Object.keys(PLANT_KIND_NAME) as PlantKind[]).forEach((k, i) =>
  wide(gK, `K${i + 1}`, PLANT_KIND_NAME[k], 5 * 130, 190, (c, t, w) => {
    baseline(c, w, 168)
    ;([3, 4, 5, 6, 7] as PlantStage[]).forEach((st, j) => {
      const cells = plantCells(st, 'ok', st >= 6 ? 'grin' : 'smile', (t % 3.2) < 0.12, { kind: k })
      drawPlant(c, cells, 130 * j + 65, 168, 5, { ...plantMotion('smile', t + j), t })
    })
  }),
)

const gL = section('L. 화분 모양 · 색 · 유약 무늬 · 장식 (12/12)', '장식 「달마다」는 12월 꼬마전구와 별, 1~2월 목도리, 3~5월 작은 새, 6~8월 달팽이, 9~11월 곁 버섯.')
n = 0
;(Object.keys(POT_SHAPE_NAME) as PotShape[]).forEach((sh) => card(gL, `L${++n}`, `모양 · ${POT_SHAPE_NAME[sh]}`, (c, t) => plantIdle(c, t, 5, { shape: sh })))
;(['lavender', 'lemon', 'navy', 'rose'] as PlantPot[]).forEach((p) => card(gL, `L${++n}`, `색 · ${PLANT_POT_NAME[p]}`, (c, t) => plantIdle(c, t, 5, { pot: p })))
;(Object.keys(POT_GLAZE_NAME) as PotGlaze[]).slice(1).forEach((gz) => card(gL, `L${++n}`, `무늬 · ${POT_GLAZE_NAME[gz]}`, (c, t) => plantIdle(c, t, 5, { glaze: gz, pot: gz === 'drip' ? 'navy' : 'terra' })))
;(Object.keys(PLANT_DECO_NAME) as PlantDeco[]).forEach((d) => card(gL, `L${++n}`, `장식 · ${PLANT_DECO_NAME[d]}`, (c, t) => plantIdle(c, t, 6, { deco: [d], tick: Math.floor(t * 2) % 2 })))
card(gL, `L${++n}`, '전나무 + 전구 + 별 + 겨울 눈', (c, t) => plantIdle(c, t, 6, { kind: 'pine', deco: ['lights', 'star'], season: 'winter', tick: Math.floor(t * 2) % 2 }))

const gM = section('M. 화분이 새 몸짓 25가지 (12/12)', '날씨(비·눈·바람) · 손님(새·꿀벌·무당벌레·다람쥐) · 반응(하트·만세·깜짝·부끄) · 공부(단어가 열려요·쑥쑥).')
;(Object.keys(PLANT_ACT_NAME2) as PlantAct[]).forEach((a, i) =>
  card(gM, `M${i + 1}`, PLANT_ACT_NAME[a], (c, t) => {
    ground(c)
    const T = PLANT_ACT_SEC[a] + 0.8
    const u = Math.min(t % T, PLANT_ACT_SEC[a])
    const p = plantActPose(a, u)
    const look: PlantLook = a === 'fruit' ? { kind: 'citrus' } : a === 'petalfall' ? { kind: 'cherry' } : a === 'leaffall' ? { season: 'autumn' } : {}
    const cells = plantCells(a === 'fruit' || a === 'letters' || a === 'petalfall' ? 7 : 6, 'ok', p.mood, p.blink, { ...look, face: p.face })
    drawPlant(c, cells, W / 2, H - 22, 4, { sway: p.sway, lift: p.lift, sy: p.sy, dx: p.dx, sx: p.sx, t: u })
    drawPlantAct(c, a, u, W / 2, H - 22, 4, plantTop(cells))
  }),
)

const t0 = performance.now()
function frame(now: number) {
  const t = (now - t0) / 1000
  for (const it of items) {
    it.c.clearRect(0, 0, it.w, it.h)
    it.draw(it.c, t, it.w, it.h)
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
