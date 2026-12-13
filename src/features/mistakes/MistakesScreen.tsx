import { useEffect, useMemo, useState } from 'react'
import { SceneArt } from '@/components/SceneArt'
import { Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TopBar } from '@/components/TopBar'
import { Emoji } from '@/components/Emoji'
import { LeaveSheet, useBackGuard } from '@/components/LeaveSheet'
import { lines } from '@/components/Lines'
import { db } from '@/db/db'
import type { Word } from '@/data/types'
import { exampleAt, PosTag, WordDetail } from '@/features/study/WordDetail'
import { editDistance, markTyped } from '@/lib/spellDiff'
import { cn } from '@/lib/utils'
import { speaker } from '@/speech/tts'
import { SPELL_KIND, recentMistakes, spellPatterns, type MissSkill, type MistakeRow } from '@/srs/mistakes'
import { tipsFor, type Tip } from '@/srs/tips'

/*
 * 오답노트 (12/10 사용자 요청)
 * - 최근(오늘 · 7일 · 30일) 틀린 단어를 뜻 · 철자 · 듣기로 모아 본다. 철자 · 듣기는 내가 쓴 답과 정답을 틀린 글자만 색칠해 나란히
 * - 「내 철자 실수 유형」: 겹글자 · 끝부분 · 소리 안 나는 글자 … 로 묶어 많은 순 (DET 는 빈칸 · 받아쓰기로 철자를 많이 본다)
 * - 단어를 누르면 뜻 · 예문과 외우는 방법(메모)을 바로 적을 수 있다
 * - 12/10: 헷갈린 뜻(4지선다 확인 · 비슷한 뜻에서 고른 다른 뜻)과 「외우는 팁」(A1 · A2 는 빼고, srs/tips.ts)
 * - 「틀린 것만 다시 풀기」: 채점 없는 연습. 복습 날짜 · 기록은 건드리지 않는다 (일찍 몰아 풀면 오래 남는 효과가 작고 날짜가 흐트러져서)
 */

const RANGES = [
  { days: 1, label: '오늘' },
  { days: 7, label: '7일' },
  { days: 30, label: '30일' },
] as const
const SKILLS: { key: MissSkill; label: string; emoji: string }[] = [
  { key: 'spelling', label: '철자', emoji: 'memo' },
  { key: 'listening', label: '듣기', emoji: 'headphone' },
  { key: 'meaning', label: '뜻', emoji: 'brain' },
]

