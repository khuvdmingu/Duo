import type { HomeTop } from '@/features/today/todayData'
import type { SchedCard } from '@/srs/scheduler'
import type { Character, CharKind, ClawdOutfit } from '@/components/clawd'
import type { ClawdSkin } from '@/components/clawdLooks'
import type { PlantFlower, PlantPot } from '@/components/plant'
import type { PlantDeco, PlantKind, PotGlaze, PotShape } from '@/components/plantMore'

/** Oxford 5000 의 CEFR 수준. null = 목록 밖 단어(직접 추가 등) */
export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1'
/** 문제 모양 (12/9): 자동 · 카드만 · 빈칸으로 */
export type QuizMode = 'auto' | 'card' | 'fill'
export const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1']

/**
 * seed   : 앱에 들어 있는 시작용 단어 (수준은 임시값, Oxford 목록을 넣으면 덮어씀)
 * oxford : Oxford 3000/5000
 * opal   : Oxford Phrasal Academic Lexicon
 * user   : Arno 등에서 만나 직접 넣은 단어
 */
export type Source = 'seed' | 'oxford' | 'opal' | 'user'

/** 카드 종류. sense = 대표 뜻이 아닌 다른 뜻(다른 품사) 하나만 묻는 카드 — 「모름」을 누른 뜻만 만든다 */
export type Skill = 'meaning' | 'spelling' | 'listening' | 'sense'
/** 새 단어를 소개할 때 만드는 카드 */
export const SKILLS: Skill[] = ['meaning', 'spelling', 'listening']
/** 통계·섞어 풀기에 쓰는 모든 카드 종류 */
export const CARD_KINDS: Skill[] = ['meaning', 'spelling', 'listening', 'sense']

export interface Example {
  /** 목표 단어를 [대괄호]로 표시. 예: "They had to [abandon] the car." */
  en: string
  ko?: string
  /** 몇 번째 뜻의 예문인가 (12/9 D2): 0 = 대표 뜻(ko), 1 = moreSenses[0] … 없으면 0 */
  s?: number
  /** 12/10 K1: 내가 직접 넣은 문장 (단어 넣기). 앱 자료가 바뀌어도 이것만 남긴다. 그 전 자료는 「해석 없음」으로 가른다 */
  user?: boolean
}

export type WordStatus = 'new' | 'learning' | 'known' | 'suspended'

