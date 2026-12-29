import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Picking } from '@/components/Picking'
import { TopBar } from '@/components/TopBar'
import { LeaveSheet, useBackGuard } from '@/components/LeaveSheet'
import { recordMeaningMix } from '@/srs/meaningMix'
import { Emoji } from '@/components/Emoji'
import { KiwiStage } from '@/components/KiwiStage'
import { lines } from '@/components/Lines'
import { SceneArt } from '@/components/SceneArt'
import { PairArt } from '@/components/PairArt'
import { PAIR_ART_PER_ROUND, pairArtFirst, pairArtFor, pairArtUrl } from '@/data/pairArt'
import { NEAR_ART_PER_ROUND, nearArtFor, nearArtUrl, nearPartner } from '@/data/nearArt'
import { allWords, db, getKV, setKV, wordsById } from '@/db/db'
import { targetOf } from '@/data/load'
import type { Example, Word } from '@/data/types'
import { pickFx, useBeat } from '@/components/beat/Beat'
import { EndBar } from '@/components/beat/EndBar'
import { RoundEnd } from '@/components/beat/RoundEnd'
import { cn, shuffle, plainDots } from '@/lib/utils'
import { buzz, isMuted } from '@/lib/sfx'
import { announce } from '@/lib/announce'
import { useClearOfBar } from '@/lib/clearOfBar'
import { scrollTop } from '@/lib/scrollMemory'
import { missSpelling } from '@/srs/session'
import { speaker } from '@/speech/tts'
import { voiceText } from '@/speech/voiceFix'
import { quizExampleAt, senseExamples } from './WordDetail'
import { koParts } from '@/data/senses'
import { eitherFits } from '@/data/sameMeaning'
import { KNOWN_STABILITY_DAYS } from '@/data/types'
import { BOTH_FIT, ODD_FIT } from '@/data/confuseHint'

/*
 * 헷갈리는 철자 구분 (12/7): adapt·adopt, infection·injection 처럼 철자가 비슷한 짝을 문장 빈칸에서 고른다.
 * - 짝은 build-words 가 미리 계산 (Word.conf: 앞 두 글자 같고 1~2글자 차이 + 유명한 혼동 짝)
 * - 배우는 중·아는 단어를 먼저, 모자라면 목표 수준 단어로 한 판 10문제
 * - 고른 뒤 짝 단어들의 뜻을 나란히 보여 준다. 틀리면 그 단어 빈칸(철자) 카드에 「몰랐음」을 남긴다
 */
const ROUND = 10

/**
 * 비슷한 뜻 구분 (12/9 C4-3): 뜻이 가까운 단어는 처음 배울 땐 떼어 놓고(pickFrom), 둘 다 자리 잡은 뒤(뜻 카드 안정도 7일
 * 또는 원래 앎)에 일부러 나란히 놓고 고르게 한다. 재료는 가까운 단어(nn)와 같은 의미 묶음(sem·같은 품사).
 * 문장 해석을 같이 보여 줘서 뜻이 거의 같은 말끼리도 문맥으로 가를 수 있게 하고, 뜻 토막이 겹치는 말은 보기에서 뺀다.
 * 채점 없는 연습: 틀려도 카드에 남기지 않는다.
 * 그림 있는 짝(data/nearArt.ts, 12/27)이 둘 다 자리 잡은 단어면 한 판에 둘까지 꼭 넣고, 고른 뒤 두 장면을 나란히 보여 준다.
 */
export type ConfuseKind = 'spell' | 'meaning'

interface Q {
  word: Word
  ex: Example
  before: string
  after: string
  answer: string
  /** ko2 = 둘째 뜻 (철자 구분에서만): 짝 그림이 둘째 뜻을 그린 단어가 있어서 그림 아래에는 두 뜻을 같이 쓴다 (adopt 의 입양하다, principal 의 교장) */
  options: { lemma: string; ko: string; ok: boolean; ko2?: string; say?: string }[]
  /** 철자 구분에서도 고르기 전에 해석을 보여 줄까 (문법 낱말끼리 품사까지 같은 짝, 문장에 다른 보기도 어울리는 단어) */
  hint?: boolean
}

/**
 * 문법 낱말의 품사. 이 품사끼리 짝이 된 보기(whenever 와 wherever)는 영어 문장만 봐서는 둘 다 맞을 수 있다
 * (You can study ___ you have a quiet space.) → 고르기 전에 해석을 같이 보여 준다 (12/27)
 */
