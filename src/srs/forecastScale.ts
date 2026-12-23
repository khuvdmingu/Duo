/*
 * 「하루 시간을 바꾸면」 눈금 (12/23): 목표 예상을 하루 공부 시간 몇 가지로 더 굴려 두고, 그 사이는 곧은 선으로 이어 읽는다.
 * 노모그램(계산 도표)의 양쪽 눈금처럼 한 줄의 위쪽은 하루 분, 아래쪽은 달성률이라 어느 쪽에서든 읽는다
 * (45분이면 몇 %, 80% 면 몇 분). 손으로 긋던 읽는 선은 끌어 움직이는 손잡이가 대신한다.
 * - 점: 0분(공부를 안 하면) · 고른 간격 몇 개 · 요즘 하루 평균(「이대로면」과 같은 값) · 하루 몫을 다 하는 시간(그 뒤로는 안 오른다).
 * - 시간이 늘면 달성률은 줄지 않는다고 본다. 모의 실험의 잔 흔들림(0.1%p 쯤)은 눌러 편다. 「이대로면」·「다 하면」 두 값은 화면 글과 같게 둔다.
 * 굴리는 일은 forecast.ts 의 minuteScale, 여기는 계산만 (화면: features/stats/MinuteScale.tsx).
 */

/** 눈금 위의 한 점: 하루 min 분씩 하면 목표 날짜에 목표 단어의 pct 를 안다 */
export interface ScalePoint {
  min: number
  pct: number
  /** 목표 날짜까지 새로 배우는 단어 */
  newWords: number
  /** 목표 날짜에 밀린 복습 */
  backlog: number
}

/** 더 굴려 볼 하루 분: 0분부터 capMin 앞까지 고른 간격 (5분 단위, 여섯 칸쯤). capMin 은 부르는 쪽이 따로 넣는다 */
export function scaleGrid(capMin: number, cells = 6): number[] {
  const step = Math.max(5, Math.ceil(capMin / cells / 5) * 5)
  const out: number[] = []
  for (let m = 0; m <= capMin - step / 2; m += step) out.push(m)
  return out
}

/**
 * 분 차례로 놓고 줄지 않게 편다. fixed 점(화면 글에 이미 쓴 값)은 건드리지 않고, 그 왼쪽 점이 더 높으면 눌러 내린다.
 * fixed 끼리 어긋나면(시간이 남아도는 쪽의 잔 흔들림) 낮은 쪽에 맞춘다
 */
export function monotone(raw: (ScalePoint & { fixed?: boolean })[]): ScalePoint[] {
  const pts = [...raw].sort((a, b) => a.min - b.min)
  const ub: number[] = []
  let u = Infinity
  for (let i = pts.length - 1; i >= 0; i--) {
    if (pts[i].fixed) u = Math.min(u, pts[i].pct)
    ub[i] = u
  }
  let prev = -Infinity
  return pts.map((p, i) => {
    const pct = Math.max(prev, Math.min(p.pct, ub[i]))
    prev = pct
    return { min: p.min, pct, newWords: p.newWords, backlog: p.backlog }
  })
}

/** 눈금에서 읽기: 하루 min 분이면 (점 사이는 곧은 선, 눈금 밖은 끝 값) */
export function scaleAt(scale: ScalePoint[], min: number): ScalePoint {
  const first = scale[0]
  const last = scale[scale.length - 1]
  if (min <= first.min) return { ...first, min }
  if (min >= last.min) return { ...last, min }
  const i = scale.findIndex((p) => p.min >= min)
  const a = scale[i - 1]
  const b = scale[i]
  const t = (min - a.min) / (b.min - a.min)
  const mix = (x: number, y: number) => x + (y - x) * t
  return { min, pct: mix(a.pct, b.pct), newWords: Math.round(mix(a.newWords, b.newWords)), backlog: Math.round(mix(a.backlog, b.backlog)) }
}