export interface Word {
  id: string // `${lemma}#${pos}`
  lemma: string
  pos: string
  /** 품사 목록 (첫째가 주품사 pos). 단어 원본 DB 의 pos */
  posList?: string[]
  /** 주제·성격 태그 (data/lexicon/tags.json 의 key) */
  tags?: string[]
  /** 그림에 얹는 움직임 틀 (data/lexicon/motions.json 의 key) */
  motion?: string
  level: Level | null
  /** 대표 뜻 (가장 많이 쓰이는 뜻). 뜻 카드는 이 뜻을 기준으로 채점한다 */
  ko: string
  /** Oxford 목록: 3000 = 핵심(가장 중요한 3천), 5000 = 확장 (단어장 「중요도」 필터) */
  oxList?: '3000' | '5000'
  /** 나머지 뜻, 많이 쓰이는 순서. 품사가 다르면 pos 를 따로 적는다. f: 얼마나 자주 쓰이나 (12/31, 1 자주 · 2 가끔 · 3 드묾, 없으면 가끔으로 본다. srs/pos.ts) */
  moreSenses?: { ko: string; pos?: string; f?: 1 | 2 | 3 }[]
  examples: Example[]
  /** 퀴즈 전용 문장: 빈칸 퀴즈에만 쓰고 단어 카드엔 안 보인다 (본 예문을 외워서 맞히지 않게) */
  quiz?: Example[]
  /** 철자가 헷갈리는 짝 단어 id (build-words 가 계산, 「헷갈리는 철자」 연습) */
  conf?: string[]
  /** 의미 묶음 번호 (clusters.json, 이름은 semLabels.generated.json) · 뜻이 가까운 단어 id 3개 */
  sem?: number
  nn?: string[]
  forms?: string[]
  /** 자주 붙는 말(연어) 2~3개 (12/11): en 은 목표 단어를 [ ] 로 한 번 감싼 덩어리(make a [decision]), ko 는 짧은 뜻 */
  collocations?: { en: string; ko: string }[]
  /**
   * 기억 고리 (12/11, AI 가 쓴 것): 단어 모양에서 대표 뜻을 떠올리는 한 줄.
   * sound = 소리 연상(키워드법, 어원 아님) · part = 아는 조각으로 쪼개기 · scene = 장면 · pair = 아는 말과 짝 · ko = 외래어·한국어와 잇기.
   * 내가 직접 쓰는 연상 문장은 mnemonic (이건 단어 자료라 다시 넣으면 바뀐다)
   */
  hook?: { type: 'sound' | 'part' | 'scene' | 'pair' | 'ko'; ko: string }
  /** 영영 풀이 (12/11): 대표 뜻을 쉬운 영어 한 줄로 (DET 는 영어로만 묻는다) */
  def?: string
  /**
   * 한국어 외래어 (12/9): ko = 한글 표기(컨셉), same = 한국에서 쓰는 뜻이 대표 뜻과 같은가.
   * same 이 false 면 note = 한국에서 쓰는 뜻. 그중 ff(콩글리시) = 그 뜻이 이 영어 단어의 뜻이 아님(loyalty 「로열티」=저작권 사용료)
   * → ff 만 뜻 확인 4지선다의 틀린 보기로 쓴다 (bug 「버그」=프로그램 오류처럼 영어에도 있는 다른 뜻은 틀린 보기가 될 수 없다)
   */
  loan?: { ko: string; same: boolean; note?: string; ff?: boolean }
  /** 빈도: 같은 수준 평균보다 얼마나 흔한가 (Zipf 차, + 흔함). 빌드가 단어 원본의 freq 로 셈 (12/9 C6, 빈도 자료를 넣기 전엔 없음) */
  fz?: number
  /**
   * 연상용 그림 (한글 뜻·예문과 같이 보여 준다)
   * scene    : 단어 뜻이 드러나는 장면 (구체어 위주)
   * mnemonic : 소리·모양 연상 그림 (자꾸 틀리는 단어용)
   */
  image?: {
    src: string
    kind: 'scene' | 'mnemonic'
    /** 그림 단서 등급 (12/11): 한글 뜻 없이 그림만 보고 이 단어가 떠오르나. 2 = 거의 정해짐 · 1 = 실마리 · 0 = 비유일 뿐. 2 만 「그림으로 묻기」에 쓴다 (srs/picture.ts) */
    cue?: number
  }
  /** 두 컷 이야기 그림 [앞 컷, 뒤 컷] (public/img/story/…) — 있으면 image 대신 넘겨 보여 준다 */
  story?: string[]
  /** 둘째 뜻 그림 (12/12): { 뜻 번호: 그림 } — 뜻 번호는 예문 s 와 같다(1 = moreSenses[0]). 「다른 뜻」 카드와 뜻 목록에 쓴다 */
  senseImg?: Record<string, string>
  /** 밈 그림 (12/13, 그림 스타일 「밈」·「둘 다 랜덤」에서 씀): public/img/meme/<id>.webp — 감정·태도 형용사만 */
  memeImg?: string
  /** 연상 문장 (예: "abandon - 어! 밴(van)을 버리고 도망") */
  mnemonic?: string
  /**
   * Claude 에게 받은 외우는 법 (12/22, lib/aiNotes.ts). 자꾸 틀리는 단어를 양식과 함께 물어보고, 받은 답을 설정에서 넣으면
   * 카드 뒷면 · 오답노트 · 단어 상세에 나온다. 내 기록 쪽 칸이라 단어 자료를 다시 넣어도 남고 백업에 실린다
   */
  aiNote?: AiNote
  /** 어원 (확실한 것만): 조각(접두사·어근·접미사)과 한 줄 이야기 — 뜻을 논리로 이해하게 */
  etym?: { type: 'morpheme' | 'compound' | 'history' | 'shift'; parts?: { text: string; ko: string }[]; ko: string; story?: string }
  /** 같은 어원 단어 (흔한 것 2~4개) */
  family?: string[]
  /** 불규칙 변화: verb = [과거, 과거분사], plural = [복수], compare = [비교급, 최상급]. 「a/b」는 둘 다 됨 */
  irr?: { kind: 'verb' | 'plural' | 'compare'; forms: string[] }
  /** 유의어·반의어 (대표 뜻 기준, 흔한 말 위주) */
  syn?: string[]
  ant?: string[]
  /** syn·ant 와 같은 순서의 짧은 한글 뜻 (없으면 빈 글자) */
  synKo?: string[]
  antKo?: string[]
  source: Source
  /** 단어장에서 뜻·예문을 직접 고쳤으면 true. 단어 데이터를 다시 넣어도 덮어쓰지 않는다 */
  userEdited?: boolean
  /**
   * 직접 고친 단어: 뜻 자리마다(0 = 대표 뜻) 고치기 전 처음 뜻 글 (12/24, data/senses.ts).
   * 말을 바꿔 적은 뜻도 앱 자료의 어느 뜻인지 알아야 자료를 다시 넣을 때 그림이 제 뜻을 찾아간다. 앱 자료에 없는 칸이라 백업에 그대로 담긴다
   */
  senseFrom?: string[]
  /** 단어장에서 「학습에서 빼기」 하기 전 상태 (Duet T3). 다시 넣을 때 되살린다 */
  suspendedFrom?: Exclude<WordStatus, 'suspended'>
  status: WordStatus
  /** 처음 만났을 때 내가 고른 것(알아요 / 외울게요). 「고른 단어」 화면에서 보고 바꾼다 */
  decision?: Decision
  /**
   * 아는 단어 거르기(5천 개 1차 분류) 결과. ok = 맞았어요(아는 단어로 뺌),
   * false = 틀렸어요·모름 → 「먼저 외울 단어」: 새 단어를 배울 때 이 단어부터 나온다.
   * decision 과 따로 두는 건, 아직 배우지 않은 단어를 「외운 단어」 수에 넣지 않기 위해서
   */
  /** at = 언제(날짜·시각), ms = 뜻을 떠올려 답하기까지 걸린 시간 */
  /** bulk: 빠른 거르기로 한꺼번에 뺐으면 그 기록 id (FilterBatch.id, 12/8 전에는 true) */
  screened?: { at: number; ok: boolean; ms?: number; bulk?: boolean | string }
  /**
   * 다른 품사를 물어본 기록 (12/23, srs/pos.ts). 대표 뜻이 단단해지면 뜻이 다른 다른 품사 뜻(s:뜻 글)이나
   * 뜻 줄기가 같은 다른 품사 줄(w:단어 id)을 한 번 묻는다. 한 번 물은 것은 다시 묻지 않는다.
   * ok = 그 뜻을 안다 (물었을 때 알았거나, 그 뜻 카드가 자리 잡음). 빈칸 문장에 그 뜻 예문을 섞어 낼 때 본다.
   * 내 진도 칸이라 백업에 그대로 담긴다 (load.ts CONTENT_KEYS 에 넣지 않는다)
   */
  posAsk?: PosAsked[]
  /** 작을수록 먼저 나온다. 직접 넣은 단어는 음수로 맨 앞 */
  priority: number
  addedAt: number
  introducedAt?: number
  /** 「당분간 안 보기」로 미룬 날짜 (이때까지 복습에 안 나옴, 단어장 거르기용) */
  snoozeUntil?: number
}

