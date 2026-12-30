import { useEffect, useState } from 'react'
import { pressable } from '@/lib/press'
import { lines } from '@/components/Lines'
import { ChevronDown, Languages, Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { plainExample, targetOf } from '@/data/load'
import { db } from '@/db/db'
import { KNOWN_STABILITY_DAYS, type AiNote, type CardRow, type Example, type Word } from '@/data/types'
import { toggleSenseCard } from '@/srs/session'
import { speaker } from '@/speech/tts'
import { MotionImage } from './MotionImage'
import { ask } from '@/lib/ask'
import { clearNote } from '@/lib/aiNotes'
import { useMeme } from '@/lib/imageStyle'
import { plainDots } from '@/lib/utils'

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

/** 글 끝에 붙는 듣기 단추. 그림은 20px, 누르는 자리는 56×52px (tap-56) */
function InlineSpeak({ label, text }: { label: string; text: string }) {
  return (
    <button
      className="tap-56 ml-2 inline-flex translate-y-1 text-muted-foreground active:text-primary"
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation()
        void speaker.speak(text, 0.9)
      }}
    >
      <Volume2 className="size-5" />
    </button>
  )
}

/** 마지막 낱말을 떼어 낸다: 듣기 단추를 그 낱말과 한 덩어리로 묶어, 단추만 다음 줄로 떨어지지 않게 */
export function cutLast(text: string): [string, string] {
  const i = text.trimEnd().lastIndexOf(' ')
  return i < 0 ? ['', text] : [text.slice(0, i + 1), text.slice(i + 1)]
}

const NUM = ['①', '②', '③', '④', '⑤', '⑥']

/**
 * 품사 태그 + 대표 뜻(크게) + 나머지 뜻(작게, 많이 쓰이는 순)
 * senseEdit: 나머지 뜻마다 「모름」 버튼 — 누르면 그 뜻만 묻는 「다른 뜻」 카드가 생긴다 (다시 누르면 취소)
 * part: 대표 뜻(main)과 나머지 뜻(more)을 떼어 그릴 때 (WordDetail 의 answerFirst: 사이에 그림이 들어간다)
 */
