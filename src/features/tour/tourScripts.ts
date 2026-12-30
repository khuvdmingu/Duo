import type { CoachStep } from '@/fun/Coach'
import { Capacitor } from '@capacitor/core'
import { yearTree } from '@/components/stageTree'
import type { Tab } from '@/components/NavBar'
import type { Sec } from '@/features/settings/SettingsScreen'

/*
 * 자리마다 한 번 나오는 클라드 안내 대본과 「앱 둘러보기」 목록 (12/22).
 * - 앞에 몰아서 하는 둘러보기는 대개 건너뛰니, 탭을 처음 연 그 자리에서 두세 마디만 한다 (fun/Coach.tsx 와 같은 생각)
 * - 말투는 도파민 모드 대본(fun/coachScripts.ts)과 같게: 짧고 장난스럽게, 「~요」. 「공부 효과」는 근거가 있는 것만
 * - 새 기능을 넣으면: 아래 FEATURES 에 한 줄(since = 넣은 날). 새 탭이나 큰 입구면 TOUR 에도 한 마디
 * target 은 화면의 data-coach 값과 같아야 한다 (tour.test.ts 가 확인)
 */
export type TourId = 'tour-home' | 'tour-home-new' | 'tour-practice' | 'tour-hear' | 'tour-records' | 'tour-pos'

const NAV_TABS: CoachStep = {
  say: '더 하고 싶은 날엔 옆 탭에 들러요. 과녁은 연습, 헤드폰은 듣기, 그래프는 기록이에요.',
  move: 'telescope',
  target: 'nav-tabs',
}
const HOME_TOP: CoachStep = {
  say: '여기는 「몇 년 전 오늘」로 바꿀 수 있어요. 그날의 방송이나 역사 이야기를 사진과 영어 한 문장으로 보여 줘요. 설정의 「앱 홈 화면」에서 골라요.',
  move: 'selfie',
  target: 'home-top',
}
/** 이미 켜 둔 사람에게 */
const HOME_TOP_ON: CoachStep = {
  say: '「몇 년 전 오늘」을 누르면 사진과 이야기가 열려요. 영어 한 문장과 단어도 있고, 영상도 바로 찾아볼 수 있어요.',
  move: 'selfie',
  target: 'home-top',
}
const REPLAY: CoachStep = {
  say: '기능이 궁금해지면 종을 눌러요. 새 소식이 나오고, 맨 위 「앱 둘러보기」에서 이 안내도 다시 볼 수 있어요!',
  move: 'wink',
  target: 'home-news',
}