/**
 * 내가 고른 것: known = 알아요, learn = 외울게요
 * via: intro(학습 중 새 단어 카드) · check(아는 단어 거르기) · words(단어장) · list(고른 단어 화면에서 바꿈) · reading(지문) · today(몇 년 전 오늘, 12/23)
 *      pos(익힌 단어의 다른 품사 줄을 물어서 알았음, 12/23 srs/posAsk.ts)
 */
export interface Decision {
  kind: 'known' | 'learn'
  at: number
  via: 'intro' | 'check' | 'words' | 'list' | 'reading' | 'today' | 'pos'
  /** 「알아요」로 뺀 단어를 진짜 아는지 확인한 결과 (뜻 카드 첫 복습 · 아는 단어 확인 퀴즈) */
  check?: { at: number; ok: boolean }
  /** 졸업 뒤 33일 재확인 결과 (12/10 결정 ⑩: 첫 확인 통과가 굳어 재확인에서 틀려도 통과로 세던 것) */
  recheck?: { at: number; ok: boolean }
}

/** 다른 품사를 물어본 기록 한 줄 (Word.posAsk) */
export interface PosAsked {
  /** s:뜻 글 = 이 단어의 다른 품사 뜻 · w:단어 id = 같은 표제어의 다른 품사 줄 */
  k: string
  at: number
  ok: boolean
  /** 물었을 때는 몰라서 「다른 뜻」 카드를 만들었고, 그 카드가 자리 잡아 ok 로 바뀐 시각 (12/25).
   *  at 은 처음 물은 시각 그대로 둔다: 기록 되돌리기가 「그 기간에 물어서 만든 카드」를 찾을 수 있게 */
  okAt?: number
}

