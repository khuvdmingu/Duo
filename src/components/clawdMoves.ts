/*
 * Clawd 새 몸짓 46가지와 소품 (12/12). clawd.ts 가 이어 붙여 쓴다.
 * 박자 · 눌림 · 작은 효과는 motionKit.ts 의 것을 쓴다 (원칙도 거기). 친구(버섯이 …)도 같은 몸짓을 하도록
 * 소품은 자리표(Anchors)로 옮긴다: 손에 든 것 H · 머리 위 U · 앞에 놓인 것 G. 새 몸짓을 더하는 법은 docs/char-motion-kit.md
 * 칸 자리는 clawd.ts 와 같다: 몸 3~14칸 × 0~7줄, 앞팔 15·16칸, 서 있으면 땅은 9줄 아래 · 앉으면 7줄 아래.
 */
import type { ClawdPose } from './clawd'
import { FONT, back, disc, ease, heart, hop, pat, pop, q, ring, seg, twinkle, type Anchors, type Put } from './motionKit'

export type ClawdMove2 =
  // ClaudeDesk 12/11 에서 마저 옮김
  | 'dozeoff' | 'bubbles' | 'hiccup' | 'flower'
  // 공부
  | 'write' | 'magnify' | 'teach' | 'fish' | 'books' | 'stamp' | 'coffee'
  // 기쁨·응원
  | 'wink' | 'clap' | 'trophy' | 'flag' | 'fire' | 'rocket' | 'smitten' | 'highfive' | 'salute'
  // 놀이
  | 'peek' | 'tumble' | 'rope' | 'juggle' | 'header' | 'yoyo' | 'hula' | 'plane' | 'gum' | 'magic' | 'moonwalk' | 'selfie'
  // 운동·쉼
  | 'squat' | 'lift' | 'sidebend' | 'zen' | 'telescope' | 'alarm' | 'sneak'
  // 시무룩
  | 'gloom' | 'dizzy'
  // 계절
  | 'snowman' | 'kite' | 'tube' | 'leaves' | 'petals'
  // 12/19 음악: 덱(ClaudeDesk) 디제잉 Clawd 를 옮김 + 미러볼 디스코
  | 'dj' | 'disco'

export type ClawdExtra2 =
  | 'pencil' | 'bubbles' | 'hic' | 'flower' | 'twinkle' | 'clapfx' | 'digit' | 'rope' | 'juggle' | 'trophy' | 'flag' | 'magnify'
  | 'coffee' | 'aura' | 'barbell' | 'camera' | 'cloud' | 'flames' | 'orbit' | 'jet' | 'stampfx' | 'board' | 'ball' | 'yoyo' | 'hoop'
  | 'plane' | 'gum' | 'snowman' | 'kite' | 'rod' | 'scope' | 'tophat' | 'tube' | 'leaves' | 'petals' | 'hearts' | 'books' | 'alarm' | 'spark'
  | 'djdeck' | 'discoball'

/** 주제별 묶음: 상황 묶음(CLAWD_POOLS)을 짜거나 새 캐릭터에 몸짓을 골라 줄 때 쓴다 */
export const CLAWD_MOVE_THEMES: Record<'ported' | 'study' | 'joy' | 'play' | 'fit' | 'down' | 'season', ClawdMove2[]> = {
  ported: ['dozeoff', 'bubbles', 'hiccup', 'flower', 'dj'],
  study: ['write', 'magnify', 'teach', 'fish', 'books', 'stamp', 'coffee'],
  joy: ['wink', 'clap', 'trophy', 'flag', 'fire', 'rocket', 'smitten', 'highfive', 'salute'],
  play: ['peek', 'tumble', 'rope', 'juggle', 'header', 'yoyo', 'hula', 'plane', 'gum', 'magic', 'moonwalk', 'selfie', 'disco'],
  fit: ['squat', 'lift', 'sidebend', 'zen', 'telescope', 'alarm', 'sneak'],
  down: ['gloom', 'dizzy'],
  season: ['snowman', 'kite', 'tube', 'leaves', 'petals'],
}
export const CLAWD_THEME_NAME: Record<keyof typeof CLAWD_MOVE_THEMES, string> = { ported: '덱에서 옮김', study: '공부', joy: '기쁨, 응원', play: '놀이', fit: '운동, 쉼', down: '시무룩', season: '계절' }

/** 몸짓 길이(초) */
export const CLAWD_MOVES2: Record<ClawdMove2, number> = {
  dozeoff: 5.2, bubbles: 4.0, hiccup: 2.4, flower: 3.2,
  write: 4.0, magnify: 3.2, teach: 4.2, fish: 4.4, books: 4.2, stamp: 2.6, coffee: 3.6,
  wink: 1.6, clap: 2.0, trophy: 2.8, flag: 2.6, fire: 2.6, rocket: 3.0, smitten: 2.4, highfive: 1.6, salute: 1.8,
  peek: 3.2, tumble: 2.0, rope: 3.2, juggle: 3.2, header: 3.2, yoyo: 3.0, hula: 3.2, plane: 2.8, gum: 3.4, magic: 3.4, moonwalk: 2.6, selfie: 2.6,
  squat: 3.2, lift: 3.2, sidebend: 3.0, zen: 4.0, telescope: 3.8, alarm: 2.8, sneak: 3.0,
  gloom: 2.8, dizzy: 2.6,
  snowman: 4.0, kite: 3.6, tube: 3.2, leaves: 3.2, petals: 3.2,
  dj: 4.0, disco: 3.2,
}
export const CLAWD_MOVE_NAME2: Record<ClawdMove2, string> = {
  dozeoff: '꾸벅꾸벅 졸기',
  bubbles: '비눗방울',
  hiccup: '딸꾹',
  flower: '꽃 건네기',
  write: '또박또박 받아쓰기',
  magnify: '돋보기 탐정',
  teach: '칠판 수업',
  fish: '단어 낚시',
  books: '책 탑 쌓기',
  stamp: '참 잘했어요 도장',
  coffee: '커피 한 모금',
  wink: '윙크 찡긋',
  clap: '짝짝 박수',
  trophy: '트로피 번쩍',
  flag: '깃발 응원',
  fire: '불타는 의욕',
  rocket: '제트팩 슝',
  smitten: '하트 눈 뿅',
  highfive: '하이파이브',
  salute: '충성!',
  peek: '까꿍',
  tumble: '데굴 재주넘기',
  rope: '줄넘기',
  juggle: '저글링',
  header: '공 튕기기',
  yoyo: '요요',
  hula: '훌라후프',
  plane: '종이비행기',
  gum: '풍선껌',
  magic: '마술 모자',
  moonwalk: '문워크',
  selfie: '셀카 찰칵',
  squat: '하나 둘 스쿼트',
  lift: '영차 역기',
  sidebend: '옆구리 쭉쭉',
  zen: '둥실 명상',
  telescope: '별 보기',
  alarm: '따르릉 알람',
  sneak: '살금살금',
  gloom: '먹구름',
  dizzy: '어질어질',
  snowman: '눈사람 만들기',
  kite: '연 날리기',
  tube: '튜브 둥둥',
  leaves: '낙엽 잡기',
  petals: '꽃잎 맞기',
  dj: '디제잉',
  disco: '디스코 춤',
}

/* ---------- 색 ---------- */

const WHITE = '#fff8ea'
const DARK = '#1b1310'
const GRAY = '#3a3f4b'
const HANDLE = '#c9c3b8'
const RED = '#E2504C'
const RED_D = '#B83C39'
const PINK = '#FF8FB1'
const HEART = '#ff6b81'
const YELLOW = '#FFD66B'
const GOLD = '#F0B940'
const GOLD_D = '#C98F2B'
const SKY = '#8CC4F2'
const TEAR = '#9FD0FF'
const WATER = '#7FB7E6'
const LEAF = '#7FC96B'
const WOOD = '#8A5A3B'
const CARD = '#FFF3E0'
const LINE = '#7F93D6'
const COFFEE = '#6B4A3A'
const FIRE = '#FF7A3D'
const LAV = '#C9B8FF'
const BUBBLE = '#BFE6FF'
const ROPE = '#F2E6CF'
const BOOKS = ['#4C5FB8', '#E2554F', '#F2C14E', '#5DBB63']
// 디제잉 (덱 DjClawd.kt 색): 헤드폰 · 턴테이블 · 이퀄라이저
const PHONE = '#3a3f4b'
const PHONE_CUP = '#2b2f38'
const PHONE_LIGHT = '#8C9EFF'
const DECK = '#4A5372'
const DECK_TOP = '#6B76A0'
const PLATTER = '#1b1f2b'
const EQ = ['#8C9EFF', '#7FE0C2', '#FFD66B']
// 미러볼 · 빛 조각
const BALL = '#E6ECF8'
const BALL_D = '#9AA6C4'
const SPOT = ['#FF8FB1', '#8CC4F2', '#FFD66B', '#C9B8FF', '#7FC96B']

