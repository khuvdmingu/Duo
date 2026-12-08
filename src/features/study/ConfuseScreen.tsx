import { useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TopBar } from '@/components/TopBar'
import { Emoji } from '@/components/Emoji'
import { KiwiStage } from '@/components/KiwiStage'
import { lines } from '@/components/Lines'
import { db } from '@/db/db'
import { targetOf } from '@/data/load'
import type { Example, Word } from '@/data/types'
import { cn, shuffle } from '@/lib/utils'
import { missSpelling } from '@/srs/session'
import { speaker } from '@/speech/tts'
import { quizExampleAt } from './WordDetail'

/*
 * 헷갈리는 철자 구분 (12/7): adapt·adopt, infection·injection 처럼 철자가 비슷한 짝을 문장 빈칸에서 고른다.
 * - 짝은 build-words 가 미리 계산 (Word.conf: 앞 두 글자 같고 1~2글자 차이 + 유명한 혼동 짝)
 * - 배우는 중·아는 단어를 먼저, 모자라면 목표 수준 단어로 한 판 10문제
 * - 고른 뒤 짝 단어들의 뜻을 나란히 보여 준다. 틀리면 그 단어 빈칸(철자) 카드에 「몰랐음」을 남긴다
 */
const ROUND = 10

interface Q {
  word: Word
  ex: Example
  before: string
  after: string
  answer: string
  options: { lemma: string; ko: string; ok: boolean }[]
}

async function buildRound(): Promise<Q[]> {
  const all = await db.words.filter((w) => !!w.conf?.length && w.status !== 'suspended').toArray()
  const byId = new Map((await db.words.bulkGet([...new Set(all.flatMap((w) => w.conf ?? []))])).filter(Boolean).map((w) => [w!.id, w!]))
  const mine = shuffle(all.filter((w) => w.status === 'learning' || w.status === 'known'))
  const rest = shuffle(all.filter((w) => w.status !== 'learning' && w.status !== 'known'))
  const out: Q[] = []
  for (const w of [...mine, ...rest]) {
    if (out.length >= ROUND) break
    // 빈칸 단어가 기본형 그대로인 문장만 (보기도 기본형이라)
    const exs = [...(w.quiz ?? []), ...w.examples]
    const ex = exs.find((e) => targetOf(e.en, w.lemma).target.toLowerCase() === w.lemma) ?? (exs.length ? quizExampleAt(w, 0) : undefined)
    if (!ex) continue
    const t = targetOf(ex.en, w.lemma)
    if (t.target.toLowerCase() !== w.lemma) continue
    const others = (w.conf ?? []).map((id) => byId.get(id)).filter((x): x is Word => !!x)
    if (!others.length) continue
    out.push({
      word: w,
      ex,
      before: t.before,
      after: t.after,
      answer: t.target,
      options: shuffle([{ lemma: w.lemma, ko: w.ko, ok: true }, ...others.map((o) => ({ lemma: o.lemma, ko: o.ko, ok: false }))]),
    })
  }
  return out
}

export function ConfuseScreen({ onExit }: { onExit: () => void }) {
  const [qs, setQs] = useState<Q[] | null>(null)
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [score, setScore] = useState(0)

  const start = () => {
    setQs(null)
    setI(0)
    setPicked(null)
    setScore(0)
    void buildRound().then(setQs)
  }
  useEffect(start, [])

  if (!qs) return <p className="p-8 text-center text-muted-foreground">짝을 고르는 중…</p>
  if (!qs.length)
    return (
      <div className="flex min-h-full flex-col">
        <TopBar title="헷갈리는 철자" onBack={onExit} />
        <p className="p-8 text-center text-muted-foreground">연습할 짝이 아직 없어요.</p>
      </div>
    )

  if (i >= qs.length)
    return (
      <div className="flex min-h-full flex-col">
        <TopBar title="헷갈리는 철자" onBack={onExit} />
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <Emoji name={score >= qs.length * 0.8 ? 'trophy' : 'light-bulb'} className="size-20" />
          <p className="text-2xl font-bold">
            {qs.length}개 중 {score}개 맞았어요
          </p>
          <p className="text-sm text-muted-foreground">{lines('틀린 단어는 빈칸 카드로 철자를 한 번 더 연습해요.')}</p>
        </div>
        <div className="action-bar flex flex-col gap-2">
          <Button size="lg" onClick={start}>
            한 판 더
          </Button>
          <Button size="lg" variant="ghost" onClick={onExit}>
            나가기
          </Button>
        </div>
      </div>
    )

  const q = qs[i]
  const choose = (o: Q['options'][number]) => {
    if (picked) return
    setPicked(o.lemma)
    navigator.vibrate?.(o.ok ? 12 : [20, 40, 20])
    if (o.ok) setScore((s) => s + 1)
    else void missSpelling(q.word.id, o.lemma, new Date(), { fmt: 'confuse' })
    void speaker.speak(q.word.lemma)
  }

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="헷갈리는 철자" onBack={onExit} right={<span className="pr-3 text-sm text-muted-foreground tabular-nums">{i + 1} / {qs.length}</span>} />
      <div className="flex flex-1 flex-col gap-5 px-4 pt-2">
        {i === 0 && !picked && <KiwiStage count={1} mood="joy" height={80} say="🔍 비슷해 보여도 뜻이 달라요" className="-mb-2 w-full" />}
        <span className="text-sm text-muted-foreground">빈칸에 맞는 단어를 고르세요</span>
        <p className="font-word text-xl leading-loose">
          {q.before}
          <span className={cn('inline-block min-w-16 border-b-2 border-primary px-1 font-bold', picked && (q.options.find((o) => o.lemma === picked)?.ok ? 'text-success' : 'text-danger'))}>
            {picked ? q.answer : ' '}
          </span>
          {q.after}
        </p>
        {picked && q.ex.ko && <p className="-mt-2 text-[14px] text-muted-foreground">{q.ex.ko}</p>}
        {picked && (
          // 짝 단어 뜻을 나란히: 어디가 다른지 보이게
          <div className="flex flex-col gap-1.5 rounded-lg bg-muted/50 px-3 py-3">
            {q.options.map((o) => (
              <div key={o.lemma} className="flex items-baseline gap-2 text-[14px]">
                {o.ok ? <Check className="size-4 shrink-0 self-center text-success" /> : <X className="size-4 shrink-0 self-center text-muted-foreground" />}
                <span className="font-word text-[16px] font-semibold">{o.lemma}</span>
                <span className="min-w-0 text-muted-foreground">{o.ko}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="action-bar flex flex-col gap-2">
        {!picked ? (
          q.options.map((o) => (
            <Button key={o.lemma} size="lg" variant="outline" className="h-12 justify-start font-word text-lg" onClick={() => choose(o)}>
              {o.lemma}
            </Button>
          ))
        ) : (
          <Button
            size="lg"
            onClick={() => {
              setPicked(null)
              setI(i + 1)
            }}
          >
            다음
          </Button>
        )}
      </div>
    </div>
  )
}
