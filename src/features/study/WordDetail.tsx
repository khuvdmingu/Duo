import { useState } from 'react'
import { Languages, Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { plainExample, targetOf } from '@/data/load'
import type { Example, Word } from '@/data/types'
import { speaker } from '@/speech/tts'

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
export function Sentence({ example, lemma }: { example: Example; lemma: string }) {
  const [open, setOpen] = useState(false)
  const t = targetOf(example.en, lemma)
  const canOpen = !!example.ko
  return (
    <div className="flex flex-col gap-2">
      <p
        className={`font-word text-lg leading-relaxed ${canOpen ? 'cursor-pointer' : ''}`}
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
            <Languages className="size-3.5" /> 문장을 누르면 해석
          </button>
        ))}
    </div>
  )
}

/** 그림 + 품사·뜻 + 예문(누르면 해석) + 연상 문장을 한 덩어리로 (이중 부호화) */
export function WordDetail({ word }: { word: Word }) {
  return (
    <div className="flex flex-col gap-4">
      {word.image && (
        <img src={word.image.src} alt="" className="aspect-[4/3] w-full rounded-lg border object-cover" loading="lazy" />
      )}
      <Meaning word={word} />
      {word.examples[0] && <Sentence example={word.examples[0]} lemma={word.lemma} />}
      {word.mnemonic && (
        <p className="rounded-md bg-secondary px-3 py-2 text-sm text-secondary-foreground">연상: {word.mnemonic}</p>
      )}
    </div>
  )
}
