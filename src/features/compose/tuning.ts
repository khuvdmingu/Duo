/*
 * 문장 만들기 상수 (12/11, docs/handoff/sentence-make.md 9장). 모두 「정함」 값이다.
 * 폰 기록이 2주쯤 쌓이면 리포트 숫자(학습 리포트의 문장 만들기 문단)를 보고 다시 맞춘다.
 */

/** 한 판 문항 수 · 그중 L0 덩어리 수 · 다시 내기 최대 수 (7.5, 7.4) */
export const ROUND_SIZE = 8
export const ROUND_COLLOC = 2
export const ROUND_RETRY_MAX = 2
/** 단이 막 올랐을 때 한 단 아래로 낼 문항 수 (7.5) */
export const ROUND_STEP_DOWN = 2
/** 이 수보다 배운 단어가 적으면 판을 만들지 않는다 (7.5) */
export const MIN_LEARNED = 30

/** 함정 수: L0 은 1~2, L3 은 2 (3.5) */
export const TRAPS_L0 = 2
export const TRAPS_L3 = 2
/** L1 에서 놓을 뒤쪽 조각 수 (3.2): 문장이 이 길이 이상이면 5, 아니면 4 */
export const L1_TAIL_LONG_AT = 9
/** L4 고르기 칸 수 (3.6): 기본 2, 문장이 길면 3. 한 문항에 같은 지점은 둘까지 */
export const L4_PICKS = 2
export const L4_PICKS_LONG = 3
export const L4_LONG_AT = 10
export const L4_SAME_GP_MAX = 2

/** 약점 모델 (6.1): 반감기(일) · 사전 분포 Beta(1 + err, 2 + ok) · 다시 내기 문항 무게 */
export const HALF_LIFE_DAYS = 30
export const PRIOR_ERR = 1
export const PRIOR_OK = 2
export const RETRY_WEIGHT = 0.5

/** 단 오르내리기 (6.2) */
export const UP_N = 12
export const UP_AVG = 0.85
export const DOWN_N = 8
export const DOWN_AVG = 0.55
export const START_LV = 2
/** 첫 판에서 이만큼 넘게 맞히면 바로 한 단 (8개 중 7개 넘게 = 8개) */
export const FIRST_ROUND_JUMP = 7
/** 느림 기준(ms): 조각 꼴 = 4초 + 조각마다 2.5초, L4 = 15초 + 칸마다 5초, L5 = 60초 */
export const SLOW_CHIP_BASE = 4000
export const SLOW_CHIP_EACH = 2500
export const SLOW_L4_BASE = 15000
export const SLOW_L4_EACH = 5000
export const SLOW_L5 = 60000
/** 단마다 들고 있는 걸린 시간 수 (6.3) */
export const PACE_N = 40
/** 기록이 없을 때 한 문항 어림(초) — 3.2 표 */
export const PACE_GUESS_SEC = [8, 12, 18, 22, 25, 50]

/** 틀린 문장 상자 간격(일) (7.4) */
export const BOX_DAYS = [1, 3, 7, 21]

/** 최근 낸 문장 수 (7.1) · 기록 줄 수 (9장) */
export const SEEN_MAX = 80
export const LOG_MAX = 5000

/** 후보 문장 (7.1): 단마다 길이 띠(낱말 수), 후보가 이보다 적으면 위아래로 두 낱말씩 넓힘 */
export const LEN_BAND: Record<number, [number, number]> = { 1: [6, 9], 2: [6, 9], 3: [8, 12], 4: [8, 12], 5: [6, 10] }
export const LEN_WIDEN_BELOW = 20
export const LEN_WIDEN = 2
/** 모르는 말: 알 확률 문턱 · 단마다 허용 수 (L5 는 0) */
export const KNOW_MIN = 0.85
export const UNKNOWN_MAX: Record<number, number> = { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 0 }
/** 뜻 카드 안정도가 이 이상인 단어의 문장만 (session.ts UNLOCK_STABILITY 와 같은 값) */
export const MIN_STABILITY = 4

