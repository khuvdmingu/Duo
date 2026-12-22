/*
 * 폰 홈 화면 위젯 목록 (12/22): 「위젯 놓기」 화면이 보여 주고, 이름으로 폰에 놓는다.
 * name 은 WidgetBridgePlugin.java 의 WIDGETS 와 같아야 한다 (widgetList.test.ts 가 확인).
 * 위젯을 새로 만들면: 여기 한 줄 + WIDGETS 한 줄
 */
export interface WidgetInfo {
  name: string
  title: string
  /** 처음 놓이는 크기 (칸, 가로와 세로). 놓은 뒤 길게 눌러 늘리고 줄인다 */
  size: [number, number]
  text: string
}

export const WIDGET_GROUPS: { title: string; items: WidgetInfo[] }[] = [
  {
    title: '오늘 할 일',
    items: [
      { name: 'small', title: '오늘', size: [4, 2], text: '연속 학습, 오늘 한 만큼, 지금 할 일을 보여 줘요. 줄이면 한 줄로 바뀌어요.' },
      { name: 'today2', title: '오늘 (작게)', size: [2, 2], text: '친구와 남은 수만 작게 보여 줘요.' },
      { name: 'big', title: '한눈에', size: [4, 4], text: '오늘 할 일과 단어 카드, 듣기와 지문 단추가 한곳에 있어요.' },
      { name: 'routine', title: '바로 가기', size: [4, 2], text: '학습, 1분 퀴즈, 듣기, 지문을 동그란 단추로 바로 열어요.' },
    ],
  },
  {
    title: '단어',
    items: [
      { name: 'word', title: '단어 카드', size: [4, 2], text: '뜻을 떠올리고 눌러서 확인해요. 「몰랐어」를 고른 단어는 다음 학습에 먼저 나와요.' },
      { name: 'wordsq', title: '단어 카드 (작게)', size: [2, 2], text: '단어 카드를 작게 줄인 거예요.' },
      { name: 'quiz', title: '뜻 고르기', size: [4, 2], text: '뜻 두 개 중 하나를 골라요. 이어서 맞히면 콤보가 쌓여요.' },
      { name: 'poster', title: '오늘의 단어 포스터', size: [4, 2], text: '어두운 바탕에 단어 하나를 크게 써요.' },
    ],
  },
  {
    title: '듣기',
    items: [
      { name: 'listen', title: '듣기', size: [4, 1], text: '앱을 열지 않고 듣기 모드를 틀어요. 지금 나오는 단어와 뜻이 보여요.' },
      { name: 'radio', title: '라디오', size: [4, 1], text: '듣던 회차를 이어서 틀고, 앞뒤로 옮겨요.' },
    ],
  },
  {
    title: '기록',
    items: [
      { name: 'streak', title: '연속 학습', size: [2, 2], text: '노을 위에 며칠째인지 크게 보여요. 공부 전 저녁에는 밤하늘로 바뀌어요.' },
      { name: 'friend', title: '친구', size: [1, 1], text: '고른 친구가 한 칸에 살아요. 저녁까지 공부 전이면 배고파해요.' },
      { name: 'rank', title: '내 등급', size: [2, 2], text: '등급 메달과 다음 등급까지 남은 단어를 보여 줘요.' },
      { name: 'dday', title: '시험 D-day', size: [2, 1], text: '시험까지 남은 날과 하루 새 단어 수를 보여 줘요.' },
    ],
  },
]

export const WIDGETS = WIDGET_GROUPS.flatMap((g) => g.items)