export function Meaning({ word, className = 'text-2xl', showMore = true, senseEdit = true, part }: { word: Word; className?: string; showMore?: boolean; senseEdit?: boolean; part?: 'main' | 'more' }) {
  const all = showMore ? (word.moreSenses ?? []) : []
  const more = part === 'main' ? [] : all
  const [cards, setCards] = useState<Map<number, CardRow>>(new Map())
  const [open, setOpen] = useState<number | null>(null)
  useEffect(() => setOpen(null), [word.id])
  useEffect(() => {
    if (!senseEdit || !more.length) return
    let stale = false
    void db.cards
      .where('wordId')
      .equals(word.id)
      .and((c) => c.skill === 'sense')
      .toArray()
      .then((cs) => !stale && setCards(new Map(cs.map((c) => [c.sense ?? -1, c]))))
    return () => {
      stale = true
    }
    // 뜻 글까지 본다 (12/24 V1): 단어장에서 순서만 바꾸면 개수가 같아 「모름」 표시가 옛 자리에 남았다
  }, [word.id, senseEdit, more.map((s) => s.ko).join('|')]) // eslint-disable-line react-hooks/exhaustive-deps

  async function toggle(i: number) {
    const on = await toggleSenseCard(word, i)
    const c = on ? await db.cards.get(`${word.id}|sense${i}`) : undefined
    setCards((m) => {
      const n = new Map(m)
      if (c) n.set(i, c)
      else n.delete(i)
      return n
    })
  }

  return (
    <div className="flex flex-col gap-2">
      {part !== 'more' && (
        <p className={`flex flex-wrap items-center gap-2 font-semibold ${className}`}>
          <PosTag pos={word.pos} />
          <span>
            {all.length > 0 && <span className="mr-1 text-primary">{NUM[0]}</span>}
            {word.ko ? plainDots(word.ko) : '뜻을 아직 적지 않았어요'}
          </span>
        </p>
      )}
      {more.map((s, i) => {
        const c = cards.get(i)
        const learned = c && c.fsrs.stability >= KNOWN_STABILITY_DAYS
        // 둘째 뜻 그림 (12/12): 작은 그림, 누르면 크게 (뜻 번호 = i + 1)
        const img = word.senseImg?.[i + 1]
        return (
          <div key={s.ko} className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-body text-muted-foreground">
              {img && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    setOpen((o) => (o === i ? null : i))
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                  aria-label={`${s.ko} 그림 ${open === i ? '접기' : '크게 보기'}`}
                  aria-expanded={open === i}
                  className={`h-9 w-12 shrink-0 overflow-hidden rounded-md border bg-card ${open === i ? 'ring-2 ring-primary' : ''}`}
                >
                  <img src={import.meta.env.BASE_URL + img} alt="" loading="lazy" className="h-full w-full object-cover" />
                </button>
              )}
              <p className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                {s.pos && s.pos !== word.pos && <PosTag pos={s.pos} className="opacity-80" />}
                <span>
                  <span className="mr-1">{NUM[i + 1]}</span>
                  {plainDots(s.ko)}
                </span>
                {/* 쓰임 등급 (12/31): 무엇부터 외울지 고를 때 보라고 자주 쓰는 뜻과 드문 뜻만 표시한다 */}
                {s.f === 1 && <span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">자주</span>}
                {s.f === 3 && <span className="rounded-full border px-2 py-0.5 text-xs">드묾</span>}
              </p>
              {senseEdit && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    void toggle(i)
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                  aria-pressed={!!c}
                  className={
                    c
                      ? `tap-44 h-8 shrink-0 rounded-full px-3 text-xs font-semibold ${learned ? 'bg-success-soft text-success' : 'bg-secondary text-secondary-foreground'}`
                      : 'tap-44 h-8 shrink-0 rounded-full border px-3 text-xs text-muted-foreground'
                  }
                >
                  {c ? (learned ? '익힘 ✓' : '외우는 중') : '+ 이 뜻도 외우기'}
                </button>
              )}
            </div>
            {img && open === i && <MotionImage key={`${word.id}-s${i + 1}`} src={img} />}
          </div>
        )
      })}
      {senseEdit && more.length > 0 && cards.size === 0 && (
        <p className="text-xs text-muted-foreground">{lines('모르는 뜻이 있으면 「+ 이 뜻도 외우기」를 눌러요. 그 뜻만 따로 카드로 나와요. 다시 누르면 그만둬요.')}</p>
      )}
    </div>
  )
}

/** 예문. 누르면 한글 해석이 펼쳐진다 (처음엔 영어로 먼저 이해해 보도록 숨김) */
export function Sentence({ example, lemma, small = false }: { example: Example; lemma: string; small?: boolean }) {
  const [open, setOpen] = useState(false)
  const t = targetOf(example.en, lemma)
  const canOpen = !!example.ko
  // 뒷말에 띄어쓰기가 없으면(마침표뿐이면) 목표 단어까지 단추와 묶는다
  const [rest, last] = /\s/.test(t.after.trimEnd()) ? cutLast(t.after) : ['', t.after]
  const tail = rest !== '' || /^\s/.test(t.after)
  return (
    <div className="flex flex-col gap-2">
      <p lang="en"
        className={`font-word leading-relaxed ${small ? 'text-body text-foreground/90' : 'text-lg'} ${canOpen ? 'cursor-pointer' : ''}`}
        onClick={() => canOpen && setOpen((o) => !o)}
      >
        {t.before}
        {tail && <b className="text-primary">{t.target}</b>}
        {rest}
        <span className="whitespace-nowrap">
          {!tail && <b className="text-primary">{t.target}</b>}
          {last}
          <InlineSpeak label="예문 듣기" text={plainExample(example.en)} />
        </span>
      </p>
      {canOpen &&
        (open ? (
          <p className="rounded-md bg-muted px-3 py-2 text-body text-foreground/90" {...pressable(() => setOpen(false))}>
            {example.ko}
          </p>
        ) : (
          // relative: 위 줄 끝 듣기 단추의 넓은 누르는 자리가 이 단추를 덮지 않게 (12/24 QA V6)
          <button className="relative flex w-fit items-center gap-1 text-xs text-muted-foreground" onClick={() => setOpen(true)}>
            <Languages className="size-4" /> 문장을 누르면 해석이 보여요
          </button>
        ))}
    </div>
  )
}

