import { useMemo, useState } from 'react'
import { useCardClock } from '@/lib/fold'
import { Lightbulb, MessageCircleQuestion } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { buildComposeQuestion, askClaude } from '@/lib/askClaude'
import { buzz } from '@/lib/sfx'
import { gradeWrite, type Graded } from './grade'
import { targetSpan } from './items'
import { subName } from './labels'
import type { Lexicon } from './tokens'
import type { RoundItem } from './round'
import { ItemHead, NextButtons, ResultPanel, type Answered } from './ComposeScreen'
import { usePendingAnswer, usePlayCovered } from './playState'

/*
 * L5 직접 쓰기 (12/11 5단계, 문서 3.2 · 4.3 · 10장): 한글 뜻과 「꼭 쓸 말」만 보고 문장 전체를 친다.
 * 채점은 gradeWrite. 틀렸을 때(near·miss) 단추 둘:
 * - 「내 문장도 맞아요」 → 결과 self (정답률 · 약점 셈 · 단 오르내리기에서 뺀다, 쓴 문장은 기록에 남김)
 * - 「Claude 에게 묻기」 → 한글 뜻 · 정답 · 내 문장을 담은 질문을 공유하거나 복사 (서버·API 없음)
 * 힌트 = 정답 첫 낱말 보기 (힌트를 쓰면 약점 셈에서 뺀다).
 */
export function WritePlay({ item, lex, text, setText, onDone }: { item: RoundItem; lex: Lexicon; text: string; setText: (v: string) => void; onDone: (a: Answered) => void }) {
  const [hint, setHint] = useState(false)
  const [graded, setGraded] = useState<Graded | null>(null)
  const [ms, setMs] = useState(0)
  const [asked, setAsked] = useState<'shared' | 'copied' | 'cancelled' | null>(null)
  const { elapsed } = useCardClock(item.key, usePlayCovered())
  /** 「다음」을 누를 때 넘기는 답 (self = 내 문장도 맞다고 고름) */
  const out = (g: Graded, self: boolean): Answered => ({ res: self ? 'self' : g.res, diffs: g.diffs, ms, hint, typed: text.trim() })
  usePendingAnswer(graded ? () => out(graded, false) : null)

  // 꼭 쓸 말: 목표 단어의 표제어 (꼴은 내가 맞춘다)
  const must = useMemo(() => {
    const span = targetSpan(item.ans)
    return span ? item.ans.slice(span[0], span[0] + span[1]).map((t) => t.lem ?? t.k).join(' ') : ''
  }, [item])
  const first = item.ans[0]?.t ?? ''

  const check = () => {
    setMs(elapsed())
    const g = gradeWrite(item, text, lex, item.raw ?? item.en)
    // 줄임말을 풀어 다시 자른 정답과 견줬으면 자리 번호가 화면의 정답 문장과 어긋난다 → 색칠은 빼고 설명만
    const shifted = /['’]/.test(item.raw ?? item.en) // Duet C2: 둥근 따옴표도
    setGraded(shifted ? { ...g, diffs: g.diffs.map(({ ri: _ri, ...d }) => d) } : g)
    buzz(10)
  }

  const ask = async () => {
    const q = buildComposeQuestion({
      ko: item.ko,
      answer: item.en,
      mine: text.trim(),
      diffs: graded?.diffs.filter((d) => d.hard).map((d) => subName(d.gp, d.sub)),
    })
    setAsked(await askClaude(q))
  }

  const wrong = graded?.res === 'near' || graded?.res === 'miss'
  return (
    <>
      <div className="card-in flex flex-1 flex-col gap-4 px-4 pt-2 break-keep">
        <ItemHead item={item} />
        {must && (
          <p className="text-note text-muted-foreground">
            꼭 쓸 말 <span lang="en" className="ml-1 rounded-md bg-primary/10 px-2 py-0.5 font-word text-md text-foreground">{must}</span>
          </p>
        )}
        {!graded ? (
          <>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              lang="en"
              autoCapitalize="sentences"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              aria-label="영어 문장 쓰기"
              placeholder={hint ? `${first[0].toUpperCase()}${first.slice(1)} …` : '영어 문장을 써요'}
              className="w-full resize-none rounded-lg border bg-card px-3 py-2.5 text-left font-word text-big leading-7 outline-none focus:border-primary"
            />
            <p className="text-meta text-muted-foreground">대소문자와 문장부호는 안 봐요. don't처럼 줄여 써도 돼요.</p>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1 rounded-lg bg-muted/50 px-3 py-2.5">
              <span className="text-cap text-muted-foreground">내가 쓴 문장</span>
              <p lang="en" className="font-word text-lead leading-7">{text.trim()}</p>
            </div>
            <ResultPanel item={item} graded={graded} />
            {asked === 'copied' && <p className="text-meta text-muted-foreground">질문을 복사했어요. Claude 앱에 붙여 넣어 보내세요.</p>}
          </>
        )}
      </div>
      <div className="action-bar flex flex-col gap-3">
        {!graded ? (
          <div className="flex gap-2">
            <Button variant="outline" size="lg" className="gap-1.5 px-3" onClick={() => setHint(true)} disabled={hint}>
              <Lightbulb className="size-4" /> 첫 낱말
            </Button>
            <Button size="lg" className="flex-1" disabled={!text.trim()} onClick={check}>
              확인
            </Button>
          </div>
        ) : (
          <NextButtons
            graded={graded}
            selfLabel="내 문장도 맞아요"
            extra={
              wrong && (
                <Button size="lg" variant="outline" className="gap-1.5" onClick={() => void ask()}>
                  <MessageCircleQuestion className="size-4" /> Claude에게 묻기
                </Button>
              )
            }
            onNext={(self) => onDone(out(graded, self))}
          />
        )}
      </div>
    </>
  )
}
