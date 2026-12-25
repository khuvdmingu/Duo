import type { Settings } from '@/data/types'
import { tonesOf, type TonePack } from './tones'

/*
 * 도파민 모드 (12/8, feat/fun-ux, 코드 이름은 lab): 재미 장치를 하나씩 켜고 끈다. 처음엔 모두 꺼 둔다.
 * 따로 노는 게임 모드가 아니라 평소 학습 흐름 안에 엮인다. 켜면 처음 만나는 자리에서 클라드가 알려 준다 (Coach.tsx).
 * 근거·설계는 work/리서치/Duo-재미UX/리서치-2026-12-08.md 「다시 짠 제안」.
 * 화면이 아닌 곳(연속 학습 계산 등)에서도 읽게 지금 값을 여기 담아 둔다 (getSettings 가 채움).
 */
export type LabKey = 'streak' | 'progress' | 'pack' | 'bet' | 'dex' | 'hype' | 'meme' | 'boss' | 'finale' | 'next' | 'riddle'

/**
 * 도파민 모드 장치들 (12/13 주접 채팅·밈 짤, 12/23 보스전 더함). 하나하나가 「재미」와 「공부 효과」를 같이 갖도록 골랐다 (설정에서 둘 다 보여 준다)
 */
export const LAB_ITEMS: { key: LabKey; emoji: string; title: string; fun: string; study: string }[] = [
  {
    key: 'streak',
    emoji: '🔥',
    title: '연속 기록 다시 짜기',
    fun: '하루 10장이면 불꽃이 이어지고, 빠진 날은 다음 날 30장으로 되살려요. 이번 주 7일을 걸고 지키면 쉬는 날 카드를 받아요.',
    study: '매일 조금씩이 몰아서보다 오래 남아요 (간격 효과).',
  },
  {
    key: 'progress',
    emoji: '🎵',
    title: '진행 막대 미리 칠하기',
    fun: '막대가 몸풀기 두 칸을 칠한 채 시작하고, 5장마다 「띵」 마디 소리가 나요.',
    study: '조금 채워진 일은 끝까지 하고 싶어져요 (앞당긴 진행, 목표 기울기).',
  },
  {
    key: 'pack',
    emoji: '📦',
    title: '하루 팩 열기',
    fun: '새 단어를 카드 팩처럼 찢어 열고, 단어마다 수준(A1~C1)을 찍어요. 맞히면 반짝이 카드, C1을 맞히면 황금 카드!',
    study: '단어 난도를 먼저 가늠해 보면 내 수준 감각이 생겨요 (메타인지).',
  },
  {
    key: 'bet',
    emoji: '🎯',
    title: '확신 걸기',
    fun: '확실하면 뜻을 보기 전에 「확신」을 걸어요. 맞히면 두 배, 틀리면 정답을 크게 다시!',
    study: '확신하고 틀린 답이 오히려 더 잘 고쳐져요 (과잉수정 효과).',
  },
  {
    key: 'dex',
    emoji: '💎',
    title: '단어 카드 도감',
    fun: '배운 단어가 주제별 카드로 모여요. 오래 안 본 카드는 빛이 바래니 닦아 줘요.',
    study: '바래는 때가 까먹기 직전, 그때 복습하면 제일 오래 가요.',
  },
  {
    key: 'hype',
    emoji: '📺',
    title: '주접 채팅',
    fun: '공부가 방송이 돼요. 맞히면 시청자들이 채팅으로 난리 나고, 틀리면 「오히려 좋아」. 연속 정답, 확신 적중엔 후원 알림과 폭죽까지! 말투도 고를 수 있어요.',
    study: '예고 없는 칭찬 말은 하고 싶은 마음을 살리고, 틀린 직후 정답을 보면 더 오래 남아요.',
  },
  {
    key: 'meme',
    emoji: '🎬',
    title: '밈 짤',
    fun: '맞히거나 틀리거나 큰 순간에 밈 짤이 효과음과 함께 툭! 기본 짤 말고 폰에 저장한 짤, 영상, 소리도 넣을 수 있어요.',
    study: '웃기거나 놀란 순간에 본 단어는 더 오래 남아요 (정서 각성과 기억).',
  },
  {
    key: 'boss',
    emoji: '👹',
    title: '발목 잡은 단어 보스전',
    fun: '자꾸 틀리는 단어 하나가 보스 「족쇄」로 나타나요. 하루에 한 번 붙고, 맞히면 체력이 한 칸 깎여요. 세 번 맞히면 끊어져요!',
    study: '며칠에 나눠, 다른 문장으로 다시 맞힌 단어가 제일 오래 남아요 (간격을 둔 인출).',
  },
  {
    key: 'finale',
    emoji: '🎆',
    title: '방송 마무리',
    fun: '마지막 한 장을 맞히면 축포가 터지고, 끝 화면에 오늘의 하이라이트가 나와요. 최고 연속, 설욕한 단어, 베스트 댓글까지!',
    study: '「다음 방송 예고」에서 틀린 단어의 뜻을 한 번 더 떠올리고 끝내요 (인출 연습).',
  },
  {
    key: 'next',
    emoji: '🎁',
    title: '다음 판 고르기',
    fun: '한 판이 끝나면 다음 판을 셋 중에서 골라요. 복습, 주제별 새 단어, 가벼운 코너까지, 뭐가 나올지는 매번 달라요!',
    study: '스스로 고르면 더 하고 싶고 조금 더 잘 기억해요 (자기 선택 효과). 새 단어는 오늘 몫이 남았을 때만 나와요.',
  },
  {
    key: 'riddle',
    emoji: '🔍',
    title: '하루 한 단어',
    fun: '단서를 하나씩 열면서 오늘의 단어를 맞혀요. 영어 풀이만 보고 맞히면 대단한 거예요! 연습 탭에 하루 하나씩 나와요.',
    study: '배우고 있는 단어를 뜻에서 거꾸로 꺼내 써 봐요 (인출 연습). 채점하지 않아서 복습 날짜는 그대로예요.',
  },
]

let current: Partial<Record<LabKey, boolean>> = {}

let tones: readonly TonePack[] = tonesOf()
let face = true
let simple = false

/** 설정을 읽을 때마다 부른다 */
export function setLab(s: Pick<Settings, 'lab' | 'hypeTones' | 'hypeFace' | 'labMotion'>) {
  current = { ...(s.lab ?? {}) }
  tones = tonesOf(s.hypeTones)
  face = s.hypeFace !== false
  simple = s.labMotion === 'simple'
}

/** 주접 채팅에 고른 말투들 (늘 하나 이상) */
export const hypeTones = () => tones
/** 채팅 줄 앞에 픽셀 프로필을 보여 줄지 (기본 보임) */
export const hypeFace = () => face
/**
 * 촘촘한 움직임(src/fun/fine)으로 보여 줄지. 설정에서 「간단하게」를 고르거나 폰에서 「애니메이션 줄이기」를 켜면 예전 판으로 돌아간다.
 * 예전 판이 움직임을 줄인 모양까지 이미 갖고 있어서, 새 판은 움직이는 모양만 신경 쓴다.
 */
export const fineMotion = () => !simple && !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

export function labOn(key: LabKey, s?: Pick<Settings, 'lab'>): boolean {
  return !!(s ? s.lab?.[key] : current[key])
}