export interface CardRow {
  id: string // `${wordId}|${skill}`
  wordId: string
  skill: Skill
  /** skill 이 sense 일 때: moreSenses 의 몇 번째 뜻인가 (0부터) */
  sense?: number
  unlocked: 0 | 1
  due: number // 색인용 ms
  fsrs: SchedCard
  /** 12/10 P5: 뜻을 자꾸 잊어 쉬게 한 빈칸·듣기 카드 — 잊은 시각. 그날 뒤 다른 날 뜻을 맞혀 안정도 4일이 되면 연다 */
  pausedAt?: number
  /** 12/10 S2: 「뜻은 알았음 · 철자만 틀림」으로 직접 연 빈칸 카드 (옮기기가 「원래 앎」이라고 다시 잠그지 않게) */
  openedBy?: 'miss'
  /** 12/10 결정 ⑩: 졸업시킨 때 (안정도를 33일로 올렸다). 재확인에서 틀리면 그 안정도를 버린다 */
  grad?: number
  /** 12/27: 빈칸 카드를 한 번이라도 맞혔다. 그다음부터 고르기 대신 직접 쓴다 (session.ts askByChoice) */
  spelled?: 1
  /** 12/11 그림으로 묻기: 그림 문제에서 한글 뜻을 잇달아 열어 본 횟수. 2번이면 이 카드는 다시 한글 뜻으로 낸다 (srs/picture.ts) */
  picPeek?: number
}

/** 글꼴을 쓸 곳: 아래 메뉴 네 탭 + 학습 + 설정 (lib/appFont.ts) */
export type FontArea = 'home' | 'study' | 'practice' | 'hear' | 'records' | 'settings'

export interface LogRow {
  id?: number
  cardId: string
  wordId: string
  skill: Skill
  at: number
  rating: number
  correct: boolean
  ms: number
  /** 슬라이더로 채점했을 때의 0~100 값 */
  confidence?: number
  /** 힌트를 보고 답함 (복습 정답률에서 뺀다 — 말해보카 규칙) */
  hint?: boolean
  /** 복습일이 지난 날 이전이었음 = 재도전 (복습 정답률에서 뺀다) */
  overdue?: boolean
  /** 입력형 카드에서 틀렸을 때 내가 쓴 답 (자주 틀리는 철자 보기) */
  typed?: string
  /*
   * 12/9 (D6): 간격 반복을 내 기록에 맞추고 「목표 기억률 대 실제」를 견주려고 더 남긴다. 그 전 기록에는 없다.
   */
  /** 답하기 직전 FSRS 가 예측한 기억률 0~1 (처음 보는 카드는 없음) */
  r?: number
  /** 답하기 직전 기억 안정도(일) (처음 보는 카드는 없음) */
  s?: number
  /** 낸 꼴 — 같은 카드도 꼴에 따라 어렵기가 다르다 */
  fmt?: LogFormat
  /** 보여 준 예문: e2 = examples[2], q0 = quiz[0] (예문이 없으면 없음) */
  ex?: string
  /** 판 번호 = 학습 화면을 연 시각(ms). 같은 판의 답은 같은 값 (예전엔 20분 틈으로 추정) */
  sess?: number
  /** 12/10 P1: 첫 답이라 「바로 앎」을 「알았음」으로 낮춰 넣었다 (rating 은 낮춘 값) */
  capped?: boolean
  /** 12/24 폴더블: 답할 때의 창. n = 접은 화면이나 보통 폰, w = 펼친 화면 (타자 속도를 나중에 견주려고) */
  win?: 'n' | 'w'
  /** 12/24 이 카드를 푸는 동안 접거나 폈다 (ms 에서 멈춘 시간은 빠져 있다) */
  turned?: boolean
  /** 12/11 그림으로 묻기: 1 = 그림만 보고 답함 · 2 = 「한글 뜻 보기」를 누르고 답함 (한글 뜻으로 낸 문제에는 없음) */
  pic?: 1 | 2
}

/**
 * 답 기록의 낸 꼴: card = 뜻 카드(뒤집기·슬라이더) · fill = 뜻 카드를 단어 채우기로 · choice = 맞는 철자 고르기 ·
 * type = 빈칸 문장에 쓰기 · listen = 듣고 쓰기 · check = 「알아요」 확인 4지선다 · split = 단어 채우기에서 뜻은 알고 철자만 틀림 ·
 * confuse = 헷갈리는 철자 구분 연습
 */
export type LogFormat = 'card' | 'fill' | 'choice' | 'type' | 'listen' | 'check' | 'split' | 'confuse'

