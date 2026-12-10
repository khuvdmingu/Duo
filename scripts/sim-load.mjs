// 복습량 모의 실험 (12/9, 인계 문서 learning-algo.md 의 C1)
//
// ts-fsrs 를 앱과 같은 설정으로 돌려, 하루 새 단어 N개를 넣을 때 60일 동안 하루 복습 장수·분과
// 1/31 의 「아는 단어」(뜻 카드 2번 넘게 복습 + 안정도 7일, src/srs/progress.ts 와 같은 기준) 수를 찍는다.
// 정답 확률은 FSRS 가 예측한 기억률로 뽑는다(씨앗 고정, 세 번 돌려 평균).
//
// 실행:  node scripts/sim-load.mjs                     기본 표 (지금 / 철자·듣기 기억률 / 여는 때)
//        node scripts/sim-load.mjs --new 40 --avail 45   하루 새 단어 40, 하루 가능 시간 45분으로 새 단어 줄이기까지
//        node scripts/sim-load.mjs --report report.md    「Claude 에게 학습 데이터 보내기」 글의 카드 종류별 중간 시간을 쓴다
//
// 가정 (내 기록이 없을 때): 답 하나에 뜻 10초 · 빈칸 문장 15초 · 듣기 12초, 새 단어 소개 20초.
// 바퀴 끝 떠올리기는 85% 맞힌다(틀리면 10분 뒤 다시 → 맞힘). 처음 여는 빈칸 문장·듣기 카드는 75%(--firstSkill).
// 목표 단어(B2·C1)만, 「알아요」로 빼는 단어는 없다고 본다(실제로는 거르기로 뺀 만큼 부담이 준다).
//
// 앱과 맞추는 옵션 (12/10 R3, 인계 문서 learning-algo-2.md):
//   --easy 0.3     맞힌 답 중 「바로 앎」 비율 (기본 0 = 모두 「알았음」). 앱 등급에 따라 간격이 10배까지 갈린다
//   --nocap        첫 답 상한 끄기 (12/10 P1 전: 뜻 첫 두 답·빈칸·듣기 첫 답도 「바로 앎」이 될 수 있음). 기본은 켬(앱과 같음)
//   --fuzz         간격 흔들기 켜기 (앱은 켬. 카드 id 를 고정해 씨앗이 같으면 같은 답)
//   --cutoff now   「오늘 복습」을 공부하는 시각까지로 (앱과 같음). 기본은 그날 안 (예전 표와 같게)
//   --ratio 3      한 판 복습을 새 단어의 3배까지만 (앱 기본 모드, R2). 새 단어가 있는 날은 그만큼만 하고 끝낸다고 본다
//   --pace app     앱 기본 속도: 답 하나 10초, 새 단어 하나 25초 (소개 15 + 떠올리기 10)
import fs from 'node:fs'
import { DefaultScheduler, Rating } from 'ts-fsrs'

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]?.startsWith('--') ? true : all[i + 1] ?? true]] : acc), []),
)
const DAY = 86_400_000
const START = new Date('2026-12-09T12:00:00+09:00')
const GOAL_DAY = Math.round((new Date('2027-01-31T12:00:00+09:00') - START) / DAY) // 53
const DAYS = Number(args.days ?? 60)
const TARGET = 2741 // B2 1,428 + C1 1,313
const MAX_REVIEWS = 300
const FIRST_RECALL = 0.85
const FIRST_SKILL = Number(args.firstSkill ?? 0.75) // 처음 여는 빈칸 문장(첫 단계는 맞는 철자 고르기)·듣기 카드를 맞힐 확률
const EASY = Number(args.easy ?? 0)
const CAP = !args.nocap
const FUZZ = !!args.fuzz
const CUTOFF_NOW = args.cutoff === 'now'
const RATIO = args.ratio ? Number(args.ratio) : undefined

// 답 하나에 걸리는 초 (report.md 가 있으면 「카드 종류별: 뜻 N장 X% 중간 Y초」에서)
const SEC = args.pace === 'app' ? { meaning: 10, spelling: 10, listening: 10, intro: 15 } : { meaning: 10, spelling: 15, listening: 12, intro: 20 }
if (args.report) {
  const line = fs.readFileSync(args.report, 'utf8').split(/\r?\n/).find((l) => l.includes('카드 종류별'))
  for (const [ko, k] of [['뜻', 'meaning'], ['빈칸 문장', 'spelling'], ['듣기', 'listening']]) {
    const m = line?.match(new RegExp(`${ko} \\d+장 [\\d–%]+ 중간 ([\\d.]+)초`))
    if (m) SEC[k] = Number(m[1])
  }
  console.log('report 에서 읽은 초:', SEC)
}