const GRAMMAR_POS = new Set(['conj', 'det', 'pron', 'prep'])

/**
 * 「비슷한 뜻」에서 묻지 않는 품사: 가까운 단어라고 해도 eleven 과 twelve, a 와 the, he 와 him 이라
 * 뜻이 비슷한 짝이 아니고 너무 쉽다 (12/27)
 */
const NOT_SIMILAR = new Set(['num', 'det', 'pron', 'exclam'])
/** 카드 없이 「알아요」로만 뺀 단어 가운데 아주 쉬운 것은 맨 뒤로 (monkey 와 banana) */
const easy = (w: Word) => Number(w.level === 'A1' || w.level === 'A2')

export async function buildMeaningRound(): Promise<Q[]> {
  // 단어는 한 벌에서 거른다 (12/28: 저장소에서 하나씩 거르면 몇 배 느리다, db.ts allWords)
  const words = (await allWords()).filter((w) => !!w.ko && !NOT_SIMILAR.has(w.pos) && (w.status === 'learning' || w.status === 'known'))
  const stab = new Map((await db.cards.where('skill').equals('meaning').toArray()).map((c) => [c.wordId, c.fsrs.stability]))
  // 12/10 V1: 뜻 카드가 있는 단어 먼저 (「알아요」로만 뺀 단어보다 실제로 본 단어)
  const pool = words.filter((w) => w.status === 'known' || (stab.get(w.id) ?? 0) >= KNOWN_STABILITY_DAYS).sort((a, b) => Number(stab.has(b.id)) - Number(stab.has(a.id)))
  const byId = new Map(pool.map((w) => [w.id, w]))
  const bySem = new Map<number, Word[]>()
  for (const w of pool) if (w.sem !== undefined) (bySem.get(w.sem) ?? bySem.set(w.sem, []).get(w.sem)!).push(w)
  const byKey = new Map(pool.map((w) => [`${w.lemma}#${w.pos}`, w]))
  const make = (w: Word): Q | null => {
    // 대표 뜻 예문 중 해석이 있고, 빈칸 단어가 기본형 그대로인 것 (12/10 V1: 보기가 기본형이라 변화형 문장은 답이 티 났다)
    const ex = shuffle(senseExamples(w).map((x) => x.e)).find((e) => !!e.ko && targetOf(e.en, w.lemma).target.toLowerCase() === w.lemma)
    if (!ex) return null
    const mine = new Set(koParts(w.ko))
    const sentence = ex.en.toLowerCase()
    // 12/10 V1: 같은 품사만 · 유의어 양쪽 막기 · 보기 낱말이 문장에 이미 있으면 빼기 (뜻 확인 4지선다와 같은 규칙)
    const fit = (x: Word) =>
      x.pos === w.pos &&
      x.id !== w.id &&
      x.lemma !== w.lemma &&
      !w.syn?.includes(x.lemma) &&
      !x.syn?.includes(w.lemma) &&
      !eitherFits(w.lemma, x.lemma) &&
      !new RegExp(`\\b${x.lemma.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(sentence) &&
      !koParts(x.ko).some((k) => mine.has(k))
    // 그림으로 짝지은 단어가 먼저: 고른 뒤 두 장면이 나란히 나온다
    const near = [byKey.get(`${nearPartner(w)}#${w.pos}`), ...(w.nn ?? []).map((id) => byId.get(id)), ...shuffle(bySem.get(w.sem ?? -1) ?? [])].filter((x): x is Word => !!x)
    const others: Word[] = []
    for (const x of near) if (others.length < 2 && fit(x) && !others.some((o) => o.id === x.id)) others.push(x)
    if (!others.length) return null
    const t = targetOf(ex.en, w.lemma)
    return {
      word: w,
      ex,
      before: t.before,
      after: t.after,
      answer: t.target,
      options: shuffle([{ lemma: w.lemma, say: voiceText(w), ko: w.ko, ok: true }, ...others.map((o) => ({ lemma: o.lemma, say: voiceText(o), ko: o.ko, ok: false }))]),
    }
  }
  const order = [...shuffle(pool.filter((w) => stab.has(w.id))), ...shuffle(pool.filter((w) => !stab.has(w.id))).sort((a, b) => easy(a) - easy(b))]
  // 그림 있는 짝 (12/27): 한 짝에서는 한 문제만
  const pictured: Q[] = []
  const used = new Set<string>()
  for (const w of order) {
    if (pictured.length >= NEAR_ART_PER_ROUND) break
    const mate = nearPartner(w)
    if (!mate || used.has(w.id) || !byKey.has(`${mate}#${w.pos}`)) continue
    const q = make(w)
    if (!q || !nearArtFor(w, q.options.map((o) => o.lemma))) continue
    pictured.push(q)
    used.add(w.id).add(byKey.get(`${mate}#${w.pos}`)!.id)
  }
  const out: Q[] = []
  for (const w of order) {
    if (out.length + pictured.length >= ROUND) break
    const q = used.has(w.id) ? null : make(w)
    if (q) out.push(q)
  }
  // 늘 첫 문제로 나오지는 않게 아무 자리에나 끼운다 (나머지 순서는 그대로: 쉬운 단어가 뒤)
  for (const q of pictured) out.splice(Math.floor(Math.random() * (out.length + 1)), 0, q)
  return out
}

const RECENT_KEY = 'confuseRecent'
/** 요즘 낸 단어로 기억할 수 (세 판) */
const RECENT_MAX = 30

export async function buildRound(): Promise<Q[]> {
  const all = (await allWords()).filter((w) => !!w.conf?.length && w.status !== 'suspended')
  const byId = await wordsById(all.flatMap((w) => w.conf ?? []))
  // 배운 단어 먼저, 그 안에서는 요즘 낸 단어를 뒤로 (12/28: 「한 판 더」가 앞 판과 거의 같았다)
  const recent = new Set(await getKV<string[]>(RECENT_KEY, []))
  const mine = shuffle(all.filter((w) => w.status === 'learning' || w.status === 'known')).sort((a, b) => Number(recent.has(a.id)) - Number(recent.has(b.id)))
  const rest = shuffle(all.filter((w) => w.status !== 'learning' && w.status !== 'known'))
  const make = (w: Word): Q | null => {
    // 빈칸 단어가 기본형 그대로인 문장만 (보기도 기본형이라). 예문은 대표 뜻 것만 (12/9 D2)
    const exs = [...(w.quiz ?? []), ...senseExamples(w).map((x) => x.e)]
    const ex = exs.find((e) => targetOf(e.en, w.lemma).target.toLowerCase() === w.lemma) ?? (exs.length ? quizExampleAt(w, 0) : undefined)
    if (!ex) return null
    const t = targetOf(ex.en, w.lemma)
    if (t.target.toLowerCase() !== w.lemma) return null
    const others = (w.conf ?? []).map((id) => byId.get(id)).filter((x): x is Word => !!x)
    if (!others.length) return null
    return {
      word: w,
      ex,
      before: t.before,
      after: t.after,
      answer: t.target,
      options: shuffle([{ lemma: w.lemma, say: voiceText(w), ko: w.ko, ko2: w.moreSenses?.[0]?.ko, ok: true }, ...others.map((o) => ({ lemma: o.lemma, say: voiceText(o), ko: o.ko, ko2: o.moreSenses?.[0]?.ko, ok: false }))]),
      // 문법 낱말끼리 품사까지 같거나, 읽어 보니 다른 보기도 문장에 어울리는 단어 (data/confuseHint.ts)
      hint: BOTH_FIT.has(w.id) || ODD_FIT.has(w.id) || (GRAMMAR_POS.has(w.pos) && others.some((o) => o.pos === w.pos)),
    }
  }
  // 그림 있는 짝(유명한 혼동 짝과 철자가 비슷한 짝)은 한 판에 하나나 둘을 꼭 넣는다 (12/26, pairArt.ts): 내 단어가 먼저이고, 내 단어에 없으면 아직 안 배운 단어에서 고른다.
  // 문제로 만들 수 있고 보기에 짝이 같이 나오는 단어만 당긴다 (그래야 그림이 나온다). 끝에서 순서를 다시 섞어 늘 첫 문제로 나오지는 않게 한다
  const shows = (w: Word) => {
    const q = make(w)
    return !!q && !!pairArtFor(w.lemma, q.options.map((o) => o.lemma))
  }
  const out: Q[] = []
  for (const w of pairArtFirst([...mine, ...rest], PAIR_ART_PER_ROUND, shows)) {
    if (out.length >= ROUND) break
    const q = make(w)
    if (q) out.push(q)
  }
  await setKV(RECENT_KEY, [...[...recent].filter((id) => !out.some((q) => q.word.id === id)), ...out.map((q) => q.word.id)].slice(-RECENT_MAX)).catch(() => {}) // 못 적어도 판은 연다
  return shuffle(out)
}

interface Missed {
  right: Q['options'][number]
  picked: Q['options'][number]
}

/** 틀린 짝: 정답 위, 내가 고른 단어 아래. 누르면 두 단어를 차례로 읽어 준다 */
function MissedList({ list }: { list: Missed[] }) {
  // 단어마다 받아 둔 음성을 쓰게 따로 읽는다. 그 사이 다른 짝을 누르거나 나가면 둘째는 읽지 않는다
  const turn = useRef(0)
  useEffect(
    () => () => {
      turn.current++
      speaker.stop()
    },
    [],
  )
  const say = async (a: string, b: string) => {
    const t = ++turn.current
    await speaker.speak(a)
    if (t === turn.current) void speaker.speak(b)
  }
  return (
    <section className="flex w-full flex-col gap-2 pt-2 text-left">
      <h3 className="text-meta font-semibold text-muted-foreground">헷갈린 짝 {list.length}개, 누르면 읽어 줘요</h3>
      {list.map(({ right, picked }, k) => (
        <button key={k} className="flex flex-col gap-1 rounded-lg border bg-card px-4 py-3 text-left active:bg-muted" onClick={() => void say(right.say ?? right.lemma, picked.say ?? picked.lemma)}>
          {[right, picked].map((o) => (
            <span key={o.lemma} className="flex items-baseline gap-2">
              <span className="sr-only">{o.ok ? '정답' : '내가 고른 단어'}</span>
              <span aria-hidden className={cn('w-4 shrink-0 text-center text-note font-bold', o.ok ? 'text-success' : 'text-danger')}>
                {o.ok ? '✓' : '✗'}
              </span>
              <span lang="en" className="font-word text-lead font-semibold">
                {o.lemma}
              </span>
              <span className="min-w-0 text-note break-keep text-muted-foreground">{o.ko}</span>
            </span>
          ))}
        </button>
      ))}
    </section>
  )
}

export function ConfuseScreen({ onExit, onStudy, kind = 'spell' }: { onExit: () => void; /** 낼 것이 없을 때 학습 시작으로 */ onStudy: () => void; kind?: ConfuseKind }) {
  const [qs, setQs] = useState<Q[] | null>(null)
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const sentence = useRef<HTMLParagraphElement>(null)
  useClearOfBar(sentence, qs?.[i])
  // 답하면 문장 위의 해석과 그림이 빠져 문장이 위로 올라간다. 올려 둔 채면 제목 줄 밑으로 들어가니 맨 위로 (12/27)
  useLayoutEffect(() => {
    if (picked) scrollTop()
  }, [picked])
  const pickedAt = useRef(0)
  /** 「다음」으로 새 문제가 뜬 때 */
  const wentAt = useRef(-1000)
  const [score, setScore] = useState(0)
  /** 틀린 문제: 끝 화면에서 정답과 고른 단어를 나란히 다시 본다 (12/28) */
  const [missed, setMissed] = useState<Missed[]>([])
  /** 틀린 철자를 빈칸 카드에 남기지 못했다 (저장 공간 부족) */
  const [unsaved, setUnsaved] = useState(false)
  const meaning = kind === 'meaning'
  const on = useBeat()
  const title = meaning ? '비슷한 뜻' : '헷갈리는 철자'

  const [failed, setFailed] = useState(false)
  const start = () => {
    setQs(null)
    setI(0)
    setPicked(null)
    setScore(0)
    setMissed([])
    setUnsaved(false)
    setFailed(false)
    ;(meaning ? buildMeaningRound() : buildRound()).then(setQs, (e) => {
      console.warn('짝 고르기 실패', e)
      setFailed(true)
    })
  }
  useEffect(start, []) // eslint-disable-line react-hooks/exhaustive-deps

  // 중간에 나가기 (12/10): 답마다 이미 남으니(철자 틀림은 빈칸 카드에) 결과만 보고 나갈지 묻는다. 휴대폰 뒤로 가기도 같이
  const [ask, setAsk] = useState(false)
  const answered = i + (picked ? 1 : 0)
  const leave = () => (qs && answered > 0 && i < qs.length ? setAsk(true) : onExit())
  useBackGuard(leave)

  if (!qs) return <Picking title={title} text="짝을 고르는 중…" failed={failed} onRetry={start} onBack={onExit} />
  if (!qs.length)
    return (
      <div className="flex min-h-full flex-col">
        <TopBar title={title} onBack={onExit} />
        <div className="flex flex-col gap-4 p-8">
          <SceneArt name="emptypair" className="self-center" />
          <p className="text-left text-muted-foreground">
            {meaning ? lines('연습할 짝이 아직 없어요. 뜻을 일주일 넘게 기억하는 단어가 늘면 뜻이 가까운 짝끼리 나와요.') : '연습할 짝이 아직 없어요.'}
          </p>
        </div>
        <div className="action-bar mt-auto flex flex-col">
          <Button size="lg" className="w-full" onClick={onStudy}>
            새 단어 배우기
          </Button>
        </div>
      </div>
    )

  if (i >= qs.length)
    return (
      <div className="flex min-h-full flex-col">
        <TopBar title={title} onBack={onExit} />
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <RoundEnd pic={<Emoji name={score >= qs.length * 0.8 ? 'trophy' : 'light-bulb'} className="size-20" />} score={score} good={score >= qs.length * 0.8} title={(n) => <>{qs.length}개 중 {n}개 맞혔어요</>}>
            <p className="text-sm text-muted-foreground">
              {lines(unsaved ? '틀린 단어를 빈칸 카드에 남기지 못했어요. 폰의 저장 공간을 확인해 주세요.' : !missed.length ? '모두 가려냈어요.' : meaning ? '뜻이 가까운 단어는 나란히 견줘 볼수록 또렷해져요. 채점에는 안 들어가요.' : '틀린 단어는 빈칸 카드로 철자를 한 번 더 연습해요.')}
            </p>
          </RoundEnd>
          {missed.length > 0 && <MissedList list={missed} />}
        </div>
        <EndBar>
          <Button size="lg" onClick={start}>
            한 판 더
          </Button>
          <Button size="lg" variant="ghost" onClick={onExit}>
            나가기
          </Button>
        </EndBar>
      </div>
    )

  const q = qs[i]
  // 그림 있는 짝이면 그 둘은 그림 아래에 쓰고, 나머지 보기만 목록으로. 철자가 헷갈리는 짝과 뜻이 가까운 짝은 그림이 따로다
  const lemmas = q.options.map((o) => o.lemma)
  const art = meaning ? nearArtFor(q.word, lemmas) : pairArtFor(q.word.lemma, lemmas)
  const listed = art ? q.options.filter((o) => !art.includes(o.lemma)) : q.options
  const choose = (o: Q['options'][number]) => {
    // 「다음」 자리에 새 문제의 보기가 떠서 빠른 두 번째 누름이 보지도 않은 답을 골랐고, 틀린 것으로 적혔다 (12/28)
    if (picked || performance.now() - wentAt.current < 300) return
    pickedAt.current = performance.now()
    setPicked(o.lemma)
    buzz(o.ok ? 12 : [20, 40, 20])
    // 맞았는지가 색으로만 보였다 (Duet U8). 소리는 단어 읽기와 겹치니 화면 읽기에만 알린다
    announce(o.ok ? '정답' : `오답, 정답은 ${q.word.lemma}`)
    const right = q.options.find((x) => x.ok)
    if (!o.ok && right) setMissed((m) => [...m, { right, picked: o }])
    if (o.ok) setScore((s) => s + 1)
    // 철자 구분에서 틀리면 빈칸 카드에 남긴다. 비슷한 뜻은 채점 없는 연습이지만 오답노트 「헷갈린 뜻」에는 남긴다 (12/10)
    else if (!meaning) void missSpelling(q.word.id, o.lemma, new Date(), { fmt: 'confuse' }).catch(() => setUnsaved(true))
    else void recordMeaningMix({ wordId: q.word.id, ko: o.ko, lemma: o.lemma, at: Date.now(), src: 'similar' }).catch(() => {})
    // 「소리 끄기」면 저절로 읽지 않는다. 듣기 단추를 직접 누르면 난다 (12/28)
    if (!isMuted()) void speaker.speak(voiceText(q.word))
  }

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title={title} onBack={leave} right={<span className="pr-3 text-sm text-muted-foreground tabular-nums">{i + 1} / {qs.length}</span>} />
      {ask && (
        <LeaveSheet
          practice
          summary={`${answered}문제 중 ${score}개 맞혔어요.`}
          note={meaning ? '채점 없는 연습이라 그냥 나가도 돼요.' : '틀린 철자는 이미 빈칸 카드에 남겨 뒀어요. 그냥 나가도 돼요.'}
          onSave={() => {
            setAsk(false)
            setQs(qs.slice(0, answered))
            setI(answered)
            setPicked(null)
          }}
          onDiscard={onExit}
          onStay={() => setAsk(false)}
        />
      )}
      <div className="flex flex-1 flex-col gap-5 px-4 pt-2">
        {i === 0 && !picked && <KiwiStage count={1} mood="joy" height={80} say={meaning ? '🔍 뜻이 비슷해도 쓰임이 달라요' : '🔍 비슷해 보여도 뜻이 달라요'} className="-mb-2 w-full" />}
        <span className="text-sm text-muted-foreground">{meaning ? '해석에 맞는 단어를 고르세요' : '빈칸에 맞는 단어를 고르세요'}</span>
        {(meaning || q.hint) && !picked && q.ex.ko && <p className="-mb-2 text-body text-muted-foreground">{q.ex.ko}</p>}
        <p ref={sentence} lang="en" className="font-word text-xl leading-loose">
          {q.before}
          <span className={cn('inline-block min-w-16 border-b-2 border-primary px-1 font-bold', picked && (q.options.find((o) => o.lemma === picked)?.ok ? 'text-success' : 'text-danger'), picked && pickFx(on, !!q.options.find((o) => o.lemma === picked)?.ok))}>
            {picked ? q.answer : ' '}
          </span>
          {q.after}
        </p>
        {picked && (
          // 내 답이 맞았는지 글로도 (Duet U8: 빈칸 색으로만 보였다. 아래 ✓ 목록은 정답 표시라 내 답이 아니다)
          <p className={cn('-mt-2 text-note font-semibold', q.options.find((o) => o.lemma === picked)?.ok ? 'text-success' : 'text-danger')}>
            {q.options.find((o) => o.lemma === picked)?.ok ? '✓ 맞았어요' : <>✗ 고른 답: <span lang="en" className="font-word">{picked}</span></>}
          </p>
        )}
        {picked && q.ex.ko && <p className="-mt-2 text-note text-muted-foreground">{q.ex.ko}</p>}
        {picked && art && (
          // 그림 있는 짝 (12/26): 두 단어의 장면을 나란히, 그 아래에 단어와 뜻. 이 둘은 아래 목록에서 뺀다
          <PairArt
            pair={art}
            url={meaning ? nearArtUrl : pairArtUrl}
            caption={(lemma) => {
              const o = q.options.find((x) => x.lemma === lemma)
              if (!o) return null
              return (
                <span className="flex flex-col gap-0.5 text-note">
                  <span className="flex items-center gap-1.5">
                    {o.ok ? <Check className="size-4 shrink-0 text-success" /> : <X className="size-4 shrink-0 text-muted-foreground" />}
                    <span lang="en" className="min-w-0 font-word text-md font-semibold">{o.lemma}</span>
                  </span>
                  <span className="text-muted-foreground">{plainDots(o.ko2 ? `${o.ko}, ${o.ko2}` : o.ko)}</span>
                </span>
              )
            }}
          />
        )}
        {picked && listed.length > 0 && (
          // 짝 단어 뜻을 나란히: 어디가 다른지 보이게
          <div className="flex flex-col gap-1.5 rounded-lg bg-muted/50 px-3 py-3">
            {listed.map((o) => (
              <div key={o.lemma} className="flex items-baseline gap-2 text-note">
                {o.ok ? <Check className="size-4 shrink-0 self-center text-success" /> : <X className="size-4 shrink-0 self-center text-muted-foreground" />}
                <span lang="en" className="font-word text-md font-semibold">{o.lemma}</span>
                <span className="min-w-0 text-muted-foreground">{plainDots(o.ko)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="action-bar flex flex-col gap-2">
        {!picked ? (
          q.options.map((o) => (
            <Button lang="en" key={o.lemma} size="lg" variant="outline" className="h-12 justify-start font-word text-lg" onClick={() => choose(o)}>
              {o.lemma}
            </Button>
          ))
        ) : (
          <Button
            size="lg"
            onClick={() => {
              // 보기 자리에 바로 「다음」이 떠서 빠른 두 번째 누름이 답을 보기도 전에 넘겼다 (Duet U9, SwipeCard 의 300ms 와 같음)
              if (performance.now() - pickedAt.current < 300) return
              wentAt.current = performance.now()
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