export interface Settings {
  examDate: string // YYYY-MM-DD
  targetScore: number
  /** 단기 목표: goalDate 까지 목표 단어의 goalRatio 를 안다 */
  goalDate: string
  goalRatio: number
  goalLevels: Level[]
  /** auto = 목표 날짜에 맞춰 하루 새 단어 수를 계산 */
  dailyNewMode: 'auto' | 'fixed'
  dailyNew: number
  speechRate: number
  /** 카드 넘기기 방식 (slider: 뜻 카드를 0~100 슬라이더로 채점) */
  inputStyle: 'swipe' | 'buttons' | 'both' | 'slider'
  /** 빈칸 문장 힌트: det = 앞 글자 절반 보여 주기(DET Fill in the Blanks 형식) · length = 글자 수만 · none = 숨김 */
  clozeHint: 'det' | 'length' | 'none'
  /** 뜻 카드 복습을 어떻게 낼지: 카드(뜻 떠올리고 뒤집기) · 단어 채우기(DET 처럼 예문 빈칸에 쓰기) */
  reviewQuiz?: 'card' | 'fill'
  /** 그림으로 묻기 (12/11, srs/picture.ts): 빈칸 문장 카드에서 그림이 또렷한 단어는 한글 뜻 대신 그림을 먼저 보여 준다. 기본 끔 */
  pictureQuiz?: boolean
  /** 사진 보고 말하기 (12/24, features/speak): 연습 탭에 입구를 보인다. 실험이라 기본 끔 */
  speakTrain?: boolean
  /** 다른 품사 물어보기 (12/23, srs/pos.ts): 대표 뜻이 단단해지면 다른 품사일 때의 뜻을 한 번 묻는다. 기본 켬 (false 일 때만 끔) */
  posAsk?: boolean
  /** 나머지 뜻 물어보기 (12/31, srs/depth.ts): goal = 목표를 채운 뒤에(기본) · now = 지금부터 · off = 묻지 않음. 없으면 posAsk 를 따른다 (false 면 off) */
  senseMode?: 'goal' | 'now' | 'off'
  /** 그림 스타일 (12/13, lib/imageStyle.ts): base = 기본 그림 · meme = 밈 캐릭터 그림 · mix = 둘 다 랜덤. 밈 그림이 없는 곳은 기본 그림 */
  imageStyle?: 'base' | 'meme' | 'mix'
  /** 문제 모양 (12/9, srs/quizMode.ts): 자동 · 카드만 · 빈칸으로. 시작 창과 학습 중 칩에서 고른다. 없으면 reviewQuiz 를 따른다 */
  quizMode?: QuizMode
  /** 아는 단어 거르기 한 판 개수: auto = 내 거르기 속도로 5분쯤, 숫자 = 직접 정한 개수 */
  screenBatch?: 'auto' | number
  /** 화면·위젯에서 노는 캐릭터: 키위 · Clawd(Claude Code 의 주황 캐릭터) */
  /** 대표 캐릭터 (위젯·글 속 이름). 홈 친구 목록 party 의 첫 친구와 같게 둔다 */
  character?: Character
  /** 홈 친구 (12/8): 캐릭터마다 마릿수. 고른 순서대로 무대에 선다 (최대 6, 화분이는 하나) */
  party?: { kind: CharKind; n: number }[]
  /** 클라드 꾸미기 (12/8): 자동(공부 보상·계절) · 안 함 · 하나 골라 고정 */
  clawdOutfit?: 'auto' | 'none' | ClawdOutfit
  /** 클라드 색과 무늬 (12/12, 없으면 기본 주황) */
  clawdSkin?: ClawdSkin
  /** 입체 모습 (12/12): 클라드와 친구들은 뒤쪽 옆면, 화분이는 오른쪽 옆면이 보인다. 기본 끔 */
  charDepth?: boolean
  /** 움직임 그림 (12/23): 촘촘하게(기본) = 스케이트 · 눈썰매 · 눈사람 · 편지처럼 장면이 있는 몸짓을 반 칸으로 그린다. false = 단순하게(큰 칸) */
  fineMoves?: boolean
  /** 연말 트리 (12/23): 12월 1일~1월 7일에 홈 무대 구석에 선다. 기본 켬, false 면 안 세운다 */
  yearTree?: boolean
  /** 화분이 화분 색 · 꽃 색 · 계절 (자동 = 달마다 봄 꽃잎·여름 열매·가을 단풍·겨울 눈) */
  plantPot?: PlantPot
  plantFlower?: PlantFlower
  plantSeason?: 'auto' | 'none'
  /** 화분이 나무 종류 · 화분 모양 · 유약 무늬 · 장식 (12/12). 장식 자동 = 달마다 (12월 전구와 별 …) */
  plantKind?: PlantKind
  plantShape?: PotShape
  plantGlaze?: PotGlaze
  plantDeco?: 'auto' | 'none' | PlantDeco
  /** 홈 친구 수: auto = 공부할수록 1→2→3, 숫자면 늘 그만큼 */
  friends?: 'auto' | 1 | 2 | 3
  /** 홈 맨 위 (12/21, features/today): quote = 응원과 명언(기본) · media = 방송과 미디어의 오늘 · history = 역사적 사건 · mix = 번갈아 */
  homeTop?: HomeTop
  /** 홈 무대 날씨: live = 고른 도시의 지금 날씨(Open-Meteo) · random = 「계절에 맞게」(예전 이름 그대로 둠) · pick = 직접 고르기(12/9) · off */
  weatherMode?: 'live' | 'random' | 'pick' | 'off'
  /** 직접 고른 무대 날씨 (weatherMode pick) */
  weatherPick?: 'snow' | 'rain' | 'wind'
  /** 실시간 날씨 도시 (lib/weather.ts CITIES) */
  weatherCity?: string
  /** 학습 중 떠 있는 친구: 위치(위 가운데 · 오른쪽 위 · 왼쪽 아래 · 끄기)와 나오는 때(늘 · 반응할 때만) */
  buddyPos?: 'top' | 'right' | 'left' | 'off'
  buddyShow?: 'always' | 'react'
  /** 앱 아이콘 24종 (안드로이드 activity-alias, native/widget.ts APP_ICONS) */
  appIcon?:
    | 'clawd1' | 'clawd4' | 'clawd5' | 'clawd6' | 'clawd7' | 'clawd8' | 'clawd9' | 'clawd10' | 'clawd11' | 'clawd12' | 'clawd13' | 'clawd14'
    | 'kiwi1' | 'kiwi4' | 'kiwi5' | 'kiwi6' | 'kiwi7' | 'kiwi8' | 'kiwi9' | 'kiwi10'
    | 'letter1' | 'letter2' | 'letter3' | 'letter4'
  /** 자연스러운 발음(Kokoro 로 미리 만든 음성) 쓰기 — 기본 켬 */
  naturalVoice?: boolean
  /** 자연스러운 발음 목소리: 여자 · 남자 · 번갈아 (12/7) */
  voiceGender?: 'female' | 'male' | 'mix'
  /** 배경음악: 시간대 자동(낮·밤) · 직접 고르기(pick, 12/8) · 끄기 (낮 곡·밤 곡은 예전 설정), 크기 0~1 */
  bgm?: 'auto' | 'pick' | 'day' | 'night' | 'off'
  bgmVolume?: number
  /** 배경음악 크기 고정: 발음이 나와도 음악을 줄이지 않는다 (학습 화면·듣기 모드 둘 다, 12/11) */
  bgmSteady?: boolean
  /** 배경음악을 끄기 전 방식 (켜고 끄기 단추로 다시 켤 때) · 마지막으로 켜고 끈 때 (위젯과 맞추기) */
  bgmPrev?: 'auto' | 'pick' | 'day' | 'night'
  bgmAt?: number
  /** 배경음악에서 뺀 곡 번호 (설정 → 배경음악 → 곡 고르기, 12/8) */
  bgmSkip?: string[]
  /** 직접 고르기에서 고른 곡 번호 (12/8, 시간대 자동의 bgmSkip 과 따로) */
  bgmPick?: string[]
  /** 카드가 나올 때 발음 같이 듣기 (학습·아는 단어 거르기 윗줄 「발음」 단추, 기본 켬, 12/11) */
  autoSpeak?: boolean
  /** 학습 화면 「소리 끄기」: 효과음·자동 발음 끔 */
  muted?: boolean
  /** 이어폰 없으면 소리 끄기 (12/9, 안드로이드): 시작할 때 이어폰이 없으면 끄고, 공부 중 빠지면 끄고 다시 끼면 켠다. 없으면 켬 */
  soundByHeadset?: boolean
  /** 저녁에는 소리 켜 두기 (12/22): 고른 시각(시, 없으면 20)부터 새벽 5시까지 이어폰이 없어도 소리를 끄지 않는다. 없으면 끔. 규칙은 lib/headsetRule.ts */
  eveningSound?: boolean
  eveningSoundFrom?: number
  /** 연속 학습 목표 일수 (말해보카 연속 학습 목표). 없으면 30 */
  streakGoal?: number
  /** 설정 화면 설명 보이기 (말해보카 「도움말 보기」). 없으면 켬 */
  showHelp?: boolean
  /** 틀린 철자 보기: 내가 쓴 단어에서 정답과 다른 글자 표시. 없으면 켬 */
  showSpellDiff?: boolean
  /**
   * 복습 단어 비율 (말해보카): normal = 복습이 많아도 새 단어가 최소 25% ·
   * custom = reviewRatio 만큼까지 복습 · reviewOnly = 새 단어 없이 복습만 ·
   * reviewFirst = 복습 위주(하루 새 단어 목표에서 오늘 복습 장수를 뺀 만큼만 새 단어)
   */
  reviewMode?: 'normal' | 'custom' | 'reviewOnly' | 'reviewFirst'
  /** custom 일 때 한 판 중 복습 비율 0.3~0.9 */
  reviewRatio?: number
  /** 새 단어 난이도: easy = 목표 수준 중 쉬운 쪽부터 · normal = 섞어서 · hard = 어려운 쪽부터 */
  newDifficulty?: 'easy' | 'normal' | 'hard'
  /** 자동으로 고르는 발음 억양 */
  accent?: 'us' | 'gb' | 'any'
  /** 발음 음성 크기 0.2~1 */
  voiceVolume?: number
  /** 효과음 크기 0~1 */
  sfxVolume?: number
  /** 진동 (정답·연속 정답·목표 달성). 없으면 켬 */
  haptics?: boolean
  /**
   * 내 수준을 직접 정함: 어휘 등급 이름(입문·A1·…·C2). 없으면 자동(어휘량 재기 결과).
   * 내 어휘 위치 계산의 바탕이 되고, 새 단어를 어느 수준부터 꺼낼지 정한다
   */
  myGrade?: string
  /**
   * 예전에 본 시험 점수 (12/7): 실력 모델·어휘 위치의 출발값과 「빠른 거르기」에 쓴다 (srs/scoreLevel.ts).
   * det = 그냥 봤을 때, detBest = 최고점, *At = 'YYYY-MM'
   */
  testScores?: { det?: number; detBest?: number; detAt?: string; toeic?: number; toeicAt?: string }
  /** 내 기록으로 새 단어 순서 맞추기 (srs/model.ts) — 기본 켬 */
  adaptive?: boolean
  /** 홈에서 내 어휘 위치(점수·상위 %) 숨기기. 공부·거르기 끝 화면의 점수 변화는 그대로 보인다 */
  hideRank?: boolean
  /** 발음 음성 이름 (없으면 가장 자연스러운 영어 음성을 자동으로) */
  voiceName?: string
  /** 한 바퀴 새 단어 수: 이만큼 먼저 훑어 분류하고, 끝나면 「외울게요」 단어를 섞어서 떠올린다 */
  roundSize: 10 | 20 | 40
  /** 아래 메뉴 이름표 (12/19): 그림 아래 「오늘·연습·학습·듣기·기록」 글자. 없으면 끔 (12/19 밤 사용자: 「기본은 이름 없는 걸로」) */
  navLabels?: boolean
  /** 화면 모양 (12/25, lib/uiLook.ts): duo = 기본, ios = 애플 화면 지침(HIG)에 맞춘 모양. 없으면 기본 */
  uiLook?: 'duo' | 'ios'
  /** 앱 글자 크기 % (12/19 접근성, lib/textScale.ts). 없으면 100 */
  textScale?: 90 | 100 | 115 | 130 | 150
  /** 앱 글꼴 (12/22, lib/appFont.ts 의 key, 내 글꼴 파일은 my:번호). 없으면 Pretendard */
  font?: string
  /** 그 글꼴을 쓸 곳. 없으면 앱 전체 */
  fontAreas?: FontArea[]
  /** 영어 단어와 예문에도 쓰기. 없으면 켬 */
  fontWord?: boolean
  /** 빈칸 쓰기 시간 (12/19 접근성): normal = 20초(DET) · long = 40초 · off = 제한 없음. 없으면 normal */
  spellTime?: 'normal' | 'long' | 'off'
  /** 실험실 (12/8, src/fun/lab.ts): 재미 UX 실험 기능 켜기·끄기. 없으면 모두 끔 */
  lab?: Partial<Record<'streak' | 'progress' | 'pack' | 'bet' | 'dex' | 'hype' | 'meme' | 'boss' | 'finale' | 'next' | 'riddle', boolean>>
  /** 주접 채팅 말투 (12/22, src/fun/tones): 여러 개면 반응마다 섞여 나온다. 없으면 인방만 */
  hypeTones?: ('live' | 'mbti' | 'fan' | 'soccer' | 'court' | 'shopping')[]
  /** 주접 채팅 줄 앞 픽셀 프로필 (12/22, src/fun/emote.ts). 없으면 보임 */
  hypeFace?: boolean
  /** 도파민 모드 움직임 (12/25, src/fun/fine). 없으면 촘촘하게, 'simple' 이면 예전처럼 간단하게 */
  labMotion?: 'simple'
  /** 매일 복습 알림 (안드로이드 앱에서만) */
  reminderOn: boolean
  reminderTime: string // HH:MM
}

