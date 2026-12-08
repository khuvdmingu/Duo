import type { CoachStep } from './Coach'
import type { LabKey } from './lab'

/*
 * 클라드 코치 대본 (도파민 모드). 말투: 짧고 장난스럽게, 반말 섞지 않고 「~요」.
 * 「공부 효과」 줄은 근거가 있는 것만 (리서치-2026-12-08.md).
 */
export type CoachId = 'lab-intro' | LabKey | 'pack-back'

export const COACH: Record<CoachId, CoachStep[]> = {
  'lab-intro': [
    { say: '안녕하세요, 클라드예요! 👋 여긴 「도파민 모드」, 공부를 게임처럼 만드는 장치 다섯 개가 있어요.', move: 'wave' },
    {
      say: '근데 비밀이 하나 있어요. 다섯 개 전부 사실은 공부 장치예요. 놀다 보면 외워지게 짜 놨어요 😏',
      why: '재미만 주는 보상(경험치·뽑기)은 넣지 않았어요. 예고된 보상은 오히려 하고 싶은 마음을 깎거든요.',
      move: 'card',
    },
    { say: '「한꺼번에 켜기」로 다 켜도 되고, 하나씩 켜 봐도 돼요. 켜면 처음 만나는 자리에서 제가 짧게 알려 줄게요!', move: 'cheer', target: 'lab-master' },
  ],
  streak: [
    {
      say: '연속 기록이 쉬워졌어요! 하루 카드 10장만 풀면 불꽃이 이어져요 🔥',
      why: '몰아서 하는 것보다 매일 조금씩이 오래 남아요 (간격 효과).',
      move: 'cheer',
      target: 'streak-panel',
    },
    {
      say: '하루 빠져도 괜찮아요. 다음 날 30장을 풀면 어제가 되살아나요 🔧',
      why: '끊긴 기록을 되살릴 수 있으면 다시 돌아오는 사람이 늘어요. 제일 손해는 그만두는 거니까요.',
      move: 'sweat',
      target: 'streak-panel',
    },
    {
      say: '월요일에 「이번 주 걸기」를 걸어 봐요. 7일 다 지키면 쉬는 날 카드 ❄️ 를 드려요. 하루 빠지면 그 카드가 저절로 막아 줘요.',
      why: '스스로 약속을 걸면 더 잘 지켜요. 듀오링고 실험에서 일주일 뒤까지 남는 사람이 14% 늘었어요.',
      move: 'card',
      target: 'streak-panel',
    },
  ],
  progress: [
    {
      say: '막대 앞에 빗금 두 칸 보여요? 몸풀기는 제가 미리 칠해 뒀어요 😎',
      why: '이미 조금 채워진 일은 끝까지 하고 싶어져요 (앞당긴 진행 효과).',
      move: 'wave',
      target: 'progress-bar',
    },
    {
      say: '점을 지날 때마다 「띵」! 5장씩 끊어서 가요.',
      why: '끝이 가까울수록 힘이 나요. 그래서 작은 끝을 자주 만들었어요 (목표 기울기 효과).',
      move: 'nod',
      target: 'progress-bar',
    },
  ],
  pack: [
    {
      say: '새 단어 팩이 도착했어요! 📦 윗부분을 옆으로 쓱 쓸어서 찢어 봐요.',
      why: '열어 보는 두근거림이 「무슨 단어지?」 하는 궁금증으로 이어져요.',
      move: 'card',
      target: 'pack-strip',
    },
  ],
  'pack-back': [
    {
      say: '카드 뒷면엔 수준·품사·주제만 있어요. 무슨 단어일지 먼저 짐작해 봐요 🤔',
      why: '궁금할 때 본 건 더 잘 기억해요 (호기심과 기억, Gruber 2014).',
      move: 'think',
      target: 'pack-card',
    },
    {
      say: '가끔 반짝이·황금 카드가 나와요. 뭐가 나올지는 저도 몰라요 ✨ 도감에서도 반짝여요!',
      why: '반짝이는 꾸미기일 뿐, 어떤 카드든 공부는 똑같아요.',
      move: 'balloon',
    },
  ],
  bet: [
    {
      say: '정답이 확실하면, 뜻을 보기 전에 여길 눌러 「확신」을 걸어요 🎯',
      move: 'card',
      target: 'bet-chip',
    },
    {
      say: '맞히면 두 배! 틀리면… 오히려 좋아요 😳 정답을 크게 다시 보여 줄게요.',
      why: '확신하고 틀린 답은 정답을 보면 더 잘 고쳐져요 (과잉수정 효과, Butterfield & Metcalfe 2001).',
      move: 'surprise',
    },
    {
      say: '단, 카드를 누르거나 쓰기 시작하면 못 걸어요. 눈치 싸움이에요 😏',
      why: '답하기 전에 「나 이거 알아?」를 스스로 묻는 것도 공부예요 (메타인지).',
      move: 'nod',
      target: 'bet-chip',
    },
  ],
  dex: [
    {
      say: '배운 단어는 여기 카드로 모여요 💎 주제마다 12칸씩, 몇 칸 남았는지 보여요.',
      why: '몇 칸 남았는지 보이면 더 모으고 싶어져요 (수집 연구, 2025).',
      move: 'card',
      target: 'dex-page',
    },
    {
      say: '오래 안 본 카드는 빛이 바래요. 바랬다? 그럼 「닦기」 = 복습 시간이에요!',
      why: '바래는 때가 바로 까먹기 직전이에요. 그때 복습하면 제일 오래 가요 (FSRS 기억 곡선).',
      move: 'shake',
      target: 'dex-summary',
    },
  ],
}