/**
 * 이 뜻의 예문과 원래 번호 (12/9 D2): 예문마다 몇 번째 뜻의 예문인지(s, 0 = 대표 뜻, 없으면 0) 적혀 있다.
 * 뜻 카드·빈칸 퀴즈는 대표 뜻 예문만, 다른 뜻 카드는 그 뜻 예문만 쓴다.
 */
export function senseExamples(word: Word, sense = 0): { e: Example; i: number }[] {
  return word.examples.map((e, i) => ({ e, i })).filter((x) => (x.e.s ?? 0) === sense)
}

/** 복습할 때마다 다른 예문 (복습 횟수로 돌아가며 고른다, 말해보카처럼 여러 문맥에서 보기). sense = 몇 번째 뜻(0 = 대표) */
function pickExample(word: Word, index: number, sense: number): { e: Example; i: number } | undefined {
  const xs = senseExamples(word, sense)
  return xs.length ? xs[((index % xs.length) + xs.length) % xs.length] : undefined
}

/**
 * 빈칸으로 낼 예문 모음 (12/23): 대표 뜻 예문 + 내도 되는 다른 품사 뜻(senses = moreSenses 색인, srs/pos.ts fillSenses)의 예문.
 * 대표 뜻 예문이 앞이라 첫 문장은 늘 대표 뜻이다. senses 를 안 주면 예전처럼 대표 뜻 예문만
 */
function fillPool(word: Word, senses: number[]): { e: Example; i: number }[] {
  const main = senseExamples(word)
  if (!senses.length) return main
  return [...main, ...word.examples.map((e, i) => ({ e, i })).filter((x) => senses.includes((x.e.s ?? 0) - 1))]
}

/** 빈칸 문장 하나와 그 이름 (q0 = quiz[0], e1 = examples[1]). 문장과 이름을 한곳에서 골라 답 기록이 어긋나지 않게 */
function pickQuiz(word: Word, index: number, senses: number[]): { e: Example; key: string } | undefined {
  const q = word.quiz ?? []
  const pool = fillPool(word, senses)
  // 짝수 번째 복습은 퀴즈 전용, 홀수 번째는 예문 — 전용 문장이 적어도 같은 문장만 나오지 않게
  if (q.length && (index % 2 === 0 || !pool.length)) {
    const n = Math.floor(index / 2) % q.length
    return { e: q[n], key: `q${n}` }
  }
  if (!pool.length) return undefined
  const x = pool[((index % pool.length) + pool.length) % pool.length]
  return { e: x.e, key: `e${x.i}` }
}

/**
 * 빈칸 퀴즈용 문장: 퀴즈 전용 문장이 있으면 그것부터 (본 예문과 번갈아), 없으면 대표 뜻 예문.
 * senses 를 주면 그 다른 품사 뜻의 예문도 돌아가며 낸다 (12/23: 품사를 문장 자리에서 익히게)
 */
export function quizExampleAt(word: Word, index = 0, senses: number[] = []): Example | undefined {
  return pickQuiz(word, index, senses)?.e
}

/** 빈칸 문장이 다른 품사 뜻의 예문이면 그 뜻 (한글 단서를 그 뜻으로 바꿔 보여 줄 때) */
export function exampleSense(word: Word, example: Example | undefined): { ko: string; pos?: string } | undefined {
  return example && (example.s ?? 0) > 0 ? word.moreSenses?.[example.s! - 1] : undefined
}

/** 몇 번째 예문을 보여 주나 (답 기록 LogRow.ex 용): e2 = examples[2] (원래 번호) */
export function exampleKey(word: Word, index = 0, sense = 0): string | undefined {
  const x = pickExample(word, index, sense)
  return x ? `e${x.i}` : undefined
}

/** quizExampleAt 과 같은 규칙으로 고른 문장의 이름: q0 = quiz[0], e1 = examples[1] */
export function quizExampleKey(word: Word, index = 0, senses: number[] = []): string | undefined {
  return pickQuiz(word, index, senses)?.key
}