const STAMP7 = ['..###..', '.#...#.', '#..#..#', '#.###.#', '#..#..#', '.#...#.', '..###..']
const STAMP5 = ['.###.', '#...#', '#...#', '#...#', '.###.']

/**
 * 12/12 소품. 그렸으면 true (아니면 clawd.ts 의 옛 소품이 그린다).
 * spot = 친구마다 다른 자리: hand = 앞손 옮김 [칸, 줄] · head = 머리 꼭대기가 Clawd 보다 아래인 줄 수
 */
export function extras2(pose: ClawdPose, put: Put, face: 1 | -1, spot: Anchors): boolean {
  const t = pose.extraT ?? 0
  const A = pose.extraA ?? 0
  const [hx, hy] = spot.hand
  const hd = spot.head
  /** 손에 든 것 · 머리 위에 뜬 것 · 몸 앞 바닥에 놓인 것 (칸만 당긴다) */
  const H: Put = (c, r, w, h, color, z) => put(c + hx, r + hy, w, h, color, z)
  const U: Put = (c, r, w, h, color, z) => put(c, r + hd, w, h, color, z)
  const G: Put = (c, r, w, h, color, z) => put(c + hx, r, w, h, color, z)
  /** 앞팔 윗줄 */
  const ay = 4 - (pose.armF ?? (pose.cheer ? 2 : (pose.wave ?? 0)))
  switch (pose.extra as ClawdExtra2) {
    case 'pencil': {
      // 바닥 공책에 글씨가 한 줄씩 늘고, 연필이 사각사각 (앉은 자세: 땅은 7줄 아래)
      H(16, 5, 7, 3, CARD)
      const n = Math.min(10, Math.floor(t * 11))
      H(17, 6, Math.min(5, n), 1, LINE)
      if (n > 5) H(17, 7, n - 5, 1, LINE)
      const px = 17 + (n % 5)
      const py = (n > 5 ? 7 : 6) - (t < 1 && Math.floor(t * 44) % 2 ? 1 : 0)
      H(px, py, 1, 1, GRAY)
      for (let i = 1; i <= 3; i++) H(px + i, py - i, 1, 1, YELLOW)
      H(px + 4, py - 4, 1, 1, PINK)
      return true
    }
    case 'bubbles': {
      // 앞손에 비눗방울 막대(고리) + 방울 셋이 흔들리며 올라가다 톡
      H(17, 3, 1, 1, HANDLE)
      H(18, 2, 1, 1, HANDLE)
      ring(H, 18, -1, HANDLE)
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.4 + i / 3) % 1
        const c = Math.round(18 - k * 8 + Math.sin(k * 5 + i * 2) * 1.2)
        const r = Math.round(-3 - k * 10)
        if (k < 0.1) continue
        if (k < 0.86) {
          if (i === 1) H(c + 1, r + 1, 1, 1, BUBBLE)
          else ring(H, c, r, BUBBLE)
        } else if (k < 0.93) pop(H, c, r, WHITE)
      }
      return true
    }
    case 'hic': {
      // 딸꾹 방울: t = 마지막 딸꾹 뒤 지난 초 (없으면 음수)
      if (t < 0 || t >= 0.6) return true
      const r = Math.round(-2 - t * 6)
      if (t < 0.45) ring(U, 13, r, WHITE)
      else pop(U, 13, r, WHITE)
      return true
    }
    case 'flower':
      // 앞손으로 내미는 꽃 (줄기·잎·꽃잎 넷·노란 가운데)
      H(17, 1, 1, 4, LEAF)
      H(18, 3, 1, 1, LEAF)
      H(17, -2, 1, 1, PINK)
      H(16, -1, 1, 1, PINK)
      H(18, -1, 1, 1, PINK)
      H(17, 0, 1, 1, PINK)
      H(17, -1, 1, 1, YELLOW)
      return true
    case 'twinkle':
      twinkle(U, 17, 0, t)
      return true
    case 'clapfx':
      // 손뼉이 마주친 순간 머리 위로 튀는 선 셋
      if (A > 0) {
        U(9, -4, 1, 2, WHITE)
        U(6, -3, 1, 1, WHITE)
        U(12, -3, 1, 1, WHITE)
      }
      return true
    case 'digit':
      if (FONT[String(Math.round(A))]) pat(U, FONT[String(Math.round(A))], 8, -7, WHITE, face)
      return true
    case 'rope': {
      // 줄넘기: t = 한 번 뛰는 박자(0~1), A = 뜬 높이(칸). 발밑 → 등 뒤로 올라가 → 머리 위 → 앞으로 내려온다
      const a = (t - 0.45) * Math.PI * 2
      const yo = Math.cos(a)
      const R = 9 + Math.round(A)
      if (yo > 0.35) {
        put(1, R, 16, 1, ROPE)
        put(0, 5, 1, R - 5, ROPE)
        put(17, 5, 1, R - 5, ROPE)
      } else if (yo < -0.35) {
        put(2, -3, 14, 1, ROPE)
        put(1, -2, 1, 1, ROPE)
        put(16, -2, 1, 1, ROPE)
        put(0, -1, 1, 4, ROPE)
        put(17, -1, 1, 4, ROPE)
      } else if (Math.sin(a) < 0) put(0, 4, 18, 1, ROPE)
      return true
    }
    case 'juggle':
      // 공 셋이 앞손에서 뒷손으로 포물선
      ;[RED, YELLOW, SKY].forEach((col, i) => {
        const k = (q(t, 16) * 0.9 + i / 3) % 1
        put(Math.round(16 - 15 * k), Math.round(2 - Math.sin(k * Math.PI) * 9), 2, 2, col)
      })
      return true
    case 'trophy':
      // 금 트로피 (앞팔 위)
      H(15, ay - 1, 3, 1, GOLD_D)
      H(16, ay - 2, 1, 1, GOLD_D)
      H(14, ay - 6, 5, 4, GOLD)
      H(14, ay - 6, 5, 1, '#FFE9A0')
      H(13, ay - 5, 1, 2, GOLD)
      H(19, ay - 5, 1, 2, GOLD)
      H(15, ay - 4, 1, 1, WHITE)
      twinkle(H, 21, ay - 8, (t * 1.4) % 1.4)
      return true
    case 'flag': {
      // 깃대 + 펄럭이는 깃발 (칸마다 한 줄씩 물결)
      H(16, ay - 9, 1, 9, HANDLE)
      for (let j = 0; j < 6; j++) {
        const dy = Math.round(Math.sin(q(t) * 9 - j * 0.9) * 0.8)
        H(17 + j, ay - 9 + dy, 1, 4, RED)
        H(17 + j, ay - 8 + dy, 1, 1, WHITE)
      }
      return true
    }
    case 'magnify':
      // 돋보기: 테 + 비치는 유리 + 손잡이. A > 0 이면 찾았다!
      H(18, ay - 2, 3, 1, HANDLE)
      H(18, ay + 2, 3, 1, HANDLE)
      H(17, ay - 1, 1, 3, HANDLE)
      H(21, ay - 1, 1, 3, HANDLE)
      H(18, ay - 1, 3, 3, 'rgba(170,225,255,0.6)')
      H(18, ay - 1, 1, 1, WHITE)
      H(17, ay + 2, 1, 1, WOOD)
      if (A > 0) {
        H(19, ay - 8, 1, 3, WHITE)
        H(19, ay - 4, 1, 1, WHITE)
      }
      return true
    case 'coffee': {
      // 머그잔 + 김. A > 0 = 한 모금 (잔이 입가로)
      const mc = A ? 15 : 17
      const mr = A ? ay - 1 : ay
      H(mc, mr, 3, 3, WHITE)
      H(mc, mr, 3, 1, COFFEE)
      H(mc + 3, mr + 1, 1, 1, WHITE)
      if (!A)
        for (let i = 0; i < 2; i++) {
          const k = (t * 0.7 + i / 2) % 1
          if (k < 0.8) H(mc + i + Math.round(Math.sin(k * 6 + i)), mr - 1 - Math.round(k * 4), 1, 1, 'rgba(255,255,255,0.7)')
        }
      return true
    }
    case 'aura':
      // 둥실 뜬 몸 아래를 도는 빛 여섯 (몸 뒤로 가는 건 안 그림)
      for (let i = 0; i < 6; i++) {
        const a = q(t, 16) * 1.4 + (i * Math.PI) / 3
        const c = Math.round(9 + Math.cos(a) * 11)
        const r = Math.round(8 + Math.sin(a) * 1.6)
        if (r <= 7 && c >= 3 && c <= 14) continue
        put(c, r, 1, 1, i % 2 ? LAV : WHITE)
      }
      return true
    case 'barbell': {
      // 역기: A = 봉이 있는 줄
      const R = Math.round(A)
      put(-2, R, 22, 1, '#5b6170')
      put(-3, R - 2, 2, 5, GRAY)
      put(19, R - 2, 2, 5, GRAY)
      put(-1, R - 1, 1, 3, RED)
      put(18, R - 1, 1, 3, RED)
      return true
    }
    case 'camera':
      // 내민 휴대폰. A > 0 = 찰칵 (번쩍)
      H(17, ay - 2, 3, 5, '#C9D2DE')
      H(18, ay - 1, 1, 1, GRAY)
      if (A > 0) {
        H(14, ay, 9, 1, WHITE)
        H(18, ay - 4, 1, 9, WHITE)
        for (const [c, r] of [[15, -3], [21, -3], [15, 3], [21, 3]]) H(c, ay + r, 1, 1, WHITE)
      }
      return true
    case 'cloud':
      // 머리 위 먹구름 + 빗방울
      U(5, -8, 6, 1, '#AEB6C6')
      U(3, -7, 11, 2, '#AEB6C6')
      U(4, -5, 9, 1, '#8D96A8')
      for (let i = 0; i < 4; i++) {
        const k = (t * 1.6 + i * 0.27) % 1
        U(4 + i * 3 - (i % 2), -4 + Math.floor(k * 4), 1, 1, TEAR)
      }
      return true
    case 'flames':
      // 머리 위로 이글이글 (바깥 주황 · 안쪽 노랑)
      for (let c = 3; c <= 14; c++) {
        const h = 1 + Math.round((Math.sin(q(t) * 11 + c * 1.7) * 0.5 + 0.5) * 3)
        U(c, -h, 1, h, FIRE)
        if (h > 2) U(c, -(h - 2), 1, h - 2, YELLOW)
      }
      return true
    case 'orbit':
      // 머리 위를 도는 별 셋 (어질어질)
      for (let i = 0; i < 3; i++) {
        const a = q(t, 16) * 5.5 + i * 2.094
        const c = Math.round(9 + Math.cos(a) * 6.5)
        const r = Math.round(-3 + Math.sin(a) * 1.5)
        U(c, r, 1, 1, YELLOW)
        if (i === 0) {
          U(c - 1, r, 1, 1, YELLOW)
          U(c + 1, r, 1, 1, YELLOW)
          U(c, r - 1, 1, 1, YELLOW)
          U(c, r + 1, 1, 1, YELLOW)
        }
      }
      return true
    case 'jet':
      // 발밑 불꽃 (A = 세기 0~1)
      if (A > 0)
        for (const c of [5, 6, 11, 12]) {
          const len = 1 + Math.round(A * 2) + (Math.floor(t * 24 + c) % 2)
          put(c, 10, 1, len, FIRE)
          put(c, 10, 1, Math.max(1, len - 2), YELLOW)
        }
      return true
    case 'stampfx': {
      // 손에 든 도장 + 쾅 찍힌 자국 (A = 0 없음 · 0.5 작게 · 1 다 · 1 넘으면 통 튀어 오름)
      H(18, ay - 2, 1, 2, WOOD)
      H(17, ay, 3, 1, RED_D)
      if (A > 0 && A < 0.8) pat(put, STAMP5, 19, -7, RED, face)
      else if (A >= 0.8) pat(put, STAMP7, 18, A > 1.05 ? -9 : -8, RED, face)
      return true
    }
    case 'board': {
      // 칠판 (이젤 다리) + 글자 A → B → C (A = 몇 번째) + 가리키는 막대
      G(16, -8, 9, 7, WOOD)
      G(17, -7, 7, 5, '#2F5D50')
      G(17, -1, 1, 11, WOOD)
      G(23, -1, 1, 11, WOOD)
      const ch = ['', 'A', 'B', 'C'][Math.max(0, Math.min(3, Math.round(A)))]
      if (ch) pat(G, FONT[ch], 19, -7, WHITE, face)
      for (let i = 0; i < 3; i++) H(17 + i, ay - i, 1, 1, HANDLE)
      return true
    }
    case 'ball': {
      // 머리 위로 튕기는 공: A = 공 맨 아랫줄, t = 머리에 닿은 뒤 지난 초
      const R = Math.round(A)
      U(8, R - 3, 2, 1, WHITE)
      U(7, R - 2, 4, 2, WHITE)
      U(8, R, 2, 1, WHITE)
      U(8, R - 2, 1, 1, GRAY)
      U(10, R - 1, 1, 1, GRAY)
      if (t >= 0 && t < 0.1) {
        U(5, -2, 1, 1, WHITE)
        U(12, -2, 1, 1, WHITE)
      }
      return true
    }
    case 'yoyo': {
      // 요요: A = 요요 윗줄
      const y = Math.round(A)
      if (y > ay + 2) H(17, ay + 2, 1, y - ay - 2, HANDLE)
      H(16, y, 3, 2, RED)
      H(17, y, 1, 1, WHITE)
      return true
    }
    case 'hoop': {
      // 훌라후프: 허리를 돌며 앞줄이 오르내리고 좌우로 밀린다
      const ph = q(t, 16) * 7
      const dx = Math.round(Math.cos(ph) * 1.4)
      const r = 5 + (Math.sin(ph) > 0 ? 1 : 0)
      put(2 + dx, r, 14, 1, PINK)
      put(1 + dx, r - 1, 1, 1, '#E2678F')
      put(16 + dx, r - 1, 1, 1, '#E2678F')
      return true
    }
    case 'plane': {
      // 종이비행기: t < 0.3 손에 · 그 뒤 앞쪽 위로 날아간다
      const k = t < 0.3 ? 0 : (t - 0.3) / 0.7
      const x = 17 + Math.round(k * 16)
      const y = ay - 1 - Math.round(k * 9 - k * k * 3)
      H(x, y, 3, 1, WHITE)
      H(x, y - 1, 1, 1, WHITE)
      H(x + 1, y + 1, 1, 1, '#D9D2C0')
      if (k > 0.1) {
        H(x - 2, y + 1, 1, 1, 'rgba(255,255,255,0.5)')
        H(x - 4, y + 2, 1, 1, 'rgba(255,255,255,0.3)')
      }
      return true
    }
    case 'gum': {
      // 풍선껌: A > 0 = 반지름 · -1 = 펑 · -2 = 얼굴에 붙은 껌 조각만
      if (A >= 0.5) {
        const cx = 15 + Math.ceil(A)
        disc(put, cx, 5, A, PINK)
        if (A >= 2) put(cx - 1, 5 - Math.floor(A / 2) - 1, 1, 1, WHITE)
      }
      if (A === -1) for (const [c, r] of [[16, 2], [20, 2], [21, 5], [20, 8], [16, 8], [18, 1], [18, 9]]) put(c, r, 1, 1, PINK)
      if (A < 0) for (const [c, r] of [[13, 4], [14, 6], [10, 6]]) put(c, r, 1, 1, PINK)
      return true
    }
    case 'snowman':
      // 눈사람이 차례로 생긴다: 작은 눈덩이 → 몸 → 머리 → 얼굴·팔 → 반짝
      if (t < 0.25) G(18, 8, 2, 2, WHITE)
      else {
        G(18, 6, 3, 1, WHITE)
        G(17, 7, 5, 3, WHITE)
        if (t >= 0.5) G(18, 3, 3, 3, WHITE)
        if (t >= 0.75) {
          G(18, 4, 1, 1, DARK)
          G(20, 4, 1, 1, DARK)
          G(19, 5, 1, 1, '#FFB35C')
          G(19, 7, 1, 1, GRAY)
          G(16, 6, 1, 1, WOOD)
          G(15, 5, 1, 1, WOOD)
          G(22, 6, 1, 1, WOOD)
          G(23, 5, 1, 1, WOOD)
        }
        if (t >= 0.88) twinkle(G, 22, 1, ((t - 0.88) / 0.12) % 1)
      }
      return true
    case 'kite': {
      // 연: 마름모 + 꼬리 + 손까지 점선 줄
      const kx = 23 + Math.round(Math.sin(t * 1.8) * 1.2)
      const ky = -8 + Math.round(Math.sin(t * 2.6) * 0.8)
      put(kx, ky - 2, 1, 1, RED)
      put(kx - 1, ky - 1, 3, 1, RED)
      put(kx - 2, ky, 5, 1, YELLOW)
      put(kx - 1, ky + 1, 3, 1, RED)
      put(kx, ky + 2, 1, 1, RED)
      put(kx - 1, ky + 3, 1, 1, PINK)
      put(kx, ky + 4, 1, 1, SKY)
      put(kx - 1, ky + 5, 1, 1, PINK)
      const n = kx - 17
      for (let i = 1; i < n; i += 2) put(17 + i, ay + Math.round(((ky + 2 - ay) * i) / n), 1, 1, 'rgba(255,255,255,0.6)')
      return true
    }
    case 'rod': {
      // 낚싯대 + 작은 연못 (앉은 자세). A = 0 기다림 · 1 입질 · 2 단어 카드가 올라옴(t = 진행)
      for (let i = 0; i < 6; i++) H(17 + i, 3 - i, 1, 1, WOOD)
      put(19, 7, 7, 1, WATER)
      if (A < 2) {
        const bob = 6 + (A === 1 ? Math.floor(t * 20) % 2 : Math.round(Math.sin(t * 2) * 0.5 + 0.5)) - 1
        put(22, -1, 1, bob + 1, 'rgba(255,255,255,0.55)')
        put(22, bob, 1, 1, RED)
      } else {
        const y = Math.round(5 - Math.min(1, t) * 9)
        if (y > -1) put(22, -1, 1, y + 1, 'rgba(255,255,255,0.55)')
        put(21, y, 4, 3, CARD)
        put(22, y + 1, 2, 1, LINE)
        if (t < 0.25) {
          put(20, 6, 1, 1, WHITE)
          put(25, 6, 1, 1, WHITE)
        }
      }
      return true
    }
    case 'scope': {
      // 망원경(삼각대) + 깜빡이는 별. A = 별똥별 진행 (0~1 사이일 때만)
      G(16, 2, 1, 8, HANDLE)
      for (let i = 0; i < 5; i++) G(14 + i, 1 - i, 2, 1, i === 4 ? '#C9D2DE' : '#8892A6')
      G(19, -4, 2, 1, '#8C9EFF')
      ;[[23, -8], [26, -5], [20, -10]].forEach(([c, r], i) => {
        const k = (Math.floor(t * 3) + i) % 3
        if (k < 2) G(c, r, 1, 1, k ? YELLOW : WHITE)
      })
      if (A > 0 && A < 1) {
        const x = Math.round(15 + A * 12)
        const y = Math.round(-13 + A * 4)
        G(x, y, 1, 1, WHITE)
        G(x - 1, y, 1, 1, YELLOW)
        G(x - 2, y - 1, 1, 1, 'rgba(255,214,107,0.5)')
      }
      return true
    }
    case 'tophat': {
      // 뒤집어 놓은 마술 모자 + 요술봉. A = 펑 진행: 토끼 귀가 솟고 별이 튄다
      G(16, 6, 7, 1, '#6F5FCB')
      G(17, 7, 5, 3, '#5B4BB5')
      G(17, 8, 5, 1, GOLD)
      H(17, ay - 1, 1, 1, GRAY)
      H(18, ay - 2, 1, 1, GRAY)
      H(19, ay - 3, 1, 1, WHITE)
      if (A > 0) {
        const h = Math.round(Math.min(1, A * 1.4) * 4)
        if (h > 0) {
          G(18, 6 - h, 1, h, WHITE)
          G(20, 6 - h, 1, h, WHITE)
        }
        if (A < 0.95)
          for (let i = 0; i < 5; i++) {
            const a = -Math.PI / 2 + (i - 2) * 0.55
            G(Math.round(19 + Math.cos(a) * A * 7), Math.round(4 + Math.sin(a) * A * 7), 1, 1, i % 2 ? YELLOW : WHITE)
          }
      }
      return true
    }
    case 'tube': {
      // 줄무늬 튜브 + 찰랑이는 물
      put(1, 5, 16, 2, WHITE)
      for (const c of [2, 6, 10, 14]) put(c, 5, 2, 2, RED)
      put(-2, 8, 22, 2, 'rgba(127,183,230,0.62)')
      const s = Math.floor(t * 3) % 4
      for (let c = -2 + s; c <= 18; c += 4) put(c, 8, 2, 1, 'rgba(255,255,255,0.7)')
      return true
    }
    case 'leaves':
    case 'petals': {
      // 낙엽 · 꽃잎이 하늘하늘 (몸에 겹치는 건 안 그려 몸 뒤로 지나가는 것처럼). A > 0 = 한 장이 머리에 앉음
      const cols = pose.extra === 'leaves' ? ['#F6C25B', '#E8913A', '#C9642E'] : ['#FFD0E0', PINK, WHITE]
      for (let i = 0; i < 7; i++) {
        const fall = (t * 3.2 + i * 2.7) % 19
        const r = Math.round(-10 + fall)
        const c = ((i * 7) % 22) - 2 + Math.round(Math.sin(t * 2.2 + i * 1.3) * 1.6)
        const w = Math.floor(t * 3 + i) % 2 ? 2 : 1
        if (c + w - 1 >= 3 && c <= 14 && r >= 0 && r <= 7) continue
        put(c, r, w, 1, cols[i % 3])
      }
      if (A > 0) {
        U(8, -1, 2, 1, cols[1])
        U(9, -2, 1, 1, cols[0])
      }
      return true
    }
    case 'hearts':
      // 하트 셋이 차례로 떠오른다
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.5 + i / 3) % 1
        if (k < 0.85) heart(U, 9 + i * 4, Math.round(-3 - k * 8), HEART)
      }
      return true
    case 'books': {
      // 책 탑: t = 쌓은 정도 0~1 (네 권까지), A = 흔들림(±1) · 9 = 맨 위 책이 머리로 떨어짐
      const fell = A === 9
      const n = Math.min(4, Math.floor(t * 4.99))
      for (let i = 0; i < (fell ? 3 : n); i++) {
        const dx = !fell && i >= 2 ? Math.round(A) : 0
        G(17 + dx, 8 - 2 * i, 5, 2, BOOKS[i])
        G(21 + dx, 8 - 2 * i, 1, 2, WHITE)
      }
      if (fell) {
        U(7, -2, 5, 2, BOOKS[3])
        U(11, -2, 1, 2, WHITE)
      }
      return true
    }
    case 'alarm': {
      // 자명종: A > 0 = 울림 (덜덜 + 소리 선)
      const j = A > 0 ? (Math.floor(t * 30) % 2 ? 1 : 0) : 0
      G(17 + j, 5, 4, 4, RED)
      G(18 + j, 6, 2, 2, WHITE)
      G(19 + j, 6, 1, 1, DARK)
      G(17 + j, 4, 1, 1, YELLOW)
      G(20 + j, 4, 1, 1, YELLOW)
      G(17, 9, 1, 1, GRAY)
      G(20, 9, 1, 1, GRAY)
      if (A > 0 && Math.floor(t * 10) % 2) {
        G(15, 3, 1, 1, WHITE)
        G(16, 2, 1, 1, WHITE)
        G(22, 3, 1, 1, WHITE)
        G(21, 2, 1, 1, WHITE)
      }
      return true
    }
    case 'djdeck': {
      // 12/19 덱(ClaudeDesk) 디제잉 Clawd: 헤드폰 + 몸 앞 턴테이블(돌아가는 판 반짝 · 톤암) + 앞판 이퀄라이저. A = 1 이면 음표가 떠오름
      U(4, -1, 10, 1, PHONE)
      U(3, 0, 1, 1, PHONE)
      U(14, 0, 1, 1, PHONE)
      U(2, 1, 2, 3, PHONE_CUP)
      U(14, 1, 2, 3, PHONE_CUP)
      U(2, 2, 1, 1, PHONE_LIGHT)
      U(15, 2, 1, 1, PHONE_LIGHT)
      G(16, 6, 8, 4, DECK)
      G(16, 6, 8, 1, DECK_TOP)
      G(17, 5, 6, 1, PLATTER)
      G(19, 5, 2, 1, LAV)
      G(17 + (Math.floor(t * 9) % 6), 5, 1, 1, WHITE)
      G(23, 3, 1, 2, HANDLE)
      for (let i = 0; i < 3; i++) {
        const h = 1 + Math.round(Math.abs(Math.sin(t * (2.1 + i * 0.37) * 2 + i * 1.3)) * 2)
        G(17 + i * 2, 10 - h, 1, h, EQ[i])
      }
      if (A > 0) {
        const k = (t % 1.6) / 1.6
        const r0 = -7 - Math.round(k * 3)
        const c0 = 15 + (Math.floor(t * 6) % 2)
        U(c0 + 1, r0, 1, 4, WHITE)
        U(c0 + 2, r0, 1, 1, WHITE)
        U(c0, r0 + 3, 2, 1, WHITE)
      }
      return true
    }
    case 'discoball': {
      // 머리 위 줄에 매달린 미러볼(조각이 돌며 반짝) + 둘레 빛 조각. 박자(A)마다 빛 자리가 바뀐다
      U(8, -10, 1, 3, HANDLE)
      const spin = Math.floor(t * 6)
      for (const [c, r, w] of [[7, -7, 3], [6, -6, 5], [7, -5, 3]] as const)
        for (let i = 0; i < w; i++) U(c + i, r, 1, 1, (c + i + r + spin) % 2 ? BALL : BALL_D)
      U(7 + (spin % 3), -7, 1, 1, WHITE)
      const spots: [number, number][] = [[-3, -3], [0, -6], [17, -5], [20, -1], [-2, 3], [19, 4], [-1, 9], [18, 9]]
      const b = Math.round(A)
      spots.forEach(([c, r], i) => {
        if ((i + b) % 3 === 0) return
        U(c, r, r === 9 ? 2 : 1, 1, SPOT[(i + b) % SPOT.length])
      })
      return true
    }
    case 'spark':
      // 짝! 부딪힌 자리 (두 장면)
      twinkle(H, 18, ay - 1, t, WHITE)
      return true
    default:
      return false
  }
}