/** 거꾸로 읽기: 달성률 pct 에 처음 닿는 하루 분 (소수, 닿지 못하면 null) */
export function minutesFor(scale: ScalePoint[], pct: number): number | null {
  if (!scale.length) return null
  if (scale[0].pct >= pct) return scale[0].min
  for (let i = 1; i < scale.length; i++) {
    const a = scale[i - 1]
    const b = scale[i]
    if (b.pct >= pct) return a.min + ((pct - a.pct) / (b.pct - a.pct)) * (b.min - a.min)
  }
  return null
}

/** 목표에 닿았나: 화면에 반올림해 적은 % 가 목표와 같으면 닿은 것으로 친다 (12/24 QA R2·X3: 79.6% 를 「80%」로 적고 못 닿았다고 했다) */
export const reached = (pct: number, goal: number) => pct >= goal - 0.005

/** 화면에 쓰는 「하루 N분부터」: 분 단위로 올림 */
export function goalMinutes(scale: ScalePoint[], pct: number): number | null {
  const m = minutesFor(scale, pct)
  return m === null ? null : Math.ceil(m - 1e-9)
}

/** 눈금 자리 (0 = 왼쪽 끝, 1 = 오른쪽 끝) */
export function xOf(scale: ScalePoint[], min: number): number {
  const lo = scale[0].min
  const span = scale[scale.length - 1].min - lo
  return span > 0 ? Math.min(1, Math.max(0, (min - lo) / span)) : 0
}

/**
 * 고른 간격 눈금: 0부터 둥근 값과 끝 값. 간격은 units 가운데 여섯 칸을 넘지 않는 가장 작은 것 (없으면 가장 큰 것의 두 배).
 * 글 자리 간격(gap = 눈금 길이에 대한 비율)이 넓으면 칸 수를 그만큼 줄인다 (gap 0.21 이면 네 칸). 끝 값에 너무 붙는 것은 뺀다.
 * 날 쪽 눈금(recallScale.ts)도 같이 쓴다
 */
export function evenTicks(hi: number, units: number[], gap = 0.16): number[] {
  if (hi <= 0) return [0]
  const cells = Math.max(2, Math.min(6, Math.floor(1 / gap + 1e-9)))
  const unit = units.find((x) => hi / x <= cells) ?? units[units.length - 1] * 2
  const out: number[] = []
  for (let m = 0; m < hi; m += unit) if ((hi - m) / hi >= gap) out.push(m)
  out.push(hi)
  return out
}

/** 시간 쪽 눈금: 0분부터 고른 간격의 둥근 분과 끝 값 */
export function minTicks(hiMin: number, gap = 0.16): number[] {
  return evenTicks(hiMin, [5, 10, 15, 20, 30, 60, 120], gap)
}

/**
 * 달성률 쪽 눈금: 양 끝 값(공부를 안 할 때 · 가장 높을 때)과 그 사이 둥근 값이 놓일 자리.
 * 달성률은 시간에 고르게 오르지 않으므로 자리가 고르지 않다 (끝으로 갈수록 촘촘해져 서로 붙는 것은 뺀다)
 */
export function pctTicks(scale: ScalePoint[], gap = 0.16): { pct: number; x: number }[] {
  if (scale.length < 2) return []
  const lo = scale[0]
  const top = scale[scale.length - 1].pct
  const topX = xOf(scale, scale.find((p) => p.pct >= top)!.min)
  const out = [{ pct: lo.pct, x: 0 }]
  // 끝 값이 왼쪽 끝에 붙으면 하나만 적는다. 줄 대부분의 높이인 끝 값을 남긴다 (12/24 QA R7: 왼쪽 값만 남아 「36%」로 읽혔다)
  if (topX < gap) return [{ pct: top, x: topX }]
  const range = (top - lo.pct) * 100
  const unit = range >= 30 ? 10 : range >= 12 ? 5 : range >= 5 ? 2 : 1
  for (let v = (Math.floor(lo.pct * 100 / unit + 1e-9) + 1) * unit; v < top * 100 - 1e-9; v += unit) {
    const m = minutesFor(scale, v / 100)
    if (m === null) break
    const x = xOf(scale, m)
    if (x - out[out.length - 1].x >= gap && topX - x >= gap) out.push({ pct: v / 100, x })
  }
  out.push({ pct: top, x: topX })
  return out
}