/** 빈칸으로 낼 문장이 있나 (퀴즈 전용 문장이나 대표 뜻 예문) */
export const hasQuizSentence = (word: Word): boolean => !!word.quiz?.length || senseExamples(word).length > 0

export function exampleAt(word: Word, index = 0, sense = 0): Example | undefined {
  return pickExample(word, index, sense)?.e
}

const CIRCLED = '①②③④⑤⑥⑦⑧⑨'

/**
 * 그림 + 품사·뜻 + 예문(누르면 해석) + 연상 문장을 한 덩어리로 (이중 부호화)
 * exampleIndex: 몇 번째 예문을 대표로 보여 줄지 (복습 횟수)
 * allExamples: 나머지 예문도 아래에 「다른 예문」으로 (답한 뒤 보기)
 * answerFirst: 대표 뜻을 그림보다 먼저 (12/23). 떠올린 답과 맞춰 보고 스스로 채점하는 화면에서 쓴다:
 *   그림이 위에 있으면 작은 화면이나 큰 글자에서 뜻이 아래 채점 단추에 가렸다. 외우거나 찾아보는 화면은 그림이 먼저
 * coreHint: 뜻이 여럿인 단어에 「①번 뜻을 떠올렸으면 맞힌 것」이라고 한 줄 알린다 (12/31 대표 뜻 먼저). 스스로 채점하는 카드에서 쓴다:
 *   뜻이 여럿 보이면 다 떠올려야 「알았음」인 줄 알고 아는 단어를 틀렸다고 누르게 된다
 * foldMore: 나머지 뜻을 접어 둔다 (나머지 뜻을 배우기 전, srs/depth.ts). 누르면 펴진다
 */
export function WordDetail({ word, exampleIndex = 0, allExamples = false, answerFirst = false, coreHint = false, foldMore = false }: { word: Word; exampleIndex?: number; allExamples?: boolean; answerFirst?: boolean; coreHint?: boolean; foldMore?: boolean }) {
  const nMore = word.moreSenses?.length ?? 0
  const [moreOpen, setMoreOpen] = useState(false)
  useEffect(() => setMoreOpen(false), [word.id])
  const folded = foldMore && nMore > 0 && !moreOpen
  const main = exampleAt(word, exampleIndex)
  const others = allExamples ? word.examples.filter((e) => e !== main) : []
  // 대표 뜻이 아닌 뜻의 예문은 몇 번째 뜻인지 붙인다 (②③, 12/9 D2)
  const tagOf = (e: Example) => ((e.s ?? 0) > 0 ? `${CIRCLED[e.s!] ?? `${e.s! + 1}`} 뜻` : null)
  // 그림 스타일 (12/13): 밈 그림이 있는 단어(감정 형용사)는 밈·둘 다 랜덤일 때 밈 그림을 이야기 그림 대신
  const meme = useMeme(word.id, !!word.memeImg)
  const picture = meme ? (
    <MotionImage key={`${word.id}-meme`} src={word.memeImg} />
  ) : word.image || word.story ? (
    <MotionImage key={word.id} src={word.image?.src} story={word.story} motion={word.motion} />
  ) : null
  const loan = word.loan && <LoanLine loan={word.loan} />
  return (
    <div className="flex flex-col gap-4">
      {answerFirst && (picture || ((foldMore || coreHint) && nMore > 0)) ? (
        <>
          <Meaning word={word} part="main" />
          {coreHint && nMore > 0 && <p className="-mt-2 text-xs break-keep text-muted-foreground">①번 뜻을 떠올렸으면 맞힌 거예요.</p>}
          {loan}
          {picture}
          {folded ? (
            <button
              onClick={(e) => {
                e.stopPropagation()
                setMoreOpen(true)
              }}
              onPointerDown={(e) => e.stopPropagation()}
              aria-expanded={false}
              className="tap-44 flex h-9 items-center gap-1 self-start rounded-full border px-3 text-sm text-muted-foreground"
            >
              다른 뜻 {nMore}개 보기
              <ChevronDown className="size-4" aria-hidden />
            </button>
          ) : (
            nMore > 0 && <Meaning word={word} part="more" />
          )}
        </>
      ) : (
        <>
          {picture}
          <Meaning word={word} />
          {loan}
        </>
      )}
      {word.def && <DefinitionLine def={word.def} />}
      {word.hook && <HookLine hook={word.hook} />}
      {word.aiNote && <AiNoteLine key={`${word.id}-${word.aiNote.at}`} note={word.aiNote} wordId={word.id} />}
      {word.irr && <Irregular word={word} />}
      {!!(word.syn?.length || word.ant?.length) && <SynAnt word={word} />}
      {main && <Sentence key={main.en} example={main} lemma={word.lemma} />}
      {!!word.collocations?.length && <Collocations word={word} />}
      {others.length > 0 && (
        <div className="flex flex-col gap-3 border-t pt-4">
          <span className="text-xs font-semibold text-muted-foreground">다른 예문</span>
          {others.map((e) => (
            <div key={e.en} className="flex flex-col gap-1">
              {tagOf(e) && <span className="self-start rounded-full bg-muted px-2 py-0.5 text-cap text-muted-foreground">{tagOf(e)}</span>}
              <Sentence example={e} lemma={word.lemma} small />
            </div>
          ))}
        </div>
      )}
      {word.etym && <Etymology word={word} />}
      {word.mnemonic && (
        <p className="rounded-md bg-secondary px-3 py-2 text-sm text-secondary-foreground">연상: {word.mnemonic}</p>
      )}
    </div>
  )
}