function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const schedCache = new Map()
async function sched(retention, maximumInterval = 365) {
  const key = `${retention}|${maximumInterval}`
  if (!schedCache.has(key))
    schedCache.set(
      key,
      await DefaultScheduler({ desiredRetention: retention, enableFuzz: FUZZ, enableShortTerm: true, learningSteps: ['1m', '10m'], relearningSteps: ['10m'], maximumInterval }),
    )
  return schedCache.get(key)
}

/**
 * v: { name, newPerDay, retMeaning, retSkill, unlockS, avail (분, 있으면 시간으로 새 단어 줄이기), order: 'due'|'rdesc' }
 */
async function run(v, seed) {
  const R = rng(seed)
  const sm = await sched(v.retMeaning)
  const ss = await sched(v.retSkill, v.maxSkill ?? 365)
  const recall = (card, at) => {
    if (!card.reps || !card.lastReviewAt) return 0
    const r = sm.model.forgettingCurve(card, Math.max(0, (at - card.lastReviewAt) / DAY))
    return Number.isFinite(r) ? r : 0
  }
  // 맞힌 답의 등급: EASY 비율만큼 「바로 앎」, 첫 답 상한(CAP)이면 뜻 첫 두 답·빈칸·듣기 첫 답은 「알았음」까지 (앱 capFirstGrade)
  const okGrade = (skill, reps) => {
    if (!EASY || R() >= EASY) return Rating.Good
    if (CAP && (skill === 'meaning' ? reps < 2 : reps < 1)) return Rating.Good
    return Rating.Easy
  }
  const cards = [] // { w, skill, c (fsrs), unlocked }
  const byWord = new Map()
  let introduced = 0
  let skillAnswers = 0 // 빈칸 문장·듣기 카드에 답한 수 (누적)
  const daily = []
  for (let d = 0; d < DAYS; d++) {
    const dayStart = START.getTime() + d * DAY
    const at = new Date(dayStart)
    const seen = new Set()
    // 오늘 복습: 복습일이 오늘 안인 열린 카드
    const cut = CUTOFF_NOW ? dayStart : dayStart + 12 * 3600_000
    // 시험 전 3주 당기기 (v.pull, 12/11 3차 결정 ② — 앱 graduate.ts pulledDue 와 같은 규칙): 다음 복습이 목표 날을 넘는 빈칸·듣기 카드 중
    // 3주 안에 아직 안 본 것은 3주 안의 날(카드마다 고정)에 낸다
    const goalAt = START.getTime() + GOAL_DAY * DAY
    const winStart = goalAt - (v.pull ?? 0) * DAY + DAY
    const pulled = (x) =>
      v.pull && x.skill !== 'meaning' && x.c.dueAt.getTime() > goalAt + 12 * 3600_000 && (!x.c.lastReviewAt || x.c.lastReviewAt.getTime() < winStart - 12 * 3600_000) &&
      winStart + ((x.w * 13 + (x.skill === 'spelling' ? 0 : 7)) % v.pull) * DAY < cut
    let due = cards.filter((x) => x.unlocked && (x.c.dueAt.getTime() < cut || pulled(x)))
    const meaningFirst = (a, b) => (a.skill === 'meaning' ? 0 : 1) - (b.skill === 'meaning' ? 0 : 1)
    // 다 못 볼 만큼 밀렸으면(상한이나 하루 시간을 넘음) 기억률이 아직 높은 카드부터 (order=rdesc)
    const backlog = due.length > MAX_REVIEWS || (v.avail && due.reduce((a, x) => a + SEC[x.skill], 0) > v.avail * 60)
    due.sort((a, b) => meaningFirst(a, b) || (v.order === 'rdesc' && backlog ? recall(b.c, dayStart) - recall(a.c, dayStart) : a.c.dueAt - b.c.dueAt))
    const queue = []
    for (const x of due) {
      if (seen.has(x.w)) continue
      seen.add(x.w)
      queue.push(x)
    }
    const dueAll = queue.length
    let todays = queue.slice(0, MAX_REVIEWS)
    // 앱 기본 모드 (R2): 새 단어 수를 먼저 시간 예산으로 정하고(newWordBudget), 그날 복습은 새 단어의 RATIO 배까지만
    let nPlanned = null
    if (RATIO) {
      nPlanned = Math.min(v.newPerDay, TARGET - introduced)
      if (v.avail) nPlanned = Math.max(0, Math.min(nPlanned, Math.floor((v.avail * 60 - Math.min(queue.length, MAX_REVIEWS) * SEC.meaning) / (SEC.intro + SEC.meaning))))
    }
    if (RATIO && nPlanned > 0) todays = todays.slice(0, RATIO * nPlanned)
    // 하루 가능 시간이 정해져 있으면 복습도 그 안에서만 (남는 건 내일로) — 시간이 고정된 사람
    else if (v.avail) {
      let t = 0
      const fit = todays.findIndex((x) => (t += SEC[x.skill] * (1 + (1 - FIRST_RECALL))) > v.avail * 60)
      if (fit >= 0) todays = todays.slice(0, fit)
    }
    let sec = 0
    let answers = 0
    let ok = 0
    for (const x of todays) {
      if (x.skill !== 'meaning') skillAnswers++
      const s = x.skill === 'meaning' ? sm : ss
      // 처음 여는 빈칸 문장·듣기 카드는 아직 FSRS 예측이 없다 → FIRST_SKILL
      const p = x.c.reps ? recall(x.c, dayStart) : FIRST_SKILL
      const right = R() < p
      answers++
      sec += SEC[x.skill]
      if (right) {
        ok++
        x.c = s.review({ card: x.c, grade: okGrade(x.skill, x.c.reps), now: at }).card
      } else {
        x.c = s.review({ card: x.c, grade: Rating.Again, now: at }).card
        // 10분 뒤 다시 → 맞힘
        x.c = s.review({ card: x.c, grade: Rating.Good, now: new Date(dayStart + 600_000) }).card
        answers++
        sec += SEC[x.skill]
      }
      if (x.skill === 'meaning') unlock(x, dayStart)
    }
    // 새 단어: 시간으로 줄이기 (avail 이 있으면) — 복습에 쓴 분을 빼고 남은 시간만큼
    let n = Math.min(v.newPerDay, TARGET - introduced)
    if (nPlanned !== null) n = nPlanned
    else if (v.avail) {
      const room = v.avail * 60 - sec
      const perNew = SEC.intro + SEC.meaning * 1.2
      n = Math.max(0, Math.min(n, Math.floor(room / perNew)))
    }
    for (let i = 0; i < n; i++) {
      const w = introduced++
      const mk = (skill, unlocked) => {
        const x = { w, skill, c: (skill === 'meaning' ? sm : ss).newCard({ now: at, cardId: `${seed}|${w}|${skill}` }), unlocked }
        cards.push(x)
        ;(byWord.get(w) ?? byWord.set(w, []).get(w)).push(x)
        return x
      }
      const m = mk('meaning', true)
      mk('spelling', false)
      mk('listening', false)
      sec += SEC.intro + SEC.meaning
      answers++
      // 바퀴 끝 떠올리기 (10분 뒤)
      const t = new Date(dayStart + 600_000)
      if (R() < FIRST_RECALL) m.c = sm.review({ card: m.c, grade: okGrade('meaning', m.c.reps), now: t }).card
      else {
        m.c = sm.review({ card: m.c, grade: Rating.Again, now: t }).card
        m.c = sm.review({ card: m.c, grade: Rating.Good, now: new Date(dayStart + 1_200_000) }).card
        sec += SEC.meaning
        answers++
      }
      unlock(m, dayStart)
    }
    const known = cards.filter((x) => x.skill === 'meaning' && x.c.reps >= 2 && x.c.stability >= 7).length
    const left = queue.slice(todays.length)
    const backM = left.filter((x) => x.skill === 'meaning').length
    daily.push({ d, reviews: todays.length, dueAll, backlog: left.length, backM, backS: left.length - backM, minutes: sec / 60, newWords: n, known, skillAnswers, acc: todays.length ? ok / todays.length : 0 })
  }
  return daily

  function unlock(m, dayStart) {
    if (m.c.reps >= 1 && m.c.stability >= v.unlockS)
      for (const x of byWord.get(m.w)) if (!x.unlocked) {
        x.unlocked = true
        x.c = { ...x.c, dueAt: new Date(dayStart + DAY) }
      }
  }
}

