import { useEffect, useState } from 'react'
import { useCardClock } from '@/lib/fold'
import { Lightbulb, Volume2 } from 'lucide-react'
import { stick } from '@/components/Lines'
import { Button } from '@/components/ui/button'
import { buzz, isMuted } from '@/lib/sfx'
import { speaker } from '@/speech/tts'
import { gradeWrite, type Graded } from './grade'
import { DICT_WEAK_NOTE, MODE_NAME } from './labels'
import { WEAK_SOUND_GPS } from './practice'
import type { Lexicon } from './tokens'
import type { RoundItem } from './round'
import { ResultPanel, type Answered } from './ComposeScreen'
import { usePendingAnswer, usePlayCovered } from './playState'
import * as T from './tuning'

/*
 * 듣고 쓰기 (12/12, docs/handoff/sentence-plus.md 3장): 예문을 듣고 문장 전체를 받아쓴다.
 * - 글은 안 보여 준다. 들어오면 한 번 읽어 주고, 「다시 듣기」 · 「천천히」는 몇 번이든 (들은 횟수는 기록에 남긴다)
 * - 채점은 직접 쓰기(L5)의 gradeWrite 그대로: 대소문자 · 문장부호는 안 보고, 줄임말은 풀어서 견준다
 * - 힌트 = 한글 뜻 보기 (힌트를 쓰면 놓친 비율 셈과 길이 띠에서 뺀다)
 * - 「내 문장도 맞아요」는 없다 (들은 그대로 쓰는 연습이라)
 */
export function DictPlay({ item, lex, text, setText, onDone }: { item: RoundItem; lex: Lexicon; text: string; setText: (v: string) => void; onDone: (a: Answered) => void }) {
  const [hint, setHint] = useState(false)
  const [graded, setGraded] = useState<Graded | null>(null)
  const [ms, setMs] = useState(0)
  const [plays, setPlays] = useState(0)
  const { elapsed } = useCardClock(item.key, usePlayCovered())
  /** 「다음」을 누를 때 넘기는 답 */
  const out = (g: Graded): Answered => ({ res: g.res, diffs: g.diffs, ms, hint, typed: text.trim(), plays })
  usePendingAnswer(graded ? () => out(graded) : null)

  // 미리 만든 음성은 예문 원문으로 찾는다 (쉼표까지 같아야 같은 파일) → 토큰을 다시 붙인 글이 아니라 원문을 읽는다
  const play = (rate: number) => {
    setPlays((n) => n + 1)
    void speaker.speak(item.en, rate)
  }
  useEffect(() => {
    // 「소리 끄기」면 저절로 틀지 않는다. 재생 단추는 그대로다 (12/28)
    const id = window.setTimeout(() => isMuted() || play(T.DICT_RATE), 400)
    return () => {
      window.clearTimeout(id)
      speaker.stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const check = () => {
    setMs(elapsed())
    speaker.stop()
    const g = gradeWrite(item, text, lex, item.raw ?? item.en, true)
    // 줄임말을 풀어 다시 자른 정답과 견줬으면 자리 번호가 화면의 정답 문장과 어긋난다 → 색칠은 빼고 설명만 (WritePlay 와 같음)
    const shifted = /['’]/.test(item.raw ?? item.en) // Duet C2: 둥근 따옴표도
    setGraded(shifted ? { ...g, diffs: g.diffs.map(({ ri: _ri, ...d }) => d) } : g)
    buzz(10)
  }

  const weak = !!graded?.diffs.some((d) => d.hard && WEAK_SOUND_GPS.includes(d.gp))
  return (
    <>
      <div className="card-in flex flex-1 flex-col gap-4 px-4 pt-2 break-keep">
        <span className="text-meta text-muted-foreground">
          {MODE_NAME.dict}, 낱말 {item.ans.length}개
          {item.kind === 'again' && ', 한 번 더'}
        </span>
        {!graded ? (
          <>
            <div className="flex gap-2">
              <Button size="lg" variant="secondary" className="flex-1 gap-2" onClick={() => play(T.DICT_RATE)}>
                <Volume2 className="size-5" /> 다시 듣기
              </Button>
              <Button size="lg" variant="outline" className="px-4" onClick={() => play(T.DICT_RATE_SLOW)}>
                천천히
              </Button>
            </div>
            {hint && <p className="rounded-lg bg-muted/50 px-3 py-2.5 text-left text-body leading-6">{item.ko}</p>}
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              // 한 문장만 쓰는 칸이라 줄바꿈 대신 확인 (자판의 완료 키로 바로 채점)
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
                e.preventDefault()
                if (text.trim()) check()
              }}
              enterKeyHint="done"
              rows={3}
              lang="en"
              autoCapitalize="sentences"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              aria-label="들은 문장 쓰기"
              placeholder="들은 문장을 그대로 써요"
              className="w-full resize-none rounded-lg border bg-card px-3 py-2.5 text-left font-word text-big leading-7 outline-none focus:border-primary"
            />
            <p className="text-meta text-muted-foreground">{plays}번 들었어요. 대소문자와 문장부호는 안 봐요.</p>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1 rounded-lg bg-muted/50 px-3 py-2.5">
              <span className="text-cap text-muted-foreground">내가 쓴 문장</span>
              <p lang="en" className="font-word text-lead leading-7">{text.trim()}</p>
            </div>
            <ResultPanel item={item} graded={graded} />
            <p className="text-left text-note leading-6 text-muted-foreground">{item.ko}</p>
            {weak && <p className="rounded-lg bg-muted/50 px-3 py-2.5 text-left text-meta leading-5 text-muted-foreground">{stick(DICT_WEAK_NOTE)}</p>}
          </>
        )}
      </div>
      <div className="action-bar flex flex-col gap-3">
        {!graded ? (
          <div className="flex gap-2">
            <Button variant="outline" size="lg" className="gap-1.5 px-3" onClick={() => setHint(true)} disabled={hint}>
              <Lightbulb className="size-4" /> 뜻 보기
            </Button>
            <Button size="lg" className="flex-1" disabled={!text.trim()} onClick={check}>
              확인
            </Button>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button variant="outline" size="lg" className="gap-1.5 px-3" onClick={() => void speaker.speak(item.en, T.DICT_RATE_SLOW)}>
              <Volume2 className="size-4" /> 천천히 다시
            </Button>
            <Button size="lg" className="flex-1" onClick={() => onDone(out(graded))}>
              다음
            </Button>
          </div>
        )}
      </div>
    </>
  )
}