/**
 * 한국어 외래어 (12/9): 이미 아는 외래어면 다리로 보여 주고(동족어 효과), 한국에서 쓰는 뜻이 다르면(콩글리시) 짚어 준다.
 * 뜻을 본 뒤(뒷면·상세)에만 보인다 — 앞면에 보이면 답을 알려 주는 셈이라
 */
export function LoanLine({ loan }: { loan: NonNullable<Word['loan']> }) {
  // 받침이 있으면 「은」 (12/24 QA V3: 「핸들」(…)는, 「스펙」…는)
  const eunNeun = (s: string) => {
    const c = s.charCodeAt(s.length - 1) - 0xac00
    return c >= 0 && c < 11172 && c % 28 ? '은' : '는'
  }
  if (loan.same) return <p className="-mt-2 text-meta text-muted-foreground">🔗 외래어 「{loan.ko}」: 같은 뜻으로 써요</p>
  // 설명이 비면 빈 괄호를 보이지 않는다 (12/22)
  const note = loan.note ? `(${plainDots(loan.note)})` : ''
  // 콩글리시: 한국에서 쓰는 뜻이 영어엔 없다 / 그 밖: 한국에선 다른 뜻(영어에도 있음)으로 주로 쓴다
  return loan.ff ? (
    <p className="-mt-2 text-meta leading-5 text-warning">⚠ 콩글리시예요. 한국에서 쓰는 「{loan.ko}」{note}{eunNeun(loan.ko)} 이 단어의 영어 뜻이 아니에요</p>
  ) : (
    <p className="-mt-2 text-meta leading-5 text-muted-foreground">🔗 외래어 「{loan.ko}」: 한국에선 주로 다른 뜻{note}으로 써요. 여기선 대표 뜻을 외워요</p>
  )
}

/** 유의어·반의어 (대표 뜻 기준) */
export function SynAnt({ word }: { word: Word }) {
  return (
    <div className="flex flex-col gap-2 text-note">
      {!!word.syn?.length && <SynRow label="≈ 비슷한 말" terms={word.syn} glosses={word.synKo} tone="success" />}
      {!!word.ant?.length && <SynRow label="↔ 반대말" terms={word.ant} glosses={word.antKo} tone="danger" />}
    </div>
  )
}

/** 칩마다 말 + 짧은 한글 뜻 (12/7: 뜻을 몰라서 비슷한 말이 도움이 안 되던 문제) */
function SynRow({ label, terms, glosses, tone }: { label: string; terms: string[]; glosses?: string[]; tone: 'success' | 'danger' }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className={`mr-1 text-xs font-semibold ${tone === 'success' ? 'text-success' : 'text-danger'}`}>{label}</span>
      {terms.map((t, i) => (
        <span
          key={t}
          className={`inline-flex items-baseline gap-1.5 rounded-full px-2.5 py-0.5 ${tone === 'success' ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'}`}
        >
          <span lang="en" className="font-word text-note">{t}</span>
          {glosses?.[i] && <span className="text-cap text-foreground/70">{glosses[i]}</span>}
        </span>
      ))}
    </div>
  )
}

