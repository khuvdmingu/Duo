/*
 * 픽셀 모션 도구 모음 (12/12): 캐릭터가 달라도 같이 쓰는 박자 · 눌림 · 작은 효과 그림.
 * Clawd(clawdMoves.ts) · 화분이(plantMore.ts)가 여기서 꺼내 쓴다. 새 캐릭터를 만들 때도 여기서 시작한다
 * (방법은 docs/char-motion-kit.md).
 *
 * 생각의 틀 — 몸짓 하나는 세 겹이다:
 *   1) 박자 (이 파일): 언제 움츠리고, 언제 멈추고, 얼마나 지나쳤다 돌아오나 → 캐릭터와 상관없는 숫자
 *   2) 자세 (ClawdPose · PlantPose): 그 숫자를 몸에 옮긴 것 (늘이기 sy · 기울기 lean · 팔 · 눈 · 소품)
 *   3) 몸 그리기 (clawdBody · mushroomBody · plantCells …): 자세를 칸으로. 소품 자리는 자리표(Anchors)로 맞춘다
 * 새 캐릭터는 3)과 자리표만 만들면 1)·2)에 든 몸짓을 그대로 쓴다.
 *
 * 픽셀 모션 원칙 (12/12 조사):
 *   - 박자를 고르게 두지 않는다. 예비 동작은 짧게(60~80ms), 부딪힌 순간·꼭대기는 잠깐 멈춘다(120~200ms)
 *   - 뛰기 전엔 낮고 넓게, 뜰 땐 길쭉하게, 착지하면 눌리며 먼지 (14칸 키에 1~2칸이면 충분)
 *   - 장난스러운 움직임은 끝에서 10~20% 지나쳤다 돌아온다
 *   - 소품·효과는 12fps 쯤으로 끊어 움직인다. 몸에 딸린 것(모자)은 한 박자 늦게 따라온다
 *   - 칸을 못 옮길 만큼 작은 움직임은 색으로 (숨 = 윗줄을 한 톤 밝게)
 */

/** 칸 칠하기: (칸, 줄, 너비, 높이, 색, 층, 기울임 기준 줄). 층 z 는 clawd.ts 의 Cell 설명 참고 */
export type Put = (c: number, r: number, w: number, h: number, color: string, z?: number, sr?: number) => void

/**
 * 자리표: 캐릭터마다 소품을 어디에 둘지 (Clawd 자리에서 얼마나 옮기나).
 *   blush = [왼 칸, 오른 칸, 줄, 너비] · tear = [왼 칸, 오른 칸, 줄] (감은 눈 바깥 끝 아래)
 *   hand = 앞손에 든 것을 옮길 [칸, 줄] · head = 머리 꼭대기가 Clawd 보다 아래인 줄 수 (머리 위 소품)
 *   eye = 눈 윗줄 (까꿍할 때 눈만 땅 위로 나오게)
 * 앞에 놓는 물건(눈사람·책 탑·칠판)은 hand 의 칸만큼 같이 당겨진다.
 */
export type Anchors = { blush: [number, number, number, number]; tear: [number, number, number]; hand: [number, number]; head: number; eye: number }

/* ---------- 박자 ---------- */

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
/** 천천히 시작해 천천히 멈춤 */
export const ease = (x: number) => x * x * (3 - 2 * x)
/** a~b 구간의 진행 0~1 (구간 밖은 0 또는 1 — 멈춤을 만들 때 쓴다) */
export const seg = (u: number, a: number, b: number) => clamp01((u - a) / (b - a))
/** 지나쳤다 돌아오기 (s 가 클수록 더 넘어간다: 1.2 ≈ 6% · 1.9 ≈ 12% · 2.4 ≈ 17%) */
export const back = (x: number, s = 1.9) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2)
/** 뚝뚝 끊기는 박자 (기본 12fps) */
export const q = (t: number, fps = 12) => Math.floor(t * fps) / fps
/**
 * 폴짝 한 번 (k = 0~1): 움츠림 → 길쭉하게 뜸 → 꼭대기에서 잠깐 → 착지 눌림 + 먼지 → 살짝 튀어 제자리.
 * lift 는 무대 단위 (0.075 = Clawd 한 칸), sy · sx 는 세로 · 가로 배율, dust 는 착지 먼지 진행(0~1)
 */
export function hop(k: number, h = 0.2): { lift: number; sy: number; sx: number; dust?: number } {
  if (k < 0.16) {
    const a = ease(k / 0.16)
    return { lift: 0, sy: 1 - 0.12 * a, sx: 1 + 0.07 * a }
  }
  if (k < 0.74) {
    const a = (k - 0.16) / 0.58
    // 꼭대기 근처를 평평하게 눌러 잠깐 머무는 느낌
    return { lift: Math.pow(Math.sin(a * Math.PI), 0.7) * h, sy: a < 0.25 ? 1.1 : a > 0.8 ? 1.05 : 1, sx: a < 0.25 ? 0.95 : 1 }
  }
  if (k < 0.86) {
    const a = (k - 0.74) / 0.12
    return { lift: 0, sy: 0.86 + 0.05 * a, sx: 1.08 - 0.03 * a, dust: a }
  }
  const a = (k - 0.86) / 0.14
  return { lift: 0, sy: 0.91 + 0.09 * back(a), sx: 1.05 - 0.05 * a }
}