async function avg(v) {
  const runs = await Promise.all([1, 2, 3].map((s) => run(v, s * 7919)))
  return runs[0].map((_, d) => {
    const o = {}
    for (const k of Object.keys(runs[0][d])) o[k] = runs.reduce((a, r) => a + r[d][k], 0) / runs.length
    return o
  })
}

const N = Number(args.new ?? 50)
const AVAIL = args.avail ? Number(args.avail) : undefined
const variants = [
  { name: '지금 (모두 0.9 · 다음 날 열기)', retMeaning: 0.9, retSkill: 0.9, unlockS: 1 },
  { name: '철자·듣기 0.85 · 다음 날', retMeaning: 0.9, retSkill: 0.85, unlockS: 1 },
  { name: '철자·듣기 0.85 · 안정도 4일', retMeaning: 0.9, retSkill: 0.85, unlockS: 4 },
  { name: '철자·듣기 0.85 · 안정도 7일', retMeaning: 0.9, retSkill: 0.85, unlockS: 7 },
  { name: '철자·듣기 0.8 · 안정도 4일', retMeaning: 0.9, retSkill: 0.8, unlockS: 4 },
  // 12/10 결정 ② 후보: 시험 전 빈칸·듣기 연습 횟수 보장 (간격 상한 21일)
  { name: '철자·듣기 0.85 · 4일 · 간격 상한 21일', retMeaning: 0.9, retSkill: 0.85, unlockS: 4, maxSkill: 21 },
  { name: '철자·듣기 0.8 · 4일 · 간격 상한 21일', retMeaning: 0.9, retSkill: 0.8, unlockS: 4, maxSkill: 21 },
  // 12/11 3차 결정 ②: 상한 없이, 목표 날짜를 넘는 간격만 시험 전 3주 안으로 당김 (앱이 지금 쓰는 방식)
  { name: '철자·듣기 0.8 · 4일 · 넘는 간격만 시험 전 3주 (지금)', retMeaning: 0.9, retSkill: 0.8, unlockS: 4, pull: 21 },
].map((x) => ({ ...x, newPerDay: N, avail: AVAIL, order: args.order ?? 'rdesc' }))