export const DEFAULT_SETTINGS: Settings = {
  reminderOn: true,
  reminderTime: '21:00',
  inputStyle: 'swipe',
  roundSize: 20,
  clozeHint: 'det',
  examDate: '2027-10-01',
  targetScore: 135,
  goalDate: '2027-01-31',
  goalRatio: 0.8,
  goalLevels: ['B2', 'C1'],
  // 12/6 사용자: 하루 44개(자동 계산) 대신 50개로 — 쉬는 날이 있어도 1월 말 목표에 여유
  dailyNewMode: 'fixed',
  dailyNew: 50,
  speechRate: 0.9,
}

/** "안다"의 기준: 뜻 카드 기억 안정도(일). 7 = 일주일 뒤에도 90% 확률로 떠올림 */
export const KNOWN_STABILITY_DAYS = 7

/**
 * 빠른 거르기 기록 (12/8, db.batches): 수준 하나를 한꺼번에 거른 한 번.
 * 언제·무엇을 근거로(어휘량 재기·시험 점수)·표본 몇 개 중 몇 개·몇 단어를 뺐는지, 되돌렸으면 언제·왜·몇 개.
 * 뺀 단어는 Word.screened.bulk 에 이 id 를 남긴다 → 어휘량을 다시 재서 수준이 낮아지면 이 기록으로 뺀 단어를 되돌린다
 */