/** 불규칙 변화: go → went → gone 처럼 원형부터 이어서. 「a/b」는 둘 다 되는 말 */
const IRR_LABEL = { verb: ['과거', '과거분사'], plural: ['복수'], compare: ['비교급', '최상급'] } as const
export function Irregular({ word }: { word: Word }) {
  const irr = word.irr!
  const labels = IRR_LABEL[irr.kind]
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-warning/30 bg-warning/5 px-4 py-3">
      <span className="text-xs font-semibold text-warning">불규칙 변화, 외워 두세요</span>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="flex flex-col rounded-md bg-card px-2.5 py-1 leading-tight">
          <span lang="en" className="font-word text-body font-bold">{word.lemma}</span>
          <span className="text-cap text-muted-foreground">{irr.kind === 'plural' ? '단수' : irr.kind === 'compare' ? '원급' : '원형'}</span>
        </span>
        {irr.forms.map((f, i) => (
          <span key={i} className="flex items-center gap-1.5">
            <span className="text-muted-foreground">→</span>
            <span className="flex flex-col rounded-md bg-card px-2.5 py-1 leading-tight">
              <span lang="en" className="font-word text-body font-bold">{f.replace('/', ' / ')}</span>
              <span className="text-cap text-muted-foreground">{labels[i]}</span>
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}

const HOOK_KIND: Record<string, string> = { sound: '소리로 외우기', part: '쪼개서 외우기', scene: '장면으로 외우기', pair: '짝으로 외우기', ko: '아는 말로 외우기' }

/**
 * Claude 에게 받은 외우는 법 (12/22, lib/aiNotes.ts): 자꾸 틀리는 단어를 물어 받은 답을 넣은 것.
 * 받은 글이라 글자로만 그린다. 영어 칸(단어, 문장)은 lang="en"
 */
export function AiNoteLine({ note, wordId }: { note: AiNote; wordId: string }) {
  const [gone, setGone] = useState(false)
  if (gone) return null
  const clear = async () => {
    if (!(await ask({ title: '이 외우는 법을 지울까요?', text: '오답노트에서 다시 물어보면 새로 받을 수 있어요.', yes: '지우기', danger: true }))) return
    await clearNote(wordId)
    setGone(true)
  }
  return (
    <div className="flex flex-col gap-1 rounded-md bg-secondary px-3 py-2">
      <span className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-primary">💡 Claude에게 받은 외우는 법</span>
        <button className="tap-44 shrink-0 text-xs text-muted-foreground" onClick={() => void clear()}>
          지우기
        </button>
      </span>
      <p className="text-note leading-6">{note.tip}</p>
      {note.why && <p className="text-cap leading-5 text-muted-foreground">자꾸 틀리는 까닭: {note.why}</p>}
      {note.vs?.map((v) => (
        <p key={v.w} className="text-note leading-6">
          {'헷갈리는 단어 '}
          <span lang="en" className="font-semibold">
            {v.w}
          </span>
          {': '}
          {v.diff}
        </p>
      ))}
      {note.ox && (
        <div className="flex flex-col text-note leading-6" lang="en">
          <span>⭕ {note.ox.o}</span>
          <span className="text-muted-foreground">❌ {note.ox.x}</span>
        </div>
      )}
      {note.ex && (
        <div className="flex flex-col">
          <span lang="en" className="text-note leading-6">
            {note.ex.en}
          </span>
          {note.ex.ko && <span className="text-cap leading-5 text-muted-foreground">{note.ex.ko}</span>}
        </div>
      )}
    </div>
  )
}

/**
 * 기억 고리 (12/11): 단어 모양(소리·철자)에서 대표 뜻으로 건너가는 한 줄 (AI 가 씀, data/inbox/STUDY-BRIEF.md).
 * 소리 연상(키워드법)은 놀이일 뿐 어원이 아니라서 그렇다고 적는다 — 어원은 아래 「어원」 칸(확실한 것만)
 */
export function HookLine({ hook }: { hook: NonNullable<Word['hook']> }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-semibold text-primary">
        🧠 {HOOK_KIND[hook.type] ?? '외우는 고리'}
        {hook.type === 'sound' && <span className="font-normal text-muted-foreground"> (소리 놀이예요, 어원은 아니에요)</span>}
      </span>
      <p className="text-note leading-6">{plainDots(hook.ko)}</p>
    </div>
  )
}

/** 영영 풀이 (12/11): 대표 뜻을 쉬운 영어 한 줄로 — DET 는 영어로만 묻는다. 누르면 발음 */
export function DefinitionLine({ def }: { def: string }) {
  const [head, last] = cutLast(def)
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-semibold text-muted-foreground">영어로 풀면</span>
      <p lang="en" className="font-word text-body leading-6 text-foreground/90">
        {head}
        <span className="whitespace-nowrap">
          {last}
          <InlineSpeak label="풀이 듣기" text={def} />
        </span>
      </p>
    </div>
  )
}

/**
 * 자주 붙는 말 (12/11): 단어를 덩어리째(make a decision) 외우면 말하기·쓰기에서 바로 꺼내 쓴다.
 * 한국어와 다르게 말하는 짝(동사 고르기·전치사·heavy rain)을 먼저 골랐다. 줄을 누르면 발음
 */
export function Collocations({ word }: { word: Word }) {
  return (
    <div className="flex flex-col">
      <span className="text-xs font-semibold text-muted-foreground">자주 붙는 말</span>
      {word.collocations!.map((c) => {
        const t = targetOf(c.en, word.lemma)
        return (
          // 줄 전체가 듣기 단추 (높이 44px, 12/22)
          <button key={c.en} className="-mx-2 flex min-h-11 items-center gap-2.5 rounded-md px-2 py-1 text-left active:bg-muted" onClick={() => void speaker.speak(plainExample(c.en), 0.9)}>
            <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
              <span lang="en" className="font-word text-body">
                {t.before}
                <b className="text-primary">{t.target}</b>
                {t.after}
              </span>
              <span className="text-meta text-muted-foreground">{plainDots(c.ko)}</span>
            </span>
            <Volume2 className="size-5 shrink-0 text-muted-foreground" />
          </button>
        )
      })}
    </div>
  )
}

const ETYM_KIND: Record<string, string> = { morpheme: '조각으로 보기', compound: '두 단어가 합쳐짐', history: '이름의 유래', shift: '뜻이 바뀐 이야기' }

/** 어원: 조각(접두사·어근·접미사)마다 뜻 → 한 줄로 이어 지금 뜻이 되는 이유. 같은 어원 단어도 */
export function Etymology({ word }: { word: Word }) {
  const e = word.etym!
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-primary/25 bg-primary/5 px-4 py-3">
      <span className="text-xs font-semibold text-primary">어원, {ETYM_KIND[e.type] ?? '어원'}</span>
      {e.parts && e.parts.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {e.parts.map((p, i) => (
            <span key={i} className="flex items-center gap-1.5">
              {i > 0 && <span className="text-muted-foreground">+</span>}
              <span className="flex flex-col rounded-md bg-card px-2 py-1 leading-tight">
                <span lang="en" className="font-word text-body font-bold">{p.text}</span>
                {p.ko && <span className="text-cap text-muted-foreground">{plainDots(p.ko)}</span>}
              </span>
            </span>
          ))}
        </div>
      )}
      <p className="text-note leading-6">{plainDots(e.ko)}</p>
      {e.story && (
        <div className="flex flex-col gap-1 rounded-md bg-card px-3 py-2">
          <span className="text-cap font-semibold text-muted-foreground">어원 이야기</span>
          <p className="text-meta leading-6 text-foreground/90">{lines(e.story)}</p>
        </div>
      )}
      {word.family && word.family.length > 0 && (
        <p className="text-cap text-muted-foreground">
          같은 어원: <span lang="en" className="font-word">{word.family.join(', ')}</span>
        </p>
      )}
    </div>
  )
}