const pick = [7, 14, 30, 45].filter((d) => d < DAYS)
const r1 = (x) => Math.round(x)
const opts = [EASY ? `바로 앎 ${Math.round(EASY * 100)}%${CAP ? '(첫 답 상한)' : '(상한 없음)'}` : '', FUZZ ? '흔들기' : '', CUTOFF_NOW ? '지금까지 기준' : '', RATIO ? `복습 ≤ 새 단어 ${RATIO}배` : '', args.pace === 'app' ? '앱 기본 속도' : ''].filter(Boolean)
console.log(`\n하루 새 단어 ${N}개${AVAIL ? ` · 하루 가능 ${AVAIL}분(넘으면 새 단어 줄임)` : ' · 새 단어 줄이기 없음'} · 하루 복습 상한 ${MAX_REVIEWS}장 · 씨앗 3번 평균${opts.length ? ` · ${opts.join(' · ')}` : ''}\n`)
console.log(`| 방식 | ${pick.map((d) => `${d + 1}일째 복습 장(하루 분)`).join(' | ')} | 1/31 밀린 카드 (뜻 · 철자·듣기) | 1/31 아는 단어 | 1/31까지 새 단어 | 1/31까지 빈칸·듣기 답 |`)
console.log(`|---|${pick.map(() => '---:').join('|')}|---:|---:|---:|---:|`)
for (const v of variants) {
  const t = await avg(v)
  const cells = pick.map((d) => `${r1(t[d].reviews)} (${r1(t[d].minutes)})`)
  const g = t[Math.min(GOAL_DAY, DAYS - 1)]
  const intro = t.slice(0, GOAL_DAY + 1).reduce((a, x) => a + x.newWords, 0)
  console.log(`| ${v.name} | ${cells.join(' | ')} | ${r1(g.backlog)} (${r1(g.backM)} · ${r1(g.backS)}) | ${r1(g.known)} (${Math.round((g.known / TARGET) * 100)}%) | ${r1(intro)} | ${r1(g.skillAnswers)} |`)
}