export interface FilterBatch {
  id: string
  at: number
  level: Level
  /** 12/12: 그 수준의 흔한 절반만 뺀 기록 (없으면 수준 전체) */
  band?: 'hi'
  source: 'placement' | 'scores'
  /** 근거가 된 어휘량 재기의 시각 (점수면 없음) · 화면에 보일 근거 이름 */
  sourceAt?: number
  sourceLabel: string
  /** 그 근거에서 본 이 수준의 정답률 (어휘량 재기일 때) */
  sourceRate?: number
  asked: number
  ok: number
  passed: boolean
  /** 한꺼번에 아는 단어로 뺀 수 */
  words: number
  /** applied = 적용 중 · failed = 표본에서 통과 못 함 · reverted = 되돌림 */
  state: 'applied' | 'failed' | 'reverted'
  revertedAt?: number
  revertReason?: 'placement' | 'checks' | 'manual'
  revertedWords?: number
}

export interface PlacementResult {
  at: number
  /** 이 재기로 수준이 낮아져 되돌린 빠른 거르기 (수준·단어 수·그때 정답률) */
  reverted?: { level: Level; words: number; rate: number }[]
  /** 수준별 보정 정답률 0~1 */
  levels: Partial<Record<Level, number>>
  falseAlarm: number
  startLevel: Level
  estimatedWords: number | null
  /** 뜻 확인: 안다고 한 단어 중 뜻까지 맞힌 수 (이 비율만큼 수준별 점수를 낮췄다) */
  meaningCheck?: { asked: number; correct: number; /** 12/12: 위험한 답(망설였거나 어려운 단어) · 또렷한 답에서 [물은 수, 맞힌 수] */ risky?: [number, number]; clear?: [number, number] }
  /** 중간에 저장하고 나간 재기 (이걸로는 빠른 거르기를 되돌리지 않는다, 12/10) */
  partial?: boolean
  /** 12/10 결정 ⑤: 이번 재기에서 낮게 나온 수준의 한꺼번에 뺀 단어 (확인 전 수) — 결과 화면이 되돌릴지 묻는다 */
  lowBatches?: { level: Level; words: number; rate: number }[]
  /** 추정 어휘량의 95% 범위 ± (12/10 R5) */
  estimatedRange?: number
  /** 문항별 답 [단어 id(가짜는 ~글자), 안다 1/0, ms] (12/10 R5) */
  items?: [string, 0 | 1, number][]
}

/** Claude 에게 받은 외우는 법 한 단어 몫 (Word.aiNote). 글자 수 상한과 읽는 법은 lib/aiNotes.ts */
export interface AiNote {
  /** 앱에 넣은 때 */
  at: number
  /** 외우는 요령 한 줄 */
  tip: string
  /** 내가 왜 틀리는지 한 줄 */
  why?: string
  /** 헷갈리는 말과의 차이 (많아야 2개) */
  vs?: { w: string; diff: string }[]
  /** 맞는 문장 o, 틀린 문장 x (영어) */
  ox?: { o: string; x: string }
  /** 예문 하나와 해석 */
  ex?: { en: string; ko: string }
}
