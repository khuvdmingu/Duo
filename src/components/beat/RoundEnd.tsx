import { useEffect, useState, type ReactNode } from 'react'
import { feelSfx } from '@/lib/feelSfx'
import { sfx } from '@/lib/sfx'
import { cn } from '@/lib/utils'
import { Burst, Count, Hero, Rise, useBeat } from './Beat'
import { HERO_HIT } from './cue'

/** 그림이 내려앉는 때. 이 뒤로 나머지 줄을 Rise 로 올린다 */
export const END_HIT = 60 + HERO_HIT

/**
 * 연습 한 판의 끝 (12/28): 해석, 철자, 뜻, 오답 다시 풀기, 문장 만들기, 귀 훈련이 같이 쓴다. 예전엔 소리도 움직임도 없이 글만 바뀌었다.
 * 그림이 내려앉는 순간에 맞은 수를 세고, 잘했으면 조각과 팡파르, 아니면 낮은 소리 하나. 채점은 없으니 꽃가루는 쓰지 않는다.
 * title 은 맞은 수 자리를 받아 글을 만든다
 */
export function RoundEnd({ pic, score, good, title, row, children }: { pic: ReactNode; score: number; good: boolean; title: (n: ReactNode) => ReactNode; /** 그림을 글 옆에 */ row?: boolean; children?: ReactNode }) {
  const on = useBeat()
  // 처음 값만 쓴다: 다시 그려져도 소리는 한 번
  const [well] = useState(good)
  useEffect(() => {
    const t = setTimeout(() => (well ? sfx.done() : feelSfx.cue('wrap')), on ? END_HIT - 120 : 0)
    return () => clearTimeout(t)
  }, [on, well])
  return (
    <div className={cn('flex gap-3', row ? 'items-center' : 'flex-col items-center gap-4 text-center')}>
      <div className="relative shrink-0">
        <Hero on={on} at={60}>
          {pic}
        </Hero>
        {well && <Burst on={on} at={END_HIT} dist={row ? 54 : 76} />}
      </div>
      <Rise on={on} at={END_HIT - 60} className={cn('flex flex-col gap-3', !row && 'items-center')}>
        <p className="text-2xl font-bold break-keep">{title(<Count on={on} at={END_HIT} to={score} />)}</p>
        {children}
      </Rise>
    </div>
  )
}
