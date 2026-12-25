import './momentFx.css'
import { Fragment, useMemo, type CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import { fineMovesNow } from './looks'

/*
 * 순간 효과 (12/25): 정답, 겨우 맞힘, 오답, 연속 정답, 단계 넘어감, 카드 넘김, 목표 달성에 잠깐 뜨는 화면 효과.
 * 전부 CSS 로만 움직인다 (그림 파일 없음). 눌리지 않고, 화면 읽기에는 안 읽힌다.
 * 「움직임 줄이기」면 아예 그리지 않는다 (momentFx.css 맨 아래).
 *
 * 쓰는 법: 효과를 낼 자리(position 이 있는 요소) 안에 <MomentFx kind="correct" id={flash.id} /> 를 둔다.
 *   id 가 바뀌면 처음부터 다시 돈다. 가운데서 터지는 효과(correct, relief, wrong, combo, goal)는 그 요소의 가운데가 기준이고,
 *   훑고 지나가는 효과(stage, turn)는 그 요소를 꽉 채운다 (넘치지 않게 overflow-hidden 인 요소에 둔다).
 * 공부를 가리지 않게: 1.5초 안에 끝나고, 글자 위를 덮는 면은 옅게(가장 진한 곳도 30% 아래) 둔다.
 *
 * 촘촘한 판 (12/25 오후): 설정 「움직임 그림」이 촘촘하게면 같은 효과에 사이 장면을 더한다. 길이와 자리는 그대로다.
 *   고리는 살짝 오므렸다 퍼지고(예비) 메아리 고리가 뒤따른다. 조각은 확 튀어 나갔다 느려지며 처지고, 꼬리 점이 한 박자 늦게 따라온다.
 *   불씨는 깜빡이며 좌우로 일렁이고, 빛 띠 앞에는 가는 빛줄이 먼저 지나간다. 단순한 판은 fine={false} 로 그대로 볼 수 있다.
 *   fine="alt" 는 조각을 더하지 않고 박자만 바꾼 다른 판이다 (총괄 세션, 견주기 화면 /dev/fine.html 에서만 쓴다. momentFx.css 맨 아래).
 */
export type FxKind = 'correct' | 'relief' | 'wrong' | 'combo' | 'stage' | 'turn' | 'goal'

export const FX_NAME: Record<FxKind, string> = {
  correct: '반짝 터짐',
  relief: '휴, 김 모락',
  wrong: '부드러운 번짐',
  combo: '불씨 솟음',
  stage: '빛 훑기와 반짝',
  turn: '카드 윤기',
  goal: '고리 퍼짐과 빛살',
}
export const FX_WHEN: Record<FxKind, string> = {
  correct: '답을 맞힌 순간, 정답 표시 둘레',
  relief: '겨우 맞힌 순간, 정답 표시 둘레',
  wrong: '틀린 순간, 오답 표시 둘레',
  combo: '3연속과 그 뒤 5연속마다, 이어질수록 불씨가 늘어난다',
  stage: '학습 단계가 넘어가는 안내 화면',
  turn: '새 카드가 나올 때 카드 위를 한 번',
  goal: '오늘 첫 판을 끝낸 화면',
}
/** 효과가 끝나는 때(ms) */
export const FX_MS: Record<FxKind, number> = { correct: 620, relief: 760, wrong: 520, combo: 950, stage: 900, turn: 560, goal: 1500 }

/** 같은 id 면 같은 모양이 나오는 어림 난수 (0~1) */
const rnd = (seed: number, i: number) => {
  const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453
  return x - Math.floor(x)
}
type Vars = CSSProperties & Record<`--${string}`, string | number>
const px = (v: number) => `${Math.round(v)}px`

/** 연속 정답 불씨 개수: 3연속 8개에서 20연속 넘으면 18개까지 */
export const emberCount = (n = 3) => Math.max(8, Math.min(18, 6 + Math.round(n * 0.6)))

export function MomentFx({ kind, id = 0, n, className, fine }: { kind: FxKind; id?: number; n?: number; className?: string; fine?: boolean | 'alt' }) {
  const F = fine === 'alt' ? false : (fine ?? fineMovesNow())
  const body = useMemo(() => {
    const seed = (id % 9973) + 1
    switch (kind) {
      case 'correct':
        return (
          <b>
            <span className="fx-bloom" />
            <span className="fx-ring" />
            {F && <span className="fx-ring fx-thin fx-echo" />}
            {Array.from({ length: 8 }, (_, i) => {
              const a = (i / 8) * Math.PI * 2 + (rnd(seed, i) - 0.5) * 0.5
              const d = 42 + rnd(seed, i + 20) * 18
              const st: Vars = { '--x': px(Math.cos(a) * d), '--y': px(Math.sin(a) * d), '--s': 0.7 + rnd(seed, i + 40) * 0.6, '--t': `${Math.round(rnd(seed, i + 60) * 70)}ms`, ...(i % 3 === 0 ? { '--c': 'var(--warning)' } : {}) }
              return (
                <Fragment key={i}>
                  {F && <i className="fx-tail" style={st} />}
                  <i className="fx-spark" style={st} />
                </Fragment>
              )
            })}
          </b>
        )
      case 'relief':
        return (
          <b>
            <span className="fx-ring fx-thin" />
            {[-16, 2, 18].map((x, i) => {
              const st: Vars = { '--x0': px(x), '--x': px(x + (rnd(seed, i) - 0.5) * 14), '--y': px(-38 - rnd(seed, i + 9) * 14), '--t': `${120 + i * 90}ms` }
              return <i key={i} className="fx-puff" style={st} />
            })}
            {F && <i className="fx-drop" />}
          </b>
        )
      case 'wrong':
        return (
          <b>
            <span className="fx-bloom fx-slow" />
            <span className="fx-ring fx-thin fx-slow" />
            {F &&
              [-14, 0, 13].map((x, i) => {
                const st: Vars = { '--x0': px(x), '--y': px(26 + rnd(seed, i) * 10), '--t': `${60 + i * 70}ms` }
                return <i key={i} className="fx-sink" style={st} />
              })}
          </b>
        )
      case 'combo': {
        const count = emberCount(n)
        return (
          <b>
            <span className="fx-bloom" />
            <span className="fx-ring" />
            {F && <span className="fx-flare" />}
            {Array.from({ length: count }, (_, i) => {
              const x0 = (i / (count - 1) - 0.5) * 56
              const st: Vars = {
                '--x0': px(x0),
                '--x': px(x0 * 1.7 + (rnd(seed, i) - 0.5) * 22),
                '--y': px(-52 - rnd(seed, i + 30) * 58),
                '--t': `${Math.round(rnd(seed, i + 50) * 260)}ms`,
                '--c': i % 3 === 0 ? 'var(--danger)' : i % 3 === 1 ? 'var(--warning)' : '#ffd66b',
                '--w': px((rnd(seed, i + 70) - 0.5) * 16),
              }
              return <i key={i} className="fx-ember" style={st} />
            })}
          </b>
        )
      }
      case 'stage':
        return (
          <>
            {F && <span className="fx-lead" />}
            <span className="fx-sweep" />
            {[
              [14, 22],
              [30, 12],
              [50, 18],
              [70, 10],
              [86, 24],
            ].map(([x, y], i) => {
              const st: Vars = { left: `${x}%`, top: `${y}%`, '--t': `${160 + i * 90}ms`, '--s': 0.8 + rnd(seed, i) * 0.6 }
              return <i key={i} className="fx-twinkle" style={st} />
            })}
          </>
        )
      case 'turn':
        return (
          <>
            <span className="fx-sheen" />
            {F && <span className="fx-lead fx-glint" />}
          </>
        )
      case 'goal':
        return (
          <>
            <span className="fx-wash" />
            <b>
              <span className="fx-ring fx-big" />
              <span className="fx-ring fx-big fx-late" />
              {Array.from({ length: 12 }, (_, i) => {
                const a = (i / 12) * Math.PI * 2
                const st: Vars = {
                  '--a': `${(a * 180) / Math.PI + 90}deg`,
                  '--x0': px(Math.cos(a) * 46),
                  '--y0': px(Math.sin(a) * 46),
                  '--x': px(Math.cos(a) * 118),
                  '--y': px(Math.sin(a) * 118),
                  '--t': F ? `${100 + i * 22}ms` : `${120 + (i % 3) * 60}ms`,
                  '--c': i % 3 === 0 ? 'var(--primary)' : i % 3 === 1 ? 'var(--warning)' : 'var(--success)',
                }
                return <i key={i} className="fx-ray" style={st} />
              })}
              {F &&
                Array.from({ length: 10 }, (_, i) => {
                  const a = -Math.PI / 2 + (i / 9 - 0.5) * 2.4
                  const d = 60 + rnd(seed, i) * 46
                  const st: Vars = {
                    '--x': px(Math.cos(a) * d),
                    '--y': px(Math.sin(a) * d),
                    '--g': px(70 + rnd(seed, i + 11) * 40),
                    '--r': `${Math.round((rnd(seed, i + 23) - 0.5) * 540)}deg`,
                    '--t': `${260 + Math.round(rnd(seed, i + 31) * 160)}ms`,
                    '--c': i % 3 === 0 ? 'var(--primary)' : i % 3 === 1 ? 'var(--warning)' : 'var(--success)',
                  }
                  return <i key={`b${i}`} className="fx-bit" style={st} />
                })}
            </b>
          </>
        )
    }
  }, [kind, id, n, F])
  const st: Vars = { '--fx-ms': `${FX_MS[kind]}ms` }
  return (
    <div key={id} aria-hidden data-fx={kind} className={cn('fx', F && 'fx-fine', fine === 'alt' && 'fx-alt', className)} style={st}>
      {body}
    </div>
  )
}