/** 문장 점수 무게 (7.3) */
export const W_NEED_MAX = 1.2
export const W_NEED_MEAN = 0.6
export const W_DUE_FIT = 0.8
export const W_LEARNED_IN = 0.5
export const W_GOAL_WORD = 0.3
export const W_UNKNOWN = 1.0
export const W_JITTER = 0.3
/** dueFit 의 맞출 기억률 (빈칸 카드 목표 기억률) · 카드가 없을 때 값 */
export const DUE_FIT_R = 0.8
export const DUE_FIT_NONE = 0.3
/** 한 판에 같은 의미 묶음 최대 수 */
export const SAME_SEM_MAX = 2

/** 하루 권하는 판 수 (결정 ①: 복습 뒤 하루 한 판, 넘어도 막지는 않음) */
export const DAILY_ROUNDS = 1

/*
 * 연습 꼴 둘 (12/12, docs/handoff/sentence-plus.md): 듣고 쓰기(dict) · 틀린 곳 고치기(fix).
 * 단(L0~L5) · 틀린 문장 상자 · 하루 판 수와는 따로 돈다. 모두 「정함」 값.
 */
/** 한 판 문항 수 */
export const DICT_SIZE = 6
export const FIX_SIZE = 8
/** 듣고 쓰기 문장 길이 띠(낱말 수) · 처음 띠 */
export const DICT_BANDS: [number, number][] = [[4, 6], [6, 8], [8, 11], [10, 14]]
export const DICT_START_BAND = 1
/** 띠 오르내리기: 최근 6개 평균 0.85 이상이면 한 띠 길게, 최근 4개 평균 0.5 밑이면 한 띠 짧게 */
export const DICT_UP_N = 6
export const DICT_UP_AVG = 0.85
export const DICT_DOWN_N = 4
export const DICT_DOWN_AVG = 0.5
/** 듣고 쓰기 읽는 빠르기: 보통 · 천천히 (speaker.speak 의 눈금, 0.9 가 보통) */
export const DICT_RATE = 0.9
export const DICT_RATE_SLOW = 0.68
/** 고치기: 문장 길이 · 한 판에 같은 지점 최대 수 · 약점 모델에 넣는 무게 · a/an 문항을 고를 무게 */
export const FIX_LEN: [number, number] = [5, 12]
export const FIX_SAME_GP_MAX = 3
/** 한 지점만 모아 고치기(만들기 판 끝에서 넘어옴): 그 지점 문항 수 */
export const FIX_FOCUS_N = 5
export const FIX_WEIGHT = 0.5
export const FIX_AAN_WEIGHT = 0.3
/** 판을 고를 때 a ↔ an 문항에서 깎는 점수 (한 판에 하나만 나온다) */
export const FIX_AAN_PENALTY = 0.4
/** 문장만 보면 말이 되고 한글 뜻과 견주어야 틀림이 보이는 문항(We walk … ↔ 건넜다)을 고를 무게 */
export const FIX_MEANING_ONLY_WEIGHT = 0.35
/** 연습 꼴에서 최근 낸 문장 수 · 기록이 없을 때 한 문항 어림(초) */
export const PSEEN_MAX = 120
export const PRACTICE_GUESS_SEC: Record<string, number> = { dict: 35, fix: 20, fast: 12 }

/*
 * 빠르게 다시 (fast, 12/12): 만들기에서 맞힌 문장을 시간 안에 다시 놓는다 (다 놓기 꼴, 함정 없음).
 */
/** 한 판 문항 수 · 이만큼 맞힌 문장이 쌓여야 열린다 · 맞힌 뒤 이만큼 지나야 낸다(ms) */
export const FAST_SIZE = 8
export const FAST_MIN = 8
export const FAST_GAP_MS = 30 * 60_000
/** 시간 한도(ms) = (바탕 + 조각마다) × 빠르기 단. 단은 잘 맞히면 한 칸씩 빡빡해진다 (오르내리기는 듣고 쓰기 띠와 같은 규칙) */
export const FAST_BASE_MS = 2000
export const FAST_EACH_MS = 1300
export const FAST_FACTORS = [1.3, 1.1, 0.95, 0.8, 0.7]
export const FAST_START_BAND = 1