export const TOUR: Record<TourId, CoachStep[]> = {
  // 공부 기록이 하나도 없을 때
  'tour-home': [
    {
      say: '안녕하세요, 클라드예요! 👋 잊을 때쯤 다시 물어봐서 단어를 오래 기억하게 해 줄게요.',
      why: '잊어 갈 즈음 다시 떠올리면 다음엔 더 천천히 잊어요 (간격 효과).',
      move: 'wave',
    },
    {
      say: '공부는 이 단추 하나면 돼요. 오늘 볼 복습과 새 단어를 제가 골라서 섞어 낼게요.',
      move: 'flag',
      target: 'nav-start',
    },
    NAV_TABS,
    HOME_TOP,
    REPLAY,
  ],
  // 쓰던 사람: 처음 인사는 빼고 새로 생긴 자리만
  'tour-home-new': [{ say: '그사이 새로 생긴 게 많아요! 자리만 짧게 알려 줄게요.', move: 'greet' }, NAV_TABS, HOME_TOP, REPLAY],
  'tour-practice': [
    {
      say: '틀린 단어는 오답노트에 모여요. 다음 날부터 힌트 없이 맞히면 「고쳤어요」로 넘어가요.',
      why: '바로 다시 보는 것보다 하루 뒤에 떠올리는 쪽이 오래 남아요 (간격 효과).',
      move: 'magnify',
      target: 'tour-mistakes',
    },
    {
      say: '문장 만들기는 조각 놓기에서 시작해요. 잘하면 직접 쓰기까지 단이 올라가고, 자주 틀리는 문법을 더 내요.',
      why: '읽기만 할 때보다 스스로 만들어 낼 때 더 잘 기억해요 (Slamecka & Graf 1978).',
      move: 'write',
      target: 'tour-compose',
    },
  ],
  'tour-hear': [
    {
      say: '듣기 모드는 단어, 뜻, 예문을 차례로 읽어 줘요. 화면을 꺼도 들려서 걸을 때 틀기 좋아요.',
      move: 'dj',
      target: 'tour-listen',
    },
    {
      say: '라디오는 단어와 발음 이야기를 하는 방송이에요. 목차나 단어를 누르면 그 자리부터 들려요.',
      move: 'sing',
      target: 'tour-radio',
    },
    {
      say: '귀 훈련은 r과 l처럼 헷갈리는 소리를 골라내요. 첫 진단 3분이면 약한 소리를 찾아 드려요.',
      why: '여러 목소리로 연습하면 처음 듣는 목소리에서도 잘 구별해요 (Logan, Lively & Pisoni 1991).',
      move: 'idea',
      target: 'tour-sound',
    },
  ],
  // 학습 화면: 품사가 둘 이상인 단어의 뜻 카드를 처음 만났을 때 (12/23, srs/pos.ts). 채점 기준을 그 자리에서 알려 준다
  'tour-pos': [
    {
      say: '이 표는 품사예요. 품사가 둘 이상인 단어에만 붙고, 지금 어느 품사로 묻는지 알려 줘요.',
      move: 'magnify',
      target: 'pos-front',
    },
    {
      say: '떠올린 뜻이 품사만 다르면 맞힌 거예요. 「대답」을 묻는데 「대답하다」가 떠올랐다면 「알았음」을 골라요.',
      why: '단어를 안다는 건 모양, 뜻, 쓰임을 아는 거예요. 품사는 쓰임 쪽이라 뜻과 따로 익혀요 (Nation 2001).',
      move: 'idea',
    },
    {
      say: '처음에는 대표 뜻 하나만 외워요. 목표 진도를 채우면 나머지 뜻을 한 번씩 물어볼게요. 모르면 그 뜻만 따로 카드로 만들어 드려요.',
      move: 'write',
    },
  ],
  'tour-records': [
    {
      say: '통계에서는 요즘 얼마나 맞히는지, 이대로면 목표까지 얼마나 가는지 볼 수 있어요.',
      move: 'telescope',
      target: 'tour-stats',
    },
    {
      say: '내 어휘 위치는 아는 단어 수로 등급을 보여 줘요. 막 배운 단어는 조금만 치고, 일주일 갈 만큼 단단해지면 한 개로 쳐요.',
      move: 'trophy',
      target: 'tour-rank',
    },
  ],
}

export const TOUR_IDS = Object.keys(TOUR) as TourId[]

/** 홈 안내: 공부 기록이 있으면 새로 생긴 자리만 */
export const homeTour = (hasRecord: boolean): TourId => (hasRecord ? 'tour-home-new' : 'tour-home')

/** 이 안내를 보면 같이 본 것으로 칠 안내. 첫 인사를 본 사람이 카드를 한 장 풀고 오면 「그사이 새로 생긴 게 많아요」가 또 떴다 (12/22) */
export const tourCovers = (id: TourId): TourId[] => (id === 'tour-home' ? ['tour-home-new'] : [])

/** 홈 안내 대본. topOn = 홈 맨 위에 「몇 년 전 오늘」을 이미 켜 두었다 */
export const homeSteps = (id: TourId, topOn: boolean): CoachStep[] => TOUR[id].map((s) => (topOn && s === HOME_TOP ? HOME_TOP_ON : s))

/** 눌러서 갈 화면. settings-home 처럼 쓰면 설정의 그 갈래로 바로. dex 는 도파민 모드에서 도감을 꺼 두었으면 그 설정으로 (App.tsx openFeature) */
export type FeatureGo =
  | 'study' | 'quick' | 'mistakes' | 'confuse' | 'confuse-meaning' | 'compose' | 'translate' | 'reading' | 'screening' | 'placement' | 'add'
  | 'listen' | 'radio' | 'sound' | 'speak' | 'riddle'
  | 'stats' | 'rank' | 'words' | 'decisions' | 'dex'
  | 'lab' | 'guide' | 'widgets'
  | `settings-${Sec}`

export interface Feature {
  /** 써 봤는지 볼 때 쓰는 이름 (usage.ts). 한 번 정하면 바꾸지 않는다 */
  id: string
  /** 3D 이모지 이름 (components/Emoji.tsx), 없는 그림은 글자 이모지 그대로 */
  emoji: string
  title: string
  text: string
  go?: FeatureGo
  /** 넣은 날. 3주 동안 「새로」 표시가 붙는다 */
  since?: string
  /** 철 따라 있는 기능: 지금 쓸 수 있을 때만 목록에 보인다 (12/23) */
  when?: () => boolean
}

