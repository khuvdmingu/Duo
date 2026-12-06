import { Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { plainExample, targetOf } from '@/data/load'
import type { Word } from '@/data/types'
import { speaker } from '@/speech/tts'

const POS_KO: Record<string, string> = { n: '명사', v: '동사', adj: '형용사', adv: '부사', x: '' }

export function PosTag({ pos }: { pos: string }) {
  const t = POS_KO[pos] ?? pos
  return t ? <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">{t}</span> : null
}

export function SpeakButton({ text, rate }: { text: string; rate?: number }) {
  return (
    <Button variant="ghost" size="icon" aria-label="발음 듣기" onClick={() => speaker.speak(text, rate)}>
      <Volume2 />
    </Button>
  )
}

export function Sentence({ example, lemma }: { example: string; lemma: string }) {
  const t = targetOf(example, lemma)
  return (
    <p className="font-word text-lg leading-relaxed">
      {t.before}
      <b className="text-primary">{t.target}</b>
      {t.after}
      <SpeakButtonInline text={plainExample(example)} />
    </p>
  )
}

function SpeakButtonInline({ text }: { text: string }) {
  return (
    <button
      className="ml-1 inline-flex translate-y-0.5 text-muted-foreground hover:text-foreground"
      aria-label="예문 듣기"
      onClick={() => speaker.speak(text, 0.9)}
    >
      <Volume2 className="size-4" />
    </button>
  )
}

/** 그림 + 한글 뜻 + 예문 + 연상 문장을 한 덩어리로 보여 준다 (이중 부호화) */
export function WordDetail({ word }: { word: Word }) {
  return (
    <div className="flex flex-col gap-4">
      {word.image && (
        <img
          src={word.image.src}
          alt=""
          className="aspect-[4/3] w-full rounded-lg border object-cover"
          loading="lazy"
        />
      )}
      <p className="text-2xl font-semibold">{word.ko || '뜻을 아직 적지 않았습니다'}</p>
      {word.examples[0] && <Sentence example={word.examples[0].en} lemma={word.lemma} />}
      {word.examples[0]?.ko && <p className="text-sm text-muted-foreground">{word.examples[0].ko}</p>}
      {word.mnemonic && (
        <p className="rounded-md bg-secondary px-3 py-2 text-sm text-secondary-foreground">연상: {word.mnemonic}</p>
      )}
    </div>
  )
}