/* ---------- 작은 효과 그림 (어느 캐릭터든 put 만 넘기면 된다) ---------- */

export const FX_WHITE = '#fff8ea'
export const FX_YELLOW = '#FFD66B'
export const FX_DUST = 'rgba(255,248,234,0.75)'

/** 속 빈 동그라미 3×3 (비눗방울·딸꾹) */
export function ring(put: Put, c: number, r: number, color: string) {
  put(c + 1, r, 1, 1, color)
  put(c, r + 1, 1, 1, color)
  put(c + 2, r + 1, 1, 1, color)
  put(c + 1, r + 2, 1, 1, color)
}
/** 톡 터진 자국: 네 귀퉁이 점 */
export function pop(put: Put, c: number, r: number, color: string) {
  put(c, r, 1, 1, color)
  put(c + 2, r, 1, 1, color)
  put(c, r + 2, 1, 1, color)
  put(c + 2, r + 2, 1, 1, color)
}
/** 꽉 찬 동그라미. 반지름을 n + 0.5 로 맞추면 칸으로도 둥글다 (3·5·5·5·3, 3·5·7·7·7·5·3) */
export function disc(put: Put, cx: number, cy: number, r0: number, color: string) {
  const r = Math.max(0.5, Math.round(r0 - 0.5) + 0.5)
  for (let y = Math.ceil(cy - r); y <= Math.floor(cy + r); y++) {
    const half = Math.sqrt(Math.max(0, r * r - (y - cy) * (y - cy)))
    const x0 = Math.ceil(cx - half)
    const x1 = Math.floor(cx + half)
    if (x1 >= x0) put(x0, y, x1 - x0 + 1, 1, color)
  }
}
/** 하트 3×3 */
export function heart(put: Put, c: number, r: number, color: string) {
  put(c, r, 1, 1, color)
  put(c + 2, r, 1, 1, color)
  put(c, r + 1, 3, 1, color)
  put(c + 1, r + 2, 1, 1, color)
}
/** 반짝 별 두 장면: k < 0.5 = 십자(가운데 흰색), 그 뒤 = 멀어진 네 점. 부딪힌 자리 표시로도 쓴다 */
export function twinkle(put: Put, c: number, r: number, k: number, color = FX_YELLOW) {
  if (k < 0 || k >= 1) return
  const d = k < 0.5 ? 1 : 2
  if (k < 0.5) put(c, r, 1, 1, FX_WHITE)
  put(c - d, r, 1, 1, color)
  put(c + d, r, 1, 1, color)
  put(c, r - d, 1, 1, color)
  put(c, r + d, 1, 1, color)
}
/**
 * 착지 먼지 세 장면 (k = 0~1): 발 옆 → 퍼짐 → 흩어짐.
 * left · right = 몸 양 끝 칸, ground = 발이 닿는 줄 (Clawd = 1 · 16 · 9)
 */
export function dustPuff(put: Put, k: number, left = 1, right = 16, ground = 9) {
  if (k < 0 || k >= 1) return
  if (k < 0.34) {
    put(left, ground, 2, 1, FX_DUST)
    put(right - 1, ground, 2, 1, FX_DUST)
  } else if (k < 0.67) {
    put(left - 2, ground, 2, 1, FX_DUST)
    put(left - 1, ground - 1, 1, 1, FX_DUST)
    put(right + 1, ground, 2, 1, FX_DUST)
    put(right + 1, ground - 1, 1, 1, FX_DUST)
  } else {
    put(left - 3, ground - 1, 1, 1, FX_DUST)
    put(left - 2, ground - 2, 1, 1, FX_DUST)
    put(right + 3, ground - 1, 1, 1, FX_DUST)
    put(right + 2, ground - 2, 1, 1, FX_DUST)
  }
}
/**
 * 글자 무늬 (# = 칠함). 캐릭터가 왼쪽을 보면 칸이 통째로 뒤집히니, face = -1 이면 미리 뒤집어 둔다 (거울 글자 막기)
 */
export function pat(put: Put, rows: string[], c: number, r: number, color: string, face: 1 | -1 = 1) {
  rows.forEach((row, y) => {
    const line = face === 1 ? row : [...row].reverse().join('')
    for (let x = 0; x < line.length; x++) if (line[x] === '#') put(c + x, r + y, 1, 1, color)
  })
}
/** 3×5 글자 (칠판 · 숫자 세기 · 화분이 「단어가 열려요」) */
export const FONT: Record<string, string[]> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['##.', '..#', '.#.', '#..', '###'],
  '3': ['##.', '..#', '.#.', '..#', '##.'],
}
