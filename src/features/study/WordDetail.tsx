import { useState } from 'react'
import { Languages, Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { plainExample, targetOf } from '@/data/load'
import type { Example, Word } from '@/data/types'
import { speaker } from '@/speech/tts'
import { MotionImage } from './MotionImage'

export const POS_KO: Record<string, string> = {
  n: '명사',
  v: '동사',
  adj: '형용사',
  adv: '부사',
  prep: '전치사',
  conj: '접속사',
  pron: '대명사',
  det: '한정사',
  exclam: '감탄사',
  num: '수사',
  phr: '구',
  x: '',
}

/** 품사 태그 (한글) */
export function PosTag({ pos, className = '' }: { pos: string; className?: string }) {
  const t = POS_KO[pos] ?? pos
  return t ? (
    <span className={`inline-flex shrink-0 items-center rounded-md border border-primary/40 bg-secondary px-2 py-0.5 text-xs font-semibold text-secondary-foreground ${className}`}>
      {t}
    </span>
  ) : null
}

export function SpeakButton({ text, rate }: { text: string; rate?: number }) {
  return (
    <Button variant="ghost" size="icon" aria-label="발음 듣기" onClick={() => speaker.speak(text, rate)}>
      <Volume2 />
    </Button>
  )
}

const NUM = ['①', '②', '③', '④', '⑤', '⑥']

/** 품사 태그 + 대표 뜻(크게) + 나머지 뜻(작게, 많이 쓰이는 순) */
export function Meaning({ word, className = 'text-2xl', showMore = true }: { word: Word; className?: string; showMore?: boolean }) {
  const more = showMore ? (word.moreSenses ?? []) : []
  return (
    <div className="flex flex-col gap-2">
      <p className={`flex flex-wrap items-center gap-2 font-semibold ${className}`}>
        <PosTag pos={word.pos} />
        <span>
          {more.length > 0 && <span className="mr-1 text-primary">{NUM[0]}</span>}
          {word.ko || '뜻을 아직 적지 않았습니다'}
        </span>
      </p>
      {more.map((s, i) => (
        <p key={s.ko} className="flex flex-wrap items-center gap-2 text-[15px] text-muted-foreground">
          {s.pos && s.pos !== word.pos && <PosTag pos={s.pos} className="opacity-80" />}
          <span>
            <span className="mr-1">{NUM[i + 1]}</span>
            {s.ko}
          </span>
        </p>
      ))}
    </div>
  )
}

/** 예문. 누르면 한글 해석이 펼쳐진다 (처음엔 영어로 먼저 이해해 보도록 숨김) */
export function Sentence({ example, lemma, small = false }: { example: Example; lemma: string; small?: boolean }) {
  const [open, setOpen] = useState(false)
  const t = targetOf(example.en, lemma)
  const canOpen = !!example.ko
  return (
    <div className="flex flex-col gap-2">
      <p
        className={`font-word leading-relaxed ${small ? 'text-[15px] text-foreground/90' : 'text-lg'} ${canOpen ? 'cursor-pointer' : ''}`}
        onClick={() => canOpen && setOpen((o) => !o)}
      >
        {t.before}
        <b className="text-primary">{t.target}</b>
        {t.after}
        <button
          className="ml-1 inline-flex translate-y-0.5 text-muted-foreground hover:text-foreground"
          aria-label="예문 듣기"
          onClick={(e) => {
            e.stopPropagation()
            void speaker.speak(plainExample(example.en), 0.9)
          }}
        >
          <Volume2 className="size-4" />
        </button>
      </p>
      {canOpen &&
        (open ? (
          <p className="rounded-md bg-muted px-3 py-2 text-[15px] text-foreground/90" onClick={() => setOpen(false)}>
            {example.ko}
          </p>
        ) : (
          <button className="flex w-fit items-center gap-1 text-xs text-muted-foreground" onClick={() => setOpen(true)}>
            <Languages className="size-4" /> 문장을 누르면 해석
          </button>
        ))}
    </div>
  )
}

/** 복습할 때마다 다른 예문 (복습 횟수로 돌아가며 고른다, 말해보카처럼 여러 문맥에서 보기) */
export function exampleAt(word: Word, index = 0): Example | undefined {
  const n = word.examples.length
  return n ? word.examples[((index % n) + n) % n] : undefined
}

/**
 * 그림 + 품사·뜻 + 예문(누르면 해석) + 연상 문장을 한 덩어리로 (이중 부호화)
 * exampleIndex: 몇 번째 예문을 대표로 보여 줄지 (복습 횟수)
 * allExamples: 나머지 예문도 아래에 「다른 예문」으로 (답한 뒤 보기)
 */
export function WordDetail({ word, exampleIndex = 0, allExamples = false }: { word: Word; exampleIndex?: number; allExamples?: boolean }) {
  const main = exampleAt(word, exampleIndex)
  const others = allExamples ? word.examples.filter((e) => e !== main) : []
  return (
    <div className="flex flex-col gap-4">
      {word.image && <MotionImage src={word.image.src} motion={word.motion} />}
      <Meaning word={word} />
      {main && <Sentence key={main.en} example={main} lemma={word.lemma} />}
      {others.length > 0 && (
        <div className="flex flex-col gap-3 border-t pt-4">
          <span className="text-xs font-semibold text-muted-foreground">다른 예문</span>
          {others.map((e) => (
            <Sentence key={e.en} example={e} lemma={word.lemma} small />
          ))}
        </div>
      )}
      {word.mnemonic && (
        <p className="rounded-md bg-secondary px-3 py-2 text-sm text-secondary-foreground">연상: {word.mnemonic}</p>
      )}
    </div>
  )
}