/** 12/12 새 몸짓의 t초 째 모습. T = 몸짓 길이 */
export function movePose2(m: ClawdMove2, t: number, seed: number, T: number): { pose: ClawdPose; lift: number } {
  const u = Math.min(1, t / T)
  const tick = (hz: number) => Math.floor(t * hz) % 2 === 1
  const blink = (t + seed * 0.37) % 3.4 < 0.13
  switch (m) {
    case 'dozeoff': {
      // 앉아서 스르르 고개가 숙여지다(쿨쿨) 화들짝 깨고 두리번
      if (t < 3.2) {
        const d = ease(Math.min(1, t / 3.0))
        const eyes = t > 0.9 ? 'closed' : Math.floor(t * 3) % 2 ? 'closed' : 'sleepy'
        return { pose: { sit: true, eyes, bend: d * 0.9, sy: 1 - d * 0.07, extra: t > 1.4 ? 'zzz' : undefined, extraT: (t % 2.4) / 2.4 }, lift: 0 }
      }
      if (t < 3.8) return { pose: { sit: true, eyes: 'wide', sy: 1.04, armF: 1, armB: 1, extra: 'bang' }, lift: Math.sin(((t - 3.2) / 0.6) * Math.PI) * 0.06 }
      return { pose: { sit: true, look: t < 4.5 ? -1 : 1, blink }, lift: 0 }
    }
    case 'bubbles':
      return {
        pose: { armF: 1, look: 1, lookUp: true, eyes: Math.floor(t * 0.8) % 3 === 2 ? 'happy' : 'open', blink, extra: 'bubbles', extraT: t, sy: 1 + Math.sin(t * 1.6) * 0.012 },
        lift: 0,
      }
    case 'hiccup': {
      // 딸꾹 세 번: 그때마다 눈 동그랗게 폴짝 + 방울 하나
      let since = -1
      for (const h of [0.25, 1.05, 1.75]) if (t >= h) since = t - h
      const jolt = since >= 0 && since < 0.3
      return {
        pose: { eyes: jolt ? 'wide' : 'open', blink: !jolt && blink, armF: jolt ? 1 : 0, armB: jolt ? 1 : 0, sy: jolt ? 1.05 : 1, extra: 'hic', extraT: since },
        lift: jolt ? Math.sin((since / 0.3) * Math.PI) * 0.09 : 0,
      }
    }
    case 'flower':
      return { pose: { armF: 1, eyes: 'happy', blush: true, extra: 'flower', extraT: t, lean: Math.sin(t * Math.PI) * 0.2, sy: 1 + Math.sin(t * 2) * 0.015 }, lift: 0 }

    /* ---------- 공부 ---------- */
    case 'write': {
      // 앉아서 공책에 또박또박, 다 쓰면 뿌듯
      const done = u > 0.86
      return {
        pose: {
          sit: true, look: 1, armF: done ? 1 : tick(7) ? -1 : 0, blink: !done && blink, eyes: done ? 'happy' : 'open',
          bend: done ? 0 : 0.25, extra: 'pencil', extraT: Math.min(1, u / 0.86), sy: 1 + Math.sin(t * 1.4) * 0.012,
        },
        lift: 0,
      }
    }
    case 'magnify': {
      // 돋보기를 들고 이리저리 살피다 찾았다!
      const found = u > 0.68 && u < 0.94
      return {
        pose: {
          armF: 1, look: 1, bend: 0.35, dx: u < 0.68 ? Math.sin(u * Math.PI * 3) * 0.8 : 0, eyes: found ? 'wide' : 'open', blink: !found && blink,
          extra: 'magnify', extraT: t, extraA: found ? 1 : 0,
        },
        lift: found && u < 0.76 ? Math.sin(seg(u, 0.68, 0.76) * Math.PI) * 0.06 : 0,
      }
    }
    case 'teach': {
      // 칠판에 A → B → C, 글자가 바뀔 때마다 끄덕
      const k = seg(u, 0.12, 0.92) * 3
      const i = u < 0.12 ? 0 : Math.min(3, 1 + Math.floor(k))
      const nod = k % 1 < 0.18 && u > 0.12 ? 1 : 0
      return { pose: { armF: 2, look: (k % 1) > 0.55 ? 0 : 1, blink, sy: 1 - nod * 0.06, extra: 'board', extraA: i }, lift: 0 }
    }
    case 'fish': {
      // 앉아서 기다리다 입질! 당기면 단어 카드가 딸려 올라온다
      if (u < 0.5) return { pose: { sit: true, armF: 1, look: 1, blink, extra: 'rod', extraT: t, extraA: 0, sy: 1 + Math.sin(t * 1.4) * 0.012 }, lift: 0 }
      if (u < 0.62) return { pose: { sit: true, armF: 1, look: 1, eyes: 'wide', dx: tick(20) ? 0.1 : -0.1, extra: 'rod', extraT: t, extraA: 1 }, lift: 0 }
      const k = seg(u, 0.62, 0.8)
      return { pose: { sit: true, armF: 2, look: 1, lookUp: k < 1, eyes: k < 1 ? 'open' : 'happy', lean: -0.4 * (1 - seg(u, 0.8, 0.95)), extra: 'rod', extraT: back(k, 1.2), extraA: 2 }, lift: 0 }
    }
    case 'books': {
      // 책을 쌓다 탑이 흔들 — 맨 위 책이 머리에 콩
      if (u < 0.55) return { pose: { armF: tick(4) ? 1 : 0, look: 1, blink, extra: 'books', extraT: u / 0.55 }, lift: 0 }
      if (u < 0.74) return { pose: { eyes: 'wide', look: 1, lookUp: true, armF: 1, armB: 1, extra: 'books', extraT: 1, extraA: tick(8) ? 1 : -1 }, lift: 0 }
      const hit = seg(u, 0.74, 0.8)
      return { pose: { eyes: 'dizzy', sy: hit < 1 ? 0.9 : 1, sx: hit < 1 ? 1.05 : 1, lean: hit < 1 ? 0 : Math.sin(t * 5) * 0.3, extra: 'books', extraT: 1, extraA: 9 }, lift: 0 }
    }
    case 'stamp': {
      // 도장을 번쩍 들었다(예비) 쾅! 잠깐 멈추고, 자국이 통 튀어나온다
      if (u < 0.3) {
        const a = ease(u / 0.3)
        return { pose: { armF: 2 + Math.round(a), lean: -0.3 * a, look: 1, extra: 'stampfx', extraA: 0 }, lift: 0 }
      }
      if (u < 0.55) return { pose: { armF: -1, bend: 0.7, sy: 0.93, eyes: 'closed', dx: u < 0.42 && tick(30) ? 0.06 : 0, extra: 'stampfx', extraA: u < 0.36 ? 0 : u < 0.42 ? 0.5 : u < 0.48 ? 1.15 : 1 }, lift: 0 }
      return { pose: { armF: 1, eyes: 'happy', extra: 'stampfx', extraA: 1 }, lift: Math.abs(Math.sin(seg(u, 0.55, 1) * Math.PI * 2)) * 0.04 }
    }
    case 'coffee': {
      // 호록 한 모금씩 두 번, 마시고 나면 볼이 발그레
      const sip = (u > 0.28 && u < 0.46) || (u > 0.62 && u < 0.8)
      return {
        pose: { armF: sip ? 2 : 1, eyes: sip ? 'closed' : u > 0.82 ? 'happy' : 'open', blink: !sip && blink, lean: sip ? -0.25 : 0, blush: u > 0.82, extra: 'coffee', extraT: t, extraA: sip ? 1 : 0 },
        lift: 0,
      }
    }

    /* ---------- 기쁨·응원 ---------- */
    case 'wink': {
      // 살짝 움츠렸다(예비) 찡긋 + 반짝
      const on = u > 0.3 && u < 0.8
      return {
        pose: { eyes: on ? 'wink' : 'open', sy: u < 0.3 ? 1 - 0.05 * ease(seg(u, 0.14, 0.3)) : on ? 1.03 : 1, lean: on ? 0.35 : 0, armF: on ? 1 : 0, blink: !on && blink, extra: on ? 'twinkle' : undefined, extraT: seg(u, 0.3, 0.62) },
        lift: 0,
      }
    }
    case 'clap': {
      // 짝 (잠깐 멈춤) — 벌림. 마주친 순간만 선이 튄다
      const k = (t * 3.5) % 1
      const hit = k < 0.36
      return { pose: { armF: hit ? 2 : 0, armB: hit ? 2 : 0, eyes: 'happy', sy: hit ? 0.97 : 1, extra: 'clapfx', extraA: k < 0.18 ? 1 : 0 }, lift: hit ? 0 : 0.02 }
    }
    case 'trophy': {
      // 움츠렸다 번쩍 (지나쳤다 돌아옴), 그리고 두 번 폴짝
      if (u < 0.2) {
        const a = ease(u / 0.2)
        return { pose: { bend: 0.5 * a, sy: 1 - 0.1 * a, sx: 1 + 0.05 * a, armF: -1, armB: -1, eyes: 'closed', extra: 'trophy', extraT: t }, lift: 0 }
      }
      const k = seg(u, 0.2, 0.36)
      return {
        pose: { armF: Math.round(-1 + 3 * back(k)), armB: 2, eyes: 'happy', sy: k < 1 ? 1.06 : 1, extra: 'trophy', extraT: t },
        lift: u > 0.42 ? Math.abs(Math.sin(seg(u, 0.42, 1) * Math.PI * 2)) * 0.08 : 0,
      }
    }
    case 'flag':
      return {
        pose: { armF: 2, armB: tick(2) ? 1 : 0, dx: Math.sin(t * Math.PI * 2) * 0.4, eyes: 'happy', extra: 'flag', extraT: t },
        lift: Math.abs(Math.sin(t * Math.PI * 2)) * 0.03,
      }
    case 'fire':
      return {
        pose: { eyes: 'wide', armF: tick(5) ? 2 : 1, armB: tick(5) ? 1 : 2, dx: tick(18) ? 0.08 : -0.08, sy: 1.02, extra: 'flames', extraT: t },
        lift: Math.abs(Math.sin(t * Math.PI * 3)) * 0.04,
      }
    case 'rocket': {
      // 움츠림 → 슝 → 둥실 → 내려와 착지
      if (u < 0.15) {
        const a = ease(u / 0.15)
        return { pose: { sy: 1 - 0.13 * a, sx: 1 + 0.07 * a, eyes: 'closed', extra: 'jet', extraT: t, extraA: tick(12) ? 0.3 : 0 }, lift: 0 }
      }
      if (u < 0.3) return { pose: { sy: 1.1, sx: 0.95, eyes: 'wide', legs: [1, 1, 1, 1], extra: 'jet', extraT: t, extraA: 1 }, lift: back(seg(u, 0.15, 0.3), 1.2) * 0.34 }
      if (u < 0.72) return { pose: { eyes: 'happy', armF: 1, armB: 1, legs: [1, 1, 1, 1], dx: Math.sin(t * 3) * 0.5, extra: 'jet', extraT: t, extraA: 0.7 }, lift: 0.34 + Math.sin(t * 5) * 0.02 }
      if (u < 0.9) return { pose: { legs: [1, 1, 1, 1], eyes: 'open', extra: 'jet', extraT: t, extraA: 0.3 }, lift: 0.34 * (1 - ease(seg(u, 0.72, 0.9))) }
      const a = seg(u, 0.9, 1)
      return { pose: { sy: 0.88 + 0.12 * a, sx: 1.07 - 0.07 * a, dust: a, eyes: 'happy' }, lift: 0 }
    }
    case 'smitten':
      return {
        pose: { eyes: 'heart', blush: true, lean: Math.sin(t * Math.PI * 1.5) * 0.3, armF: -1, armB: -1, extra: 'hearts', extraT: t },
        lift: Math.abs(Math.sin(t * Math.PI * 2)) * 0.03,
      }
    case 'highfive': {
      // 뒤로 젖혔다(예비) 짝! 잠깐 멈춤
      if (u < 0.25) return { pose: { armF: 1, lean: -0.3 * ease(u / 0.25), look: 1 }, lift: 0 }
      const k = seg(u, 0.25, 0.6)
      return { pose: { armF: 2, lean: 0.3 * (1 - k), look: 1, eyes: k < 1 ? 'wide' : 'happy', extra: k < 1 ? 'spark' : undefined, extraT: k }, lift: k < 0.5 ? Math.sin(k * 2 * Math.PI) * 0.05 : 0 }
    }
    case 'salute': {
      // 차렷! 키가 쭉 (지나쳤다 돌아옴)
      const k = seg(u, 0.12, 0.3)
      const on = u > 0.12 && u < 0.84
      return { pose: { armF: on ? 2 : 0, armB: on ? -1 : 0, sy: u < 0.12 ? 1 - 0.05 * ease(u / 0.12) : on ? 0.95 + 0.1 * back(k) : 1, eyes: on ? (u < 0.5 ? 'wide' : 'happy') : 'open' }, lift: 0 }
    }

    /* ---------- 놀이 ---------- */
    case 'peek': {
      // 땅속으로 쏙 → 눈만 빼꼼 (좌우 살핌) → 다시 쏙 → 까꿍!
      if (u < 0.28) return { pose: { sink: ease(seg(u, 0, 0.16)) * 10, eyes: 'wide', armF: -1, armB: -1 }, lift: 0 }
      if (u < 0.62) return { pose: { sink: 10 - ease(seg(u, 0.28, 0.36)) * 5, look: u < 0.48 ? -1 : 1, armF: -1, armB: -1 }, lift: 0 }
      if (u < 0.72) return { pose: { sink: 5 + ease(seg(u, 0.62, 0.68)) * 5, armF: -1, armB: -1 }, lift: 0 }
      const k = seg(u, 0.72, 0.86)
      return { pose: { sink: Math.max(0, 10 * (1 - k * 1.6)), cheer: true, eyes: 'happy' }, lift: k > 0.6 && k < 1 ? Math.sin(((k - 0.6) / 0.4) * Math.PI) * 0.1 : 0 }
    }
    case 'tumble': {
      // 움츠림 → 공중에서 직각으로 한 바퀴 → 착지 눌림 + 먼지 → 짠!
      if (u < 0.12) {
        const a = ease(u / 0.12)
        return { pose: { sy: 1 - 0.14 * a, sx: 1 + 0.08 * a, armF: -1, armB: -1 }, lift: 0 }
      }
      if (u < 0.6) {
        const a = (u - 0.12) / 0.48
        const rot = a < 0.15 ? 0 : a < 0.38 ? 1 : a < 0.62 ? 2 : a < 0.85 ? 3 : 0
        return { pose: { rot, eyes: 'happy', armF: 1, armB: 1, legs: [1, 1, 1, 1] }, lift: 0.08 + Math.pow(Math.sin(a * Math.PI), 0.8) * 0.3 }
      }
      if (u < 0.7) {
        const a = (u - 0.6) / 0.1
        return { pose: { sy: 0.84 + 0.08 * a, sx: 1.1 - 0.04 * a, dust: a, eyes: 'closed' }, lift: 0 }
      }
      return { pose: { sy: 0.92 + 0.08 * back(seg(u, 0.7, 0.82)), cheer: true, eyes: 'happy' }, lift: 0 }
    }
    case 'rope': {
      // 0.8초에 한 번씩: 줄이 발밑을 지날 때 뜬다
      const k = (t / 0.8) % 1
      const h = hop(k, 0.13)
      return {
        pose: { armF: 1, armB: 1, eyes: 'happy', sy: h.sy, sx: h.sx, dust: h.dust, legs: h.lift > 0 ? [1, 1, 1, 1] : undefined, extra: 'rope', extraT: k, extraA: h.lift / 0.075 },
        lift: h.lift,
      }
    }
    case 'juggle':
      return {
        pose: { armF: tick(5) ? 2 : 1, armB: tick(5) ? 1 : 2, lookUp: true, look: tick(2.5) ? 1 : 0, extra: 'juggle', extraT: t, sy: 1 + Math.sin(t * Math.PI * 5) * 0.015 },
        lift: 0,
      }
    case 'header': {
      // 머리로 공 튕기기 네 번 (닿는 순간 눌림), 마지막엔 머리에 얹고 만세
      const P = (T * 0.8) / 4
      if (u >= 0.8) return { pose: { cheer: true, eyes: 'happy', extra: 'ball', extraA: -1, extraT: -1 }, lift: 0 }
      const b = (t % P) / P
      const hit = b < 0.12 || b > 0.94
      return {
        pose: { lookUp: true, armF: 1, armB: 1, sy: hit ? 0.92 : 1, sx: hit ? 1.04 : 1, dx: Math.sin(t * 2.4) * 0.3, extra: 'ball', extraA: -1 - Math.round(Math.pow(Math.sin(b * Math.PI), 0.8) * 8), extraT: b * P },
        lift: 0,
      }
    }
    case 'yoyo': {
      // 내려갔다 (바닥에서 잠깐) 휙 올라온다
      const k = (t % 1) / 1
      const down = k < 0.45 ? ease(k / 0.45) : k < 0.6 ? 1 : 1 - ease((k - 0.6) / 0.4)
      return { pose: { armF: 1, look: 1, blink, extra: 'yoyo', extraA: 5 + down * 3 }, lift: 0 }
    }
    case 'hula':
      return { pose: { cheer: true, eyes: 'happy', dx: -Math.cos(t * 7) * 0.5, extra: 'hoop', extraT: t }, lift: 0 }
    case 'plane': {
      // 뒤로 젖혔다(예비) 휙 던지고, 날아가는 걸 바라본다
      if (u < 0.22) return { pose: { armF: 2, lean: -0.5 * ease(u / 0.22), look: 1, extra: 'plane', extraT: 0 }, lift: 0 }
      const k = seg(u, 0.22, 0.86)
      return { pose: { armF: u < 0.32 ? 0 : u > 0.7 && tick(6) ? 2 : 1, bend: u < 0.32 ? 0.6 : 0, look: 1, lookUp: true, eyes: u > 0.7 ? 'happy' : 'open', extra: k < 1 ? 'plane' : undefined, extraT: 0.3 + k * 0.7 }, lift: 0 }
    }
    case 'gum': {
      // 풍선껌이 커지다 펑! 얼굴에 붙어서 머쓱
      if (u < 0.62) return { pose: { look: 1, sy: 1 + seg(u, 0.08, 0.62) * 0.04, extra: 'gum', extraA: seg(u, 0.08, 0.62) * 3.2 }, lift: 0 }
      if (u < 0.7) return { pose: { eyes: 'wide', armF: 1, armB: 1, extra: 'gum', extraA: -1 }, lift: Math.sin(seg(u, 0.62, 0.7) * Math.PI) * 0.06 }
      return { pose: { eyes: u < 0.84 ? 'wide' : 'happy', blush: u >= 0.84, extra: 'gum', extraA: -2 }, lift: 0 }
    }
    case 'magic': {
      // 요술봉을 휘휘 → 펑! 모자에서 토끼 귀와 별
      const A = seg(u, 0.5, 0.72)
      return {
        pose: { armF: u < 0.5 ? (tick(4) ? 2 : 1) : 2, armB: u > 0.6 ? 2 : 0, look: 1, eyes: u < 0.5 ? 'open' : u < 0.62 ? 'wide' : 'happy', blink: u < 0.5 && blink, extra: 'tophat', extraT: t, extraA: A },
        lift: u > 0.5 && u < 0.6 ? Math.sin(seg(u, 0.5, 0.6) * Math.PI) * 0.06 : 0,
      }
    }
    case 'moonwalk':
      // 앞을 본 채 뒤로 미끄러졌다 돌아온다
      return { pose: { dx: -Math.sin(u * Math.PI) * 2.4, legs: tick(6) ? [1, 0, 1, 0] : [0, 1, 0, 1], lean: -0.3, eyes: 'closed', armF: tick(3) ? 1 : 0, armB: tick(3) ? 0 : 1 }, lift: 0 }
    case 'selfie': {
      // 휴대폰을 내밀고 윙크 — 찰칵!
      const flash = u > 0.5 && u < 0.58
      return {
        pose: { armF: 2, armB: u > 0.3 ? 1 : 0, lean: -0.3 * ease(seg(u, 0.1, 0.3)), eyes: u < 0.3 ? 'open' : u < 0.62 ? 'wink' : 'happy', extra: 'camera', extraA: flash ? 1 : 0 },
        lift: 0,
      }
    }

    /* ---------- 운동·쉼 ---------- */
    case 'squat': {
      // 앉았다(잠깐 버팀) 일어서며 숫자 — 하나, 둘, 셋
      const k = (t * 1.05) % 1
      const down = k < 0.5
      const n = Math.min(3, Math.floor(t * 1.05) + 1)
      return {
        pose: { sit: down, armF: down ? 1 : 0, armB: down ? 1 : 0, eyes: down ? 'closed' : 'open', sy: down ? 0.97 : k < 0.62 ? 1.05 : 1, extra: down ? undefined : 'digit', extraA: n },
        lift: 0,
      }
    }
    case 'lift': {
      // 잡고 → 낑낑 → 번쩍 (버팀) → 내려놓기
      if (u < 0.2) return { pose: { bend: 0.5, armF: -1, armB: -1, extra: 'barbell', extraA: 7 }, lift: 0 }
      if (u < 0.5) return { pose: { eyes: 'closed', armF: 0, armB: 0, dx: tick(20) ? 0.1 : -0.1, sy: 0.97, extra: 'barbell', extraA: 6 }, lift: 0 }
      if (u < 0.6) {
        const k = back(seg(u, 0.5, 0.6), 1.2)
        return { pose: { eyes: 'wide', armF: Math.round(5 * k), armB: Math.round(5 * k), sy: 1.05, extra: 'barbell', extraA: 6 - 8 * k }, lift: 0 }
      }
      if (u < 0.88) return { pose: { eyes: u < 0.7 ? 'wide' : 'happy', armF: 5, armB: 5, sy: 1.03, dx: tick(16) ? 0.08 : -0.08, extra: 'barbell', extraA: -2 }, lift: 0 }
      const k = ease(seg(u, 0.88, 0.96))
      return { pose: { eyes: 'happy', armF: Math.round(5 * (1 - k)), armB: Math.round(5 * (1 - k)), dust: seg(u, 0.94, 1), extra: 'barbell', extraA: -2 + 9 * k }, lift: 0 }
    }
    case 'sidebend': {
      // 한쪽으로 쭉 (버팀) — 반대쪽으로 쭉
      const half = T / 2
      const k = (t % half) / half
      const amt = k < 0.25 ? ease(k / 0.25) : k < 0.7 ? 1 : 1 - ease((k - 0.7) / 0.3)
      const side = t < half ? 1 : -1
      return { pose: { lean: side * amt * 1.3, cheer: amt > 0.3, eyes: amt > 0.8 ? 'closed' : 'open', sy: 1 + amt * 0.05 }, lift: 0 }
    }
    case 'zen':
      // 눈 감고 둥실 떠서 숨만 쉰다
      return {
        pose: { sit: true, eyes: 'closed', sy: 1 + Math.sin(t * 1.2) * 0.02, extra: 'aura', extraT: t },
        lift: ease(seg(u, 0, 0.2)) * (1 - ease(seg(u, 0.86, 1))) * 0.08 + Math.sin(t * 2) * 0.008,
      }
    case 'telescope': {
      // 별을 보다가 별똥별! 눈이 반짝
      const A = seg(u, 0.5, 0.7)
      const wow = u > 0.62
      return {
        pose: { look: 1, lookUp: true, armF: 1, lean: -0.15, eyes: wow ? 'star' : 'open', blink: !wow && blink, extra: 'scope', extraT: t, extraA: A },
        lift: wow && u < 0.74 ? Math.sin(seg(u, 0.62, 0.74) * Math.PI) * 0.06 : 0,
      }
    }
    case 'alarm': {
      // 졸다가 따르릉! 화들짝 → 탁 끄고 기지개
      if (u < 0.2) return { pose: { eyes: 'sleepy', bend: 0.3, extra: 'alarm', extraT: t, extraA: 0 }, lift: 0 }
      if (u < 0.6) return { pose: { eyes: 'wide', armF: 1, armB: 1, extra: 'alarm', extraT: t, extraA: 1 }, lift: u < 0.32 ? Math.sin(seg(u, 0.2, 0.32) * Math.PI) * 0.12 : 0 }
      if (u < 0.7) return { pose: { armF: -1, bend: 0.5, eyes: 'closed', extra: 'alarm', extraT: t, extraA: 0 }, lift: 0 }
      const s = Math.sin(seg(u, 0.7, 1) * Math.PI)
      return { pose: { sy: 1 + s * 0.14, cheer: s > 0.3, eyes: s > 0.4 ? 'closed' : 'happy', extra: 'alarm', extraT: t, extraA: 0 }, lift: 0 }
    }
    case 'sneak': {
      // 몸을 낮추고 한 발씩 살금살금, 가운데서 멈칫 뒤돌아봄
      const still = u > 0.44 && u < 0.58
      const legs: [number, number, number, number] = [0, 0, 0, 0]
      if (!still) legs[Math.floor(t * 4) % 4] = 1
      return { pose: { dx: Math.sin(Math.min(u, 0.44) * Math.PI) * 2 * (u < 0.58 ? 1 : 1 - ease(seg(u, 0.58, 1))), sy: 0.93, legs, look: still ? -1 : 1, eyes: still ? 'wide' : 'open', armF: -1, armB: -1 }, lift: 0 }
    }

    /* ---------- 시무룩 ---------- */
    case 'gloom':
      return { pose: { eyes: tick(0.9) ? 'closed' : 'sleepy', armF: -1, armB: -1, sy: 0.95, bend: 0.2, extra: 'cloud', extraT: t }, lift: 0 }
    case 'dizzy': {
      const s = Math.sin(t * Math.PI * 1.4)
      return { pose: { eyes: 'dizzy', lean: s * 0.7, dx: s * 0.4, legs: tick(3) ? [1, 0, 0, 1] : [0, 1, 1, 0], extra: 'orbit', extraT: t }, lift: 0 }
    }

    /* ---------- 계절 ---------- */
    case 'snowman':
      return {
        pose: { armF: u < 0.8 ? (tick(3) ? 1 : 0) : 2, armB: u > 0.86 ? 2 : 0, look: 1, eyes: u > 0.86 ? 'happy' : 'open', blink, extra: 'snowman', extraT: u },
        lift: u > 0.88 ? Math.sin(seg(u, 0.88, 1) * Math.PI) * 0.06 : 0,
      }
    case 'kite':
      return { pose: { armF: 1, armB: tick(1.5) ? 1 : 0, look: 1, lookUp: true, lean: -0.2 + Math.sin(t * 1.8) * 0.12, blink, extra: 'kite', extraT: t }, lift: 0 }
    case 'tube':
      return { pose: { armF: 2, armB: 2, eyes: 'happy', lean: Math.sin(t * 2) * 0.25, extra: 'tube', extraT: t }, lift: 0.02 + Math.sin(t * 2.4) * 0.015 }
    case 'leaves': {
      // 떨어지는 낙엽을 폴짝폴짝 잡으려다, 한 장이 머리에 살포시
      const k = u < 0.7 ? (u / 0.35) % 1 : 2
      const h = k <= 1 ? hop(k, 0.14) : { lift: 0, sy: 1, sx: 1, dust: undefined }
      return {
        pose: { lookUp: u < 0.7, armF: h.lift > 0 ? 2 : 1, armB: h.lift > 0 ? 2 : 0, sy: h.sy, sx: h.sx, dust: h.dust, eyes: u >= 0.7 ? 'happy' : 'open', extra: 'leaves', extraT: t, extraA: u >= 0.7 ? 1 : 0 },
        lift: h.lift,
      }
    }
    case 'petals':
      return {
        pose: { armF: 1, armB: 1, eyes: u > 0.5 ? 'happy' : 'closed', lean: Math.sin(t * 1.6) * 0.3, extra: 'petals', extraT: t, extraA: u > 0.6 ? 1 : 0, sy: 1 + Math.sin(t * 2) * 0.015 },
        lift: 0,
      }

    /* ---------- 음악 (12/19) ---------- */
    case 'dj': {
      // 덱(ClaudeDesk) DjClawd.kt 를 옮김: 분당 120 박자. 고개 까딱 + 앞손 스크래치, 다섯째 박부터 뒷손 번쩍(음표), 일곱째 박부터 만세
      const beat = t * 2
      const bar = Math.floor(beat) % 8
      const half = Math.floor(beat * 2) % 2 === 0
      const bounce = (1 - Math.cos(beat * 2 * Math.PI)) / 2
      const sy = 1 - 0.05 * bounce
      const lean = Math.sin(beat * Math.PI) * 0.25
      if (bar >= 6) return { pose: { cheer: true, eyes: 'happy', sy, extra: 'djdeck', extraT: t, extraA: 1 }, lift: 0 }
      if (bar >= 4) return { pose: { armF: half ? 0 : 1, armB: 2, eyes: 'happy', sy, lean, extra: 'djdeck', extraT: t, extraA: 1 }, lift: 0 }
      return { pose: { armF: half ? 0 : 1, armB: 0, look: 1, eyes: bar === 1 ? 'happy' : 'open', blink, sy, lean, extra: 'djdeck', extraT: t, extraA: 0 }, lift: 0 }
    }
    case 'disco': {
      // 미러볼 아래 디스코: 앞손으로 하늘 찌르기(armF 5 = 머리 위로 쭉)와 내리기를 박자마다, 엉덩이는 좌우로. 처음엔 살짝 웅크렸다가, 끝은 찌른 채 윙크로 멈춤
      const beat = t * 2.5
      const b = Math.floor(beat)
      if (u < 0.08) return { pose: { sy: 0.92, lean: -0.3, eyes: 'closed', extra: 'discoball', extraT: t, extraA: 0 }, lift: 0 }
      if (u > 0.84) return { pose: { armF: 5, armB: -1, lean: 0.35, eyes: 'wink', sy: 1.04, extra: 'discoball', extraT: t, extraA: b }, lift: 0 }
      const up = b % 2 === 0
      const sway = Math.sin(beat * Math.PI)
      return {
        pose: { armF: up ? 5 : -1, armB: up ? -1 : 2, lean: up ? 0.35 : -0.25, dx: sway * 0.5, legs: up ? [1, 0, 1, 0] : [0, 1, 0, 1], eyes: 'happy', extra: 'discoball', extraT: t, extraA: b },
        lift: Math.abs(sway) * 0.03,
      }
    }
  }
}
