import { useEffect, useState } from 'react'
import { useMeme } from '@/lib/imageStyle'
import { cn } from '@/lib/utils'

/**
 * 빈 화면·끝 화면 그림 (12/12): 클로드와 화분이가 나오는 한 장 그림. public/img/ui/<name>.webp (640×480, 단어 그림과 같은 밤 팔레트)
 * 원본은 work/duo-assets/ui-2026-12-12 (prompt.txt · sheet-*.png · cells/), measure·compose 는 grade-2026-12-12
 * 어휘 등급 그림(10장, 화분이가 등급마다 자람)은 public/img/grade/<0~9>.webp — RankScreen GradeSection
 * 그림 스타일이 밈·둘 다 랜덤이면 public/img/ui-meme/<name>.webp (밈 캐릭터 반응 얼굴, 12/13)를 먼저 쓰고, 없으면 기본 그림으로.
 * 12/25: 순간 그림 스무 장을 더했다 (원본은 work/duo-assets/feel-2026-12-25 의 「순간 그림」, 663×497 을 640×480 으로 줄임).
 * 같은 순간에 쓸 그림이 여러 장이면 name 에 묶음(SCENE_DONE 등)을 준다: 그 화면을 열 때마다 다음 장이 나온다.
 * 그림 파일과 이 목록이 어긋나면 SceneArt.test.ts 가 잡는다
 */
export const SCENES = [
  'done', // 오늘 몫 끝: 클로드 폴짝, 화분이 활짝, 꽃가루
  'tidy', // 복습할 것 없음: 빗자루와 가지런한 카드
  'perfect', // 틀린 것 없음: 별을 든 클로드
  'nolog', // 아직 기록 없음: 빈 달력을 돋보기로, 새싹 화분이는 잠
  'rest', // 쉬어요: 차 한 잔, 꾸벅 조는 화분이
  'notfound', // 찾는 게 없음: 빈 상자 속을 들여다봄
  'night', // 밤 공부: 스탠드 아래 같이 책 읽기
  'streak', // 연속 학습 달성: 단상 위 불꽃
  'welcome', // 처음: 손 흔드는 클로드, 새싹 화분이
  'levelup', // 등급 오름: 빛나는 계단
  'backup', // 백업 저장: 금고를 꼭 안음
  'loading', // 불러오는 중: 책 더미를 나름
  'measure', // 어휘량 재기: 책 더미를 자로 잼
  'compose', // 문장 만들기: 낱말 블록을 한 줄로 끼움
  // 12/18 (duo-assets/ui-2026-12-18): 귀 훈련·라디오
  'ear', // 귀 훈련: 헤드폰 쓰고 비슷한 두 소리에 귀 기울임
  'earresult', // 귀 훈련 잘함: 소리 막대 계단 위의 클로드
  'radio', // 라디오: 마이크 앞 클로드, 헤드폰 쓴 화분이
  'radioempty', // 회차 없음: 잡음만 나오는 옛 라디오 다이얼을 돌림
  // 12/25 (duo-assets/feel-2026-12-25): 순간 그림 스무 장
  'goal', // 오늘 몫 끝: 결승 테이프를 끊는 클로드 (SCENE_DONE)
  'goal2', // 오늘 몫 끝: 달 아래 하이파이브 (SCENE_DONE)
  'combo', // 틀린 것 없음: 별 아래 내달리는 클로드 (SCENE_PERFECT)
  'combo2', // 틀린 것 없음: 징검다리를 건너뜀 (SCENE_PERFECT)
  'stageup', // 한 단 오름: 맨 위 선반에 카드를 올림 (SCENE_STAGEUP)
  'stageup2', // 한 단 오름: 새싹에 물을 줌 (SCENE_STAGEUP)
  'back', // 오래 쉬다 돌아옴: 가방 메고 문으로 들어옴 (SCENE_BACK, 홈의 연속 학습 칸)
  'back2', // 오래 쉬다 돌아옴: 집 앞에서 와락 (SCENE_BACK)
  'missyou', // 며칠 쉼: 시든 화분이에 물을 줌 (홈의 연속 학습 칸)
  'week', // 7일 목표 달성: 등불 일곱 개 (홈의 연속 학습 칸)
  'record', // 최고 기록 경신: 벽에 새 눈금을 그림 (학습 끝 화면)
  'firstword', // 처음 공부한 날: 첫 카드를 번쩍 듦 (학습 끝 화면)
  'cleared', // 밀린 것 없음: 빈 서류함 옆에서 쉼 (SCENE_TIDY)
  'tryagain', // 많이 틀린 판: 넘어진 클로드에게 잎을 내미는 화분이 (문장 만들기, 귀 훈련 결과)
  'waiting', // 미뤄 둔 카드가 기다림: 가로등 아래 벤치 (학습 화면)
  'breather', // 밤에 쉬기: 같이 기지개 (SCENE_REST)
  'emptydex', // 빈 도감: 빈 스티커 책
  'emptypair', // 연습할 짝 없음: 닮은 상자 둘
  'emptysentence', // 연습할 문장 없음: 빨랫줄의 빈 말풍선
  'emptyadd', // 넣은 단어 없음: 씨앗을 심을 빈 화단
] as const
export type SceneName = (typeof SCENES)[number]