export function MistakesScreen({ onExit, days: days0 = 7 }: { onExit: () => void; days?: number }) {
  const [days, setDays] = useState(days0)
  const [rows, setRows] = useState<MistakeRow[] | null>(null)
  const [skill, setSkill] = useState<MissSkill | 'all'>('all')
  const [open, setOpen] = useState<string | null>(null)
  const [practice, setPractice] = useState<MistakeRow[] | null>(null)
  // 헷갈린 짝 · 고른 다른 뜻의 단어 뜻 (팁에서 두 뜻을 나란히 보여 줄 때)
  const [koMap, setKoMap] = useState<Map<string, string>>(new Map())
  const load = () =>
    void recentMistakes(days).then(async (rs) => {
      setRows(rs)
      const lemmas = [...new Set(rs.flatMap((r) => [...r.confusedWith, ...r.mixed.map((m) => m.lemma ?? '')]).filter(Boolean))]
      if (lemmas.length) setKoMap(new Map((await db.words.where('lemma').anyOf(lemmas).toArray()).map((w) => [w.lemma, w.ko] as const)))
    })
  const tipsOf = (r: MistakeRow): Tip[] => tipsFor(r.word, { skill: r.skill, typed: r.typed, confusedWith: r.confusedWith, mixed: r.mixed, koOf: (l) => koMap.get(l) })
  useEffect(load, [days]) // eslint-disable-line react-hooks/exhaustive-deps

  const patterns = useMemo(() => (rows ? spellPatterns(rows) : []), [rows])
  const shown = (rows ?? []).filter((r) => skill === 'all' || r.skill === skill)
  const count = (k: MissSkill) => (rows ?? []).filter((r) => r.skill === k).length
  const words = new Set((rows ?? []).map((r) => r.word.id)).size

  if (practice) return <Practice rows={practice} tipsOf={tipsOf} onExit={() => setPractice(null)} />

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="오답노트" onBack={onExit} />
      <div className="flex flex-1 flex-col gap-4 px-4 pt-2 pb-4">
        <div className="flex gap-2">
          {RANGES.map((r) => (
            <button
              key={r.days}
              onClick={() => setDays(r.days)}
              className={cn('h-9 rounded-full border px-4 text-sm font-semibold', days === r.days ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground')}
            >
              {r.label}
            </button>
          ))}
        </div>

        {rows === null ? (
          <p className="py-8 text-center text-muted-foreground">모으는 중…</p>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <SceneArt name="perfect" />
            <p className="text-[15px] font-semibold">{days === 1 ? '오늘은 틀린 단어가 없어요' : `최근 ${days}일 동안 틀린 단어가 없어요`}</p>
            <p className="text-sm text-muted-foreground">공부하다 틀린 단어가 여기 모여요.</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2">
              {SKILLS.map((s) => (
                <button
                  key={s.key}
                  onClick={() => setSkill(skill === s.key ? 'all' : s.key)}
                  className={cn('flex flex-col items-center gap-0.5 rounded-xl border bg-card py-3', skill === s.key && 'border-primary bg-secondary')}
                >
                  <Emoji name={s.emoji} className="size-7" />
                  <span className="text-xl font-bold tabular-nums">{count(s.key)}</span>
                  <span className="text-[12px] text-muted-foreground">{s.label}</span>
                </button>
              ))}
            </div>

            {patterns.length > 0 && (skill === 'all' || skill !== 'meaning') && (
              <div className="flex flex-col gap-3 rounded-xl border bg-card px-4 py-4">
                <span className="font-semibold">✍️ 내 철자 실수 유형</span>
                {patterns.slice(0, 4).map((p, k) => (
                  <div key={p.kind} className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[14px] font-semibold">
                        {k === 0 && patterns.length > 1 && p.n > 1 ? '👉 ' : ''}
                        {SPELL_KIND[p.kind].label}
                      </span>
                      <span className="text-[13px] tabular-nums text-muted-foreground">{p.n}번</span>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {p.examples.map((e, i) => (
                        <span key={i} className="font-word text-[14px]">
                          <Diff typed={e.typed} answer={e.answer} /> <span className="text-muted-foreground">→</span> <Fix typed={e.typed} answer={e.answer} />
                        </span>
                      ))}
                    </div>
                    <span className="text-[12px] leading-5 text-muted-foreground">{SPELL_KIND[p.kind].tip}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-2">
              <span className="text-[13px] text-muted-foreground">
                {skill === 'all' ? `틀린 단어 ${words}개` : `${SKILLS.find((s) => s.key === skill)?.label}에서 틀린 단어 ${shown.length}개`} · 많이 틀린 순
              </span>
              {shown.map((r) => {
                const key = `${r.word.id}|${r.skill}`
                return (
                  <div key={key} className="rounded-xl border bg-card">
                    <button onClick={() => setOpen(open === key ? null : key)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex items-center gap-2">
                          <span className="truncate font-word text-[17px] font-bold">{r.word.lemma}</span>
                          <PosTag pos={r.word.pos} />
                        </span>
                        <span className="truncate text-[13px] text-muted-foreground">{r.word.ko}</span>
                        {r.typed.length > 0 && (
                          <span className="font-word text-[14px]">
                            내 답 <Diff typed={r.typed[0]} answer={r.word.lemma} />
                            {r.typed.length > 1 && <span className="text-muted-foreground"> 외 {r.typed.length - 1}</span>}
                          </span>
                        )}
                        {r.confusedWith.length > 0 && <span className="text-[13px] text-muted-foreground">헷갈린 짝: {r.confusedWith.join(' · ')}</span>}
                        {r.mixed.length > 0 && (
                          <span className="text-[13px]">
                            헷갈린 뜻: {r.mixed.map((m) => `「${m.ko.split(/[;,]/)[0]}」${m.lemma ? `(${m.lemma})` : ''}`).join(' · ')}
                          </span>
                        )}
                        {/* 접힌 줄엔 팁 한 줄 (헷갈린 뜻은 바로 위 줄에 있으니 그 대비는 빼고) */}
                        {open !== key && tipsOf(r).find((t) => t.kind !== 'mix') && <span className="line-clamp-2 text-[12px] leading-5 text-primary">💡 {tipsOf(r).find((t) => t.kind !== 'mix')!.text}</span>}
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-0.5">
                        <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[12px] font-semibold text-danger tabular-nums">{r.n}번</span>
                        <span className="text-[11px] text-muted-foreground">{SKILLS.find((s) => s.key === r.skill)?.label}</span>
                      </span>
                    </button>
                    {open === key && (
                      <div className="flex flex-col gap-3 border-t px-4 py-3">
                        {/* 펼치면 아래 단어 상세에 비슷한 말 · 반대말이 있으니 팁에서는 뺀다 */}
                        {tipsOf(r).some((t) => t.kind !== 'syn') && (
                          <div className="flex flex-col gap-1.5 rounded-lg bg-secondary/50 px-3 py-2.5">
                            <span className="text-[13px] font-semibold">💡 외우는 팁</span>
                            {tipsOf(r).filter((t) => t.kind !== 'syn').map((t, k) => (
                              <span key={k} className="text-[13px] leading-5">
                                {t.text}
                              </span>
                            ))}
                          </div>
                        )}
                        <WordDetail word={r.word} />
                        <MemoBox word={r.word} onSaved={load} />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>
      {rows && rows.length > 0 && (
        <div className="action-bar flex flex-col gap-1">
          <Button size="lg" className="w-full" onClick={() => setPractice(pickPractice(shown.length ? shown : rows))}>
            틀린 것만 다시 풀기 ({Math.min(10, new Set((shown.length ? shown : rows).map((r) => r.word.id)).size)}개)
          </Button>
          <span className="text-center text-[12px] text-muted-foreground">채점 없는 연습이에요. 복습 날짜는 그대로예요.</span>
        </div>
      )}
    </div>
  )
}

/** 내가 쓴 답에서 정답과 다른 글자를 주황으로 */
function Diff({ typed, answer }: { typed: string; answer: string }) {
  return (
    <span>
      {markTyped(typed, answer).map((c, i) => (
        <span key={i} className={c.ok ? '' : 'font-bold text-warning underline decoration-2 underline-offset-4'}>
          {c.ch}
        </span>
      ))}
    </span>
  )
}

/** 정답에서 내가 빠뜨리거나 바꾼 글자를 초록으로 (빠뜨린 글자는 내 답 쪽에 칠할 게 없어서, 12/10) */
function Fix({ typed, answer }: { typed: string; answer: string }) {
  return (
    <span>
      {markTyped(answer, typed).map((c, i) => (
        <span key={i} className={c.ok ? 'text-muted-foreground' : 'font-bold text-success'}>
          {c.ch}
        </span>
      ))}
    </span>
  )
}

/** 외우는 방법(메모): 단어에 바로 저장 (단어 상세 · 학습 화면과 같은 칸) */
function MemoBox({ word, onSaved }: { word: Word; onSaved: () => void }) {
  const [text, setText] = useState(word.mnemonic ?? '')
  const [saved, setSaved] = useState(false)
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] font-semibold">외우는 방법 메모</span>
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setSaved(false)
        }}
        rows={2}
        placeholder="예: sep-a-rate — 가운데는 a 「쥐(rat)가 있다」"
        className="w-full resize-none rounded-md border bg-background px-3 py-2 text-[14px] leading-5"
      />
      <Button
        size="sm"
        variant="outline"
        className="self-end"
        onClick={async () => {
          await db.words.update(word.id, { mnemonic: text.trim() || undefined })
          setSaved(true)
          onSaved()
        }}
      >
        {saved ? '저장했어요' : '메모 저장'}
      </Button>
    </div>
  )
}

/* ---------------- 다시 풀기 (채점 없음) ---------------- */

/** 단어마다 한 번, 많이 틀린 것부터 10개. 철자 · 듣기 오답이 있으면 그 모양으로 */
function pickPractice(rows: MistakeRow[]): MistakeRow[] {
  const seen = new Set<string>()
  const out: MistakeRow[] = []
  const order = [...rows].sort((a, b) => b.n - a.n || (a.skill === 'meaning' ? 1 : 0) - (b.skill === 'meaning' ? 1 : 0))
  for (const r of order) {
    if (seen.has(r.word.id)) continue
    seen.add(r.word.id)
    out.push(r)
    if (out.length >= 10) break
  }
  return out
}

/** 예문에서 [단어] 자리를 빈칸으로. 답은 그 자리의 꼴 (활용형 그대로) */
function clozeOf(word: Word): { before: string; after: string; answer: string } | null {
  const ex = exampleAt(word, 0)
  const m = ex?.en.match(/\[(.+?)\]/)
  if (!ex || !m || m.index === undefined) return null
  const plain = (s: string) => s.replace(/\[(.+?)\]/g, '$1')
  return { before: plain(ex.en.slice(0, m.index)), after: plain(ex.en.slice(m.index + m[0].length)), answer: m[1] }
}

function Practice({ rows, onExit, tipsOf }: { rows: MistakeRow[]; onExit: () => void; tipsOf: (r: MistakeRow) => Tip[] }) {
  const [i, setI] = useState(0)
  const [typed, setTyped] = useState('')
  const [shown, setShown] = useState(false)
  const [score, setScore] = useState(0)
  const [ask, setAsk] = useState(false)
  const leave = () => (i > 0 && i < rows.length ? setAsk(true) : onExit())
  useBackGuard(leave)

  if (i >= rows.length)
    return (
      <div className="flex min-h-full flex-col">
        <TopBar title="다시 풀기" onBack={onExit} />
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <Emoji name={score >= rows.length * 0.8 ? 'trophy' : 'light-bulb'} className="size-20" />
          <p className="text-2xl font-bold">
            {rows.length}개 중 {score}개 맞혔어요
          </p>
          <p className="text-sm text-muted-foreground">{lines('채점 없는 연습이라 복습 날짜는 그대로예요. 틀린 단어는 원래 복습 때 다시 나와요.')}</p>
        </div>
        <div className="action-bar">
          <Button size="lg" className="w-full" onClick={onExit}>
            오답노트로
          </Button>
        </div>
      </div>
    )

  const r = rows[i]
  const typing = r.skill !== 'meaning'
  const cz = typing ? clozeOf(r.word) : null
  const answer = cz?.answer ?? r.word.lemma
  const ok = typing && typed.trim().toLowerCase() === answer.toLowerCase()
  const next = () => {
    setI(i + 1)
    setTyped('')
    setShown(false)
  }
  const check = () => {
    if (shown) return next()
    setShown(true)
    if (typing && ok) setScore((s) => s + 1)
    void speaker.speak(answer)
  }

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="다시 풀기" onBack={leave} right={<span className="pr-3 text-sm tabular-nums text-muted-foreground">{i + 1} / {rows.length}</span>} />
      {ask && (
        <LeaveSheet
          practice
          summary={`${rows.length}개 중 ${i}개 풀었어요 (맞힘 ${score}개).`}
          note="채점 없는 연습이라 그냥 나가도 돼요."
          onSave={() => {
            setAsk(false)
            setI(rows.length)
          }}
          onDiscard={onExit}
          onStay={() => setAsk(false)}
        />
      )}
      <div key={i} className="card-in flex flex-1 flex-col gap-4 px-4 pt-4">
        <span className="text-[13px] text-muted-foreground">
          {r.skill === 'spelling' ? '✍️ 철자' : r.skill === 'listening' ? '🎧 듣고 쓰기' : '🤔 뜻 떠올리기'} · 전에 {r.n}번 틀림
        </span>
        {r.skill === 'meaning' ? (
          <>
            <div className="flex items-center gap-2">
              <span className="font-word text-4xl font-bold">{r.word.lemma}</span>
              <PosTag pos={r.word.pos} />
            </div>
            {shown ? <p className="text-xl font-semibold">{r.word.ko}</p> : <p className="text-muted-foreground">뜻을 떠올린 뒤 눌러 봐요</p>}
            {shown && tipsOf(r)[0] && <p className="rounded-md bg-secondary/50 px-3 py-2 text-[13px] leading-5">💡 {tipsOf(r)[0].text}</p>}
          </>
        ) : (
          <>
            <p className="text-[17px] font-semibold">{r.word.ko}</p>
            {r.skill === 'listening' && (
              <Button variant="outline" size="lg" className="self-start" onClick={() => void speaker.speak(answer)}>
                <Volume2 /> 듣기
              </Button>
            )}
            {cz && r.skill === 'spelling' && (
              <p className="font-word text-[17px] leading-7">
                {cz.before}
                <span className="rounded bg-secondary px-1 font-bold">{answer[0]}{'_'.repeat(Math.max(1, answer.length - 1))}</span>
                {cz.after}
              </p>
            )}
            <Input
              autoFocus
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && check()}
              disabled={shown}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder={r.skill === 'listening' ? '들은 단어를 써요' : '빈칸에 들어갈 단어'}
              className="h-12 font-word text-lg"
            />
            {shown && (
              <p className={cn('rounded-md px-3 py-2 text-[15px]', ok ? 'bg-success/10 text-success' : 'bg-muted')}>
                {ok ? (
                  '✓ 맞아요!'
                ) : (
                  <>
                    {typed.trim() ? (
                      <span className="font-word">
                        <Diff typed={typed.trim()} answer={answer} /> → <Fix typed={typed.trim()} answer={answer} />
                        <span className="text-muted-foreground"> · {editDistance(typed.trim(), answer)}글자 달라요</span>
                      </span>
                    ) : (
                      <span>
                        정답은 <b className="font-word">{answer}</b>
                      </span>
                    )}
                  </>
                )}
              </p>
            )}
            {shown && tipsOf(r)[0] && <p className="rounded-md bg-secondary/50 px-3 py-2 text-[13px] leading-5">💡 {tipsOf(r)[0].text}</p>}
          </>
        )}
      </div>
      <div className="action-bar flex flex-col gap-2">
        {r.skill === 'meaning' && shown ? (
          <div className="grid grid-cols-2 gap-2">
            <Button size="lg" variant="outline" onClick={next}>
              몰랐어
            </Button>
            <Button
              size="lg"
              onClick={() => {
                setScore((s) => s + 1)
                next()
              }}
            >
              알았어
            </Button>
          </div>
        ) : (
          <Button size="lg" className="w-full" onClick={check}>
            {shown ? '다음' : r.skill === 'meaning' ? '뜻 보기' : '확인'}
          </Button>
        )}
      </div>
    </div>
  )
}
