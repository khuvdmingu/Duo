import { useEffect, useState } from 'react'
import { useMeme } from '@/lib/imageStyle'
import { cn } from '@/lib/utils'

/**
 * 빈 화면·끝 화면 그림 (12/12): 클로드와 화분이가 나오는 한 장 그림. public/img/ui/<name>.webp (640×480, 단어 그림과 같은 밤 팔레트)
 * 원본은 work/duo-assets/ui-2026-12-12 (prompt.txt · sheet-*.png · cells/), measure·compose 는 grade-2026-12-12
 * 어휘 등급 그림(10장, 화분이가 등급마다 자람)은 public/img/grade/<0~9>.webp — RankScreen GradeSection
 * 그림 스타일이 밈·둘 다 랜덤이면 public/img/ui-meme/<name>.webp (밈 캐릭터 반응 얼굴, 12/13)를 먼저 쓰고, 없으면 기본 그림으로.
 */
export type SceneName =
  | 'done' // 오늘 몫 끝: 클로드 폴짝, 화분이 활짝, 꽃가루
  | 'tidy' // 복습할 것 없음: 빗자루와 가지런한 카드
  | 'perfect' // 틀린 것 없음: 별을 든 클로드
  | 'nolog' // 아직 기록 없음: 빈 달력을 돋보기로, 새싹 화분이는 잠
  | 'rest' // 쉬어요: 차 한 잔, 꾸벅 조는 화분이
  | 'notfound' // 찾는 게 없음: 빈 상자 속을 들여다봄
  | 'night' // 밤 공부: 스탠드 아래 같이 책 읽기
  | 'streak' // 연속 학습 달성: 단상 위 불꽃
  | 'welcome' // 처음: 손 흔드는 클로드, 새싹 화분이
  | 'levelup' // 등급 오름: 빛나는 계단
  | 'backup' // 백업 저장: 금고를 꼭 안음
  | 'loading' // 불러오는 중: 책 더미를 나름
  | 'measure' // 어휘량 재기: 책 더미를 자로 잼
  | 'compose' // 문장 만들기: 낱말 블록을 한 줄로 끼움
  // 12/18 (duo-assets/ui-2026-12-18): 귀 훈련·라디오
  | 'ear' // 귀 훈련: 헤드폰 쓰고 비슷한 두 소리에 귀 기울임
  | 'earresult' // 귀 훈련 잘함: 소리 막대 계단 위의 클로드
  | 'radio' // 라디오: 마이크 앞 클로드, 헤드폰 쓴 화분이
  | 'radioempty' // 회차 없음: 잡음만 나오는 옛 라디오 다이얼을 돌림

export function SceneArt({ name, className }: { name: SceneName; className?: string }) {
  const meme = useMeme(name, true)
  // 밈 그림을 못 불러오면 기본 그림으로, 기본 그림도 못 불러오면 자리만 비운다 (글은 그대로)
  const [memeFailed, setMemeFailed] = useState(false)
  useEffect(() => setMemeFailed(false), [name])
  const useMemeSrc = meme && !memeFailed
  return (
    <img
      key={useMemeSrc ? 'meme' : 'base'}
      src={`${import.meta.env.BASE_URL}img/${useMemeSrc ? 'ui-meme' : 'ui'}/${name}.webp`}
      alt=""
      aria-hidden
      draggable={false}
      className={cn('aspect-[4/3] w-full max-w-64 select-none rounded-xl object-cover', className)}
      onError={(e) => (useMemeSrc ? setMemeFailed(true) : (e.currentTarget.style.display = 'none'))}
    />
  )
}