/* 같은 순간에 번갈아 쓰는 묶음 (12/25). 첫 그림이 예전부터 쓰던 것 */
/** 오늘 몫 끝, 판 끝 */
export const SCENE_DONE = ['done', 'goal2', 'goal'] as const
/** 틀린 것 없음 */
export const SCENE_PERFECT = ['perfect', 'combo', 'combo2'] as const
/** 한 단 오름 */
export const SCENE_STAGEUP = ['levelup', 'stageup', 'stageup2'] as const
/** 복습할 것 없음 */
export const SCENE_TIDY = ['tidy', 'cleared'] as const
/** 밤에 쉬기 */
export const SCENE_REST = ['rest', 'breather'] as const
/** 오래 쉬다 돌아옴 */
export const SCENE_BACK = ['back', 'back2'] as const

const TURN_KEY = 'duo.scene.turn'
const readTurns = (): Record<string, unknown> => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(TURN_KEY) ?? '{}')
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}
/** 이 묶음에서 이번에 보일 차례: 지난번에 보인 것의 다음 장. 처음이거나 저장소를 못 읽으면 첫 장 */
export function sceneTurn(group: string, count: number): number {
  if (count < 2) return 0
  const last = readTurns()[group]
  return typeof last === 'number' && Number.isInteger(last) && last >= 0 ? (last + 1) % count : 0
}
function keepTurn(group: string, i: number) {
  try {
    localStorage.setItem(TURN_KEY, JSON.stringify({ ...readTurns(), [group]: i }))
  } catch {
    // 저장소를 못 쓰면 다음에도 첫 장부터 보인다
  }
}

export function SceneArt({ name, className }: { name: SceneName | readonly SceneName[]; className?: string }) {
  const names: readonly SceneName[] = typeof name === 'string' ? [name] : name
  const group = names.join('|')
  const count = names.length
  // 화면이 떠 있는 동안에는 같은 그림: 차례는 처음 그릴 때 한 번 읽고, 묶음이 바뀌면 다시 읽는다
  const [turn, setTurn] = useState(() => ({ group, i: sceneTurn(group, count) }))
  if (turn.group !== group) setTurn({ group, i: sceneTurn(group, count) })
  const shown = names[turn.group === group ? turn.i : 0] ?? names[0]
  // 보인 차례를 적어 둔다. 「다음으로 넘기기」가 아니라 「보인 것 적기」라서 두 번 돌아도(개발 모드) 한 장씩만 넘어간다
  useEffect(() => {
    if (count > 1 && turn.group === group) keepTurn(group, turn.i)
  }, [count, group, turn.group, turn.i])
  const meme = useMeme(shown, true)
  // 밈 그림을 못 불러오면 기본 그림으로, 기본 그림도 못 불러오면 자리만 비운다 (글은 그대로)
  const [memeFailed, setMemeFailed] = useState(false)
  useEffect(() => setMemeFailed(false), [shown])
  const useMemeSrc = meme && !memeFailed
  return (
    <img
      key={`${shown}-${useMemeSrc ? 'meme' : 'base'}`}
      src={`${import.meta.env.BASE_URL}img/${useMemeSrc ? 'ui-meme' : 'ui'}/${shown}.webp`}
      alt=""
      aria-hidden
      draggable={false}
      className={cn('aspect-[4/3] w-full max-w-64 select-none rounded-xl object-cover', className)}
      onError={(e) => (useMemeSrc ? setMemeFailed(true) : (e.currentTarget.style.display = 'none'))}
    />
  )
}