/** 알림·앱 아이콘은 안드로이드 앱에서만 바꿀 수 있다. 웹 둘러보기에서는 빼기 (12/24 QA T6: 안내 한 줄뿐인 갈래가 열렸다) */
const onPhone = () => Capacitor.isNativePlatform()

export const FEATURES: { title: string; tab: Tab; items: Feature[] }[] = [
  {
    title: '오늘',
    tab: 'home',
    items: [
      { id: 'study', emoji: 'open-book', title: '오늘 학습', text: '복습과 새 단어를 한 판에 섞어 내요. 뜻을 떠올리고, 듣고, 철자까지 써 봐요.', go: 'study' },
      { id: 'spell', emoji: 'memo', title: '틀린 글자 짚어 주기', text: '철자가 틀리면 「p 뒤의 h를 빼요」처럼 고칠 곳을 알려 줘요.', since: '2026-12-22' },
      { id: 'pos', emoji: '🏷️', title: '품사가 여러 개인 단어', text: '품사가 둘 이상인 단어는 카드 앞면에 지금 묻는 품사가 보여요. 목표 진도를 채우면 다른 품사일 때의 뜻도 한 번 물어봐요.', go: 'guide', since: '2026-12-24' },
      { id: 'core', emoji: 'bullseye', title: '대표 뜻 먼저', text: '뜻이 여러 개인 단어도 처음에는 대표 뜻 하나만 외워요. 새 단어는 많이 쓰이는 것부터 나오고, 나머지 뜻은 목표 진도를 채운 뒤에 자주 쓰는 것부터 물어요.', go: 'guide', since: '2026-12-31' },
      { id: 'undo', emoji: 'check-mark-button', title: '방금 한 답 되돌리기', text: '잘못 눌렀으면 학습 화면 위의 되돌리기를 눌러요. 마지막 카드도 잠깐 동안 되돌릴 수 있어요.', since: '2026-12-22' },
      { id: 'today', emoji: 'calendar', title: '몇 년 전 오늘', text: '홈 맨 위에 그날 있었던 방송이나 역사 이야기를 띄워요. 누르면 사진과 이야기, 영어 한 문장이 나오고, 모르는 단어는 바로 담을 수 있어요.', go: 'settings-home', since: '2026-12-21' },
    ],
  },
  {
    title: '연습',
    tab: 'practice',
    items: [
      { id: 'quick', emoji: 'high-voltage', title: '1분 퀴즈', text: '새 단어 없이 복습 10장만 짧게 풀어요.', go: 'quick' },
      { id: 'riddle', emoji: '🔍', title: '하루 한 단어', text: '단서를 하나씩 열면서 배우고 있는 단어를 맞혀요. 도파민 모드에서 켜면 연습 탭에 나와요.', go: 'riddle', since: '2026-12-24' },
      { id: 'mistakes', emoji: '📕', title: '오답노트', text: '틀린 철자와 헷갈린 뜻을 모아 다시 풀어요.', go: 'mistakes' },
      { id: 'ai-notes', emoji: 'light-bulb', title: 'Claude에게 외우는 법 묻기', text: '자꾸 틀리는 단어를 모아 물어보고, 받은 답을 넣으면 그 단어 카드 뒷면에 나와요.', go: 'mistakes', since: '2026-12-23' },
      { id: 'confuse', emoji: 'eyes', title: '헷갈리는 철자', text: '비슷하게 생긴 단어를 나란히 놓고 구별해요.', go: 'confuse' },
      { id: 'similar', emoji: 'brain', title: '비슷한 뜻', text: '뜻이 가까운 단어 중에서 문장에 맞는 것을 골라요.', go: 'confuse-meaning' },
      { id: 'compose', emoji: 'memo', title: '문장 만들기', text: '한글 뜻을 보고 영어 문장을 만들어요. 틀린 곳은 관사, 시제, 어순처럼 나눠 짚어 줘요.', go: 'compose' },
      { id: 'translate', emoji: 'light-bulb', title: '해석 연습', text: '영어 문장의 뜻을 떠올린 뒤 해석과 맞춰 봐요.', go: 'translate' },
      { id: 'reading', emoji: 'open-book', title: '재미있는 지문', text: '배운 단어가 나오는 짧은 글을 읽고 문제를 풀어요.', go: 'reading' },
      { id: 'speak', emoji: '🗣️', title: '사진 보고 말하기', text: '그림을 보고 답 틀 네 문장을 듣고 따라 말해요. 설정 「퀴즈, 카드」에서 켜면 연습 탭에 나와요.', go: 'speak', since: '2026-12-24' },
      { id: 'screening', emoji: 'check-mark-button', title: '아는 단어 거르기', text: '이미 아는 단어를 빼서 모르는 단어에 시간을 써요.', go: 'screening' },
      { id: 'placement', emoji: '📏', title: '어휘량 재기', text: '가짜 단어를 섞어 물어서 몇 단어쯤 아는지 재요.', go: 'placement' },
      { id: 'add', emoji: '➕', title: '단어 추가', text: '다른 곳에서 만난 모르는 단어를 넣어 두면 다음 학습에서 먼저 나와요.', go: 'add' },
    ],
  },
  {
    title: '듣기',
    tab: 'hear',
    items: [
      { id: 'listen', emoji: 'headphone', title: '듣기 모드', text: '단어, 뜻, 예문을 읽어 줘요. 화면을 꺼도 들려요.', go: 'listen' },
      { id: 'radio', emoji: '📻', title: '라디오', text: '단어 어원, 발음, 문제 유형 이야기를 방송으로 들어요. 받아 둔 회차는 인터넷 없이도 나와요.', go: 'radio', since: '2026-12-13' },
      { id: 'radio-find', emoji: '🔎', title: '라디오 회차 찾기', text: '라디오 아래 줄의 「찾기」에서 단어, 뜻, 접사로 회차를 찾아요. 단어를 누르면 그 단어가 나오는 자리부터 들려요.', go: 'radio', since: '2026-12-25' },
      { id: 'sound', emoji: '👂', title: '귀 훈련', text: '헷갈리는 소리 짝 14가지와 이어지는 소리를 여러 목소리로 듣고 골라요.', go: 'sound', since: '2026-12-16' },
    ],
  },
  {
    title: '기록',
    tab: 'records',
    items: [
      { id: 'stats', emoji: 'chart-increasing', title: '학습 통계', text: '날마다 푼 카드, 정답률, 목표 날짜까지의 예상을 봐요.', go: 'stats' },
      { id: 'minute-scale', emoji: '🎚️', title: '하루 시간 바꿔 보기', text: '목표 예상에서 손잡이를 끌어 하루 몇 분이면 목표에 닿는지 봐요.', go: 'stats', since: '2026-12-23' },
      { id: 'rank', emoji: '1st-place-medal', title: '내 어휘 위치', text: '아는 단어 수로 등급을 정하고, DET 응시자 중 어디쯤인지 보여 줘요.', go: 'rank' },
      { id: 'words', emoji: 'card-index-dividers', title: '단어장', text: '모든 단어를 찾아보고, 뜻을 고치거나 내 단어를 넣어요.', go: 'words' },
      { id: 'recall-scale', emoji: '📉', title: '떠올릴 확률 보기', text: '단어장에서 배운 단어를 열고 손잡이를 끌어 며칠 뒤에 얼마나 기억나는지 봐요.', go: 'words', since: '2026-12-23' },
      { id: 'decisions', emoji: '🙋', title: '고른 단어', text: '「알아요」와 「외울게요」로 나눈 단어를 보고, 잘못 골랐으면 바꿔요.', go: 'decisions' },
      { id: 'dex', emoji: 'gem-stone', title: '단어 카드 도감', text: '배운 단어가 주제별 카드로 모여요. 도파민 모드에서 켜면 기록 탭에 나와요.', go: 'dex' },
    ],
  },
  {
    title: '나한테 맞추기',
    tab: 'home',
    items: [
      { id: 'lab', emoji: 'high-voltage', title: '도파민 모드', text: '카드 팩, 확신 걸기, 주접 채팅처럼 공부를 게임으로 만드는 장치예요. 마음에 드는 것만 켜요.', go: 'lab' },
      { id: 'hype-tones', emoji: '💬', title: '채팅 말투와 프로필', text: '주접 채팅이 인방, MBTI, 주접 팬, 축구 중계, 사극, 홈쇼핑 말투로 떠들어요. 시청자마다 표정이 바뀌는 픽셀 프로필도 있어요.', since: '2026-12-22', go: 'lab' },
      { id: 'broadcast', emoji: '👹', title: '보스전과 방송 마무리', text: '자꾸 틀리는 단어가 보스로 나타나요. 판이 끝나면 하이라이트를 보고 다음 판을 골라요. 도파민 모드에서 하나씩 켜요.', go: 'lab', since: '2026-12-24' },
      { id: 'picture', emoji: '🖼️', title: '그림으로 묻기', text: '빈칸 문장에서 한글 뜻 대신 그림을 먼저 보여 줘요. 우리말을 거치지 않고 떠올리는 연습이에요.', go: 'settings-quiz' },
      { id: 'friends', emoji: 'smiling-face-with-sunglasses', title: '홈 친구 고르기', text: '홈에 나올 친구를 고르고 옷과 색을 그림으로 보며 바꿔요. 눈사람과 펭귄, 감귤과 돌하르방 같은 새 친구도 있고, 친구가 둘이면 눈싸움도 해요. 화분이는 공부한 만큼 자라요.', go: 'settings-chars', since: '2026-12-24' },
      { id: 'moves-fine', emoji: '✨', title: '촘촘한 몸짓과 화면 효과', text: '답을 맞히거나 틀린 순간마다 친구들이 그때에 맞는 몸짓을 하고, 정답 표시 둘레에 반짝이는 효과가 떠요. 폰이 버벅이면 「움직임 그림」을 단순하게로 바꿔요.', go: 'settings-chars', since: '2026-12-25' },
      { id: 'yeartree', emoji: '🎄', title: '연말 트리', text: '1월 7일까지 홈 구석에 큰 트리가 서요. 친구들이 다가가 장식을 달고, 다 달면 전구가 번쩍여요. 트리를 눌러 봐도 돼요.', go: 'settings-home', since: '2026-12-23', when: () => !!yearTree() },
      { id: 'voice', emoji: '🗣️', title: '발음 음성 받아 두기', text: '한 번 받아 두면 인터넷이 없어도 발음이 나와요. 여자, 남자 목소리도 여기서 골라요.', go: 'settings-voice', when: onPhone },
      { id: 'music', emoji: '🎵', title: '내 음악 넣기', text: '폰에 있는 음악을 넣어 공부할 때 틀어요. 기본 곡을 고르거나 끄는 것도 여기서 해요.', go: 'settings-music' },
      { id: 'font', emoji: '🔤', title: '글꼴 고르기', text: '도트 글꼴처럼 게임 느낌 나는 글꼴로 바꿔요. 앱 전체나 고른 탭에만 쓸 수 있어요.', go: 'settings-view', since: '2026-12-22' },
      { id: 'uilook', emoji: '📱', title: '화면 모양 고르기', text: '아이폰 기본 앱처럼 보이게 바꿔요. 아래 메뉴에 이름표가 붙고, 목록과 스위치, 확인 창이 iOS 모양이 돼요.', go: 'settings-view', since: '2026-12-25' },
      { id: 'text', emoji: 'light-bulb', title: '글자 크기', text: '글자를 작게부터 아주 크게까지 골라요. 아래 메뉴 이름표도 여기서 켜요.', go: 'settings-view' },
      { id: 'remind', emoji: 'bell', title: '학습 알림', text: '평일은 출근길, 점심, 퇴근길에 한 번씩 알려요. 그 시간에 이미 했으면 건너뛰어요.', go: 'settings-phone', when: onPhone },
      { id: 'appicon', emoji: '📲', title: '앱 아이콘 바꾸기', text: '폰 홈 화면에 보이는 아이콘을 스물네 가지에서 골라요. 클라드, 키위, 글자 탭으로 나뉘어 있어요.', go: 'settings-phone', since: '2026-12-23', when: onPhone },
      { id: 'widgets', emoji: '📱', title: '폰 홈 화면 위젯', text: '단어 카드, 듣기, 라디오, 연속 학습처럼 열네 가지예요. 놓아 두면 앱을 열지 않고도 봐요.', go: 'widgets', since: '2026-12-22' },
      { id: 'guide', emoji: 'brain', title: '학습 알고리즘', text: '언제, 왜 그 카드가 나오는지 쉬운 말로 풀었어요.', go: 'guide' },
      { id: 'backup', emoji: 'card-index-dividers', title: '학습 기록 내보내기', text: '기록은 이 기기에만 있어요. 가끔 내보내 두면 폰을 바꿔도 이어서 해요.', go: 'settings-data' },
    ],
  },
]

/** 그 화면이 있는 탭 (업데이트 소식에서 갈 때, 뒤로 가면 이 탭으로) */
export const tabOf = (go: FeatureGo): Tab => FEATURES.find((g) => g.items.some((f) => f.go === go))?.tab ?? 'home'

const NEW_DAYS = 21

/** 「새로」 표시: 넣은 날부터 3주 */
export function isFresh(since: string | undefined, now = new Date()): boolean {
  if (!since) return false
  const [y, m, d] = since.split('-').map(Number)
  const days = (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(y, m - 1, d).getTime()) / 86_400_000
  return days >= 0 && days < NEW_DAYS
}
