// 위젯 다시 짜기 시안 (12/8): npm run dev 뒤 /dev/widgets.html — 친구 그림은 앱 코드(clawd.ts · plant.ts) 그대로
import { CLAWD_MOVES, clawdMovePose, drawClawd, type ClawdMove, type ClawdOutfit, type ClawdPose, type PixelKind } from '@/components/clawd'
import '@fontsource/atkinson-hyperlegible/latin-400.css'
import '@fontsource/atkinson-hyperlegible/latin-700.css'
import { drawPlant, plantCells, plantMotion, type PlantHealth, type PlantMood } from '@/components/plant'

type State = 'before' | 'doing' | 'done' | 'missed'
type Friend = 'clawd' | 'plant' | 'mushroom'
type Scene = 'today' | 'word' | 'listen'

const STATE_NAME: Record<State, string> = { before: '시작 전', doing: '하는 중', done: '다 했음', missed: '3일 쉼' }
const FRIEND_NAME: Record<Friend, string> = { clawd: '클라드', plant: '화분이', mushroom: '버섯이' }
let state: State = 'before'
let friend: Friend = 'clawd'
type WordFont = 'app' | 'system'
const FONT_NAME: Record<WordFont, string> = { app: '앱과 같게', system: '폰 기본' }
let wordFont: WordFont = 'app'

/* ---------- 오늘 숫자 (상태마다) ---------- */
interface Day { streak: number; best: number; due: number; overdue: number; fresh: number; pct: number }
const DAY: Record<State, Day> = {
  before: { streak: 12, best: 12, due: 18, overdue: 0, fresh: 10, pct: 0 },
  doing: { streak: 12, best: 12, due: 6, overdue: 0, fresh: 4, pct: 62 },
  done: { streak: 13, best: 13, due: 0, overdue: 0, fresh: 0, pct: 100 },
  missed: { streak: 0, best: 12, due: 41, overdue: 41, fresh: 10, pct: 0 },
}
const day = () => DAY[state]
const leftN = () => day().due + day().fresh

function streakText(long: boolean) {
  const d = day()
  if (d.streak === 0) return '🔥 오늘 시작'
  return long ? `🔥 ${d.streak}일 연속` : `🔥 ${d.streak}일`
}
function cheer() {
  switch (state) {
    case 'before':
      return '한 판만 하고 가요'
    case 'doing':
      return '조금만 더! 거의 다 왔어요'
    case 'done':
      return `오늘 몫 끝! ${FRIEND_NAME[friend]}가 신났어요`
    case 'missed':
      return friend === 'plant' ? '3일째 목말라해요. 한 판이면 다시 살아나요' : '3일 쉬었어요. 밀린 복습부터 조금씩'
  }
}
function cheerShort() {
  if (state === 'done') return '오늘 몫 끝! 멋져요'
  if (state === 'missed') return friend === 'plant' ? '3일째 목말라해요' : '밀린 복습부터 조금씩'
  return cheer()
}
function cta(): { label: string; to: string } {
  const d = day()
  if (state === 'done') return { label: '지문 한 편 읽기', to: '재미있는 지문' }
  if (d.overdue > 0) return { label: `밀린 복습 ${d.overdue}개`, to: '복습' }
  if (state === 'doing') return { label: `이어서 하기 · ${leftN()}개`, to: '학습' }
  return { label: `학습 시작 · ${leftN()}개`, to: '학습' }
}
function leftText() {
  const d = day()
  if (state === 'done') return '오늘 몫 끝 · 더 하면 덤'
  return d.overdue ? `밀린 복습 ${d.overdue} · 새 단어 ${d.fresh}` : `복습 ${d.due} · 새 단어 ${d.fresh}`
}
const shortLeft = () => (state === 'done' ? '끝!' : `${leftN()}개 남음`)

/* ---------- 단어 카드 (위젯끼리 같은 단어·같은 누름 상태) ---------- */
const WORDS = [
  { lemma: 'meticulous', pos: '형용사', ko: '꼼꼼한, 세심한', ex: 'She kept meticulous notes in class.', exKo: '그녀는 수업 시간에 꼼꼼하게 필기했다.' },
  { lemma: 'reluctant', pos: '형용사', ko: '내키지 않는, 꺼리는', ex: 'He was reluctant to ask for help.', exKo: '그는 도움을 청하기를 꺼렸다.' },
  { lemma: 'undermine', pos: '동사', ko: '약화시키다, 훼손하다', ex: 'Lack of sleep can undermine your focus.', exKo: '잠이 모자라면 집중력이 약해질 수 있다.' },
  { lemma: 'abundant', pos: '형용사', ko: '풍부한, 많은', ex: 'Fresh water is abundant in this region.', exKo: '이 지역에는 깨끗한 물이 풍부하다.' },
  { lemma: 'scrutiny', pos: '명사', ko: '면밀한 조사, 감시', ex: 'The plan came under close scrutiny.', exKo: '그 계획은 면밀한 검토를 받았다.' },
  { lemma: 'feasible', pos: '형용사', ko: '실현 가능한', ex: 'Is it feasible to finish by Friday?', exKo: '금요일까지 끝내는 게 가능할까?' },
]
let wi = 0
let revealed = false
let known = 0
let unknown = 0
const word = () => WORDS[wi % WORDS.length]
const tally = () => (known + unknown ? `오늘 ${known + unknown}개 중 ${known}개 알았어요` : '떠올려 보고 눌러요')
const footer = () => (unknown ? `몰랐던 ${unknown}개는 다음 학습 때 먼저 나와요` : '알았어 · 몰랐어는 앱을 열 때 학습 기록에 들어가요')
const exHtml = (w: (typeof WORDS)[number]) => w.ex.replace(new RegExp(`(${w.lemma})`, 'i'), '<b class="acc">$1</b>')

/* ---------- 듣기 ---------- */
let playing = false
let started = false
let speed = 1
let bgm = true
const LTOTAL = 30
let lleft = 30
const SPEEDS = [0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.5]
const listenTitle = () => (started ? `${lleft}개 남음` : '15분 듣기')
const listenSub = (short = false) => (started ? `약 ${Math.max(1, Math.ceil((lleft * 0.45) / speed))}분` : short ? '30단어' : '30단어 · 최근 배운 단어')

/* ---------- 아이콘 (위젯 ic_w_* 와 같은 뜻) ---------- */
const I = {
  head: '<svg viewBox="0 0 24 24"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19"/></svg>',
  zap: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/></svg>',
  music: '<svg viewBox="0 0 24 24"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>',
  musicOff: '<svg viewBox="0 0 24 24"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/><path d="M3 3l18 18"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M18 6v12L9 12z" fill="currentColor" stroke="none"/><path d="M6 6v12"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M6 6v12l9-6z" fill="currentColor" stroke="none"/><path d="M18 6v12"/></svg>',
  skipSong: '<svg viewBox="0 0 24 24"><path d="M9 18V6l9 6z"/><path d="M4 7v10"/></svg>',
}

/*
 * 친구 크기 (12/8): 칸을 꽉 채우지 않고 위젯 높이에 맞춘 고정 크기.
 * 클라드 몸은 16×10칸 (산타 모자면 위로 6칸 더). p = 한 칸 픽셀.
 *  - 1칸 높이(4x1·2x1): p 3 → 몸 48×30
 *  - 2칸 이상의 옆 칸·단어 카드: p 3~4 → 몸 48~64
 *  - 4x2 왼쪽 전용 자리: p 5 → 몸 80×50
 * 모자까지 넣어도 위젯 높이의 절반쯤을 넘지 않게
 */
const cv = (scene: Scene, w: number, h: number, p: number) => `<canvas data-scene="${scene}" data-w="${w}" data-h="${h}" data-p="${p}"></canvas>`
const bar = (pct: number, h = 6) => `<div class="bar" style="height:${h}px"><i style="width:${pct}%"></i></div>`
const fig = (cap: string, html: string) => `<figure>${html}<figcaption>${cap}</figcaption></figure>`

/* ---------- 위젯 1. 오늘 ---------- */
function today2x1() {
  return `<div class="w tap" data-go="cta" style="width:170px;height:72px;padding:10px 14px 10px 6px;gap:6px">
    ${cv('today', 52, 52, 3)}
    <div class="col grow gap8">
      <div class="row between"><span class="streak s15">${streakText(false)}</span></div>
      ${bar(day().pct)}
      <span class="muted s12 one">${shortLeft()}</span>
    </div></div>`
}
function today2x2() {
  return `<div class="w col tap" data-go="cta" style="width:165px;height:185px;padding:10px 14px 14px;align-items:stretch;gap:6px">
    <div class="center grow">${cv('today', 137, 88, 4)}</div>
    <span class="streak s16">${streakText(false)}</span>
    ${bar(day().pct, 8)}
    <span class="muted s12 one">${shortLeft()}</span>
  </div>`
}
function today4x1() {
  return `<div class="w tap" data-go="cta" style="width:340px;height:72px;padding:8px 16px 8px 6px;gap:8px">
    ${cv('today', 56, 56, 3)}
    <div class="col grow gap8"><div class="s15 b one">${cheerShort()}</div>${bar(day().pct)}</div>
    <span class="streak s14">${streakText(false)}</span>
  </div>`
}
function today4x2() {
  return `<div class="w" style="width:340px;height:190px;padding:12px 14px 14px 6px;gap:6px;align-items:stretch">
    <div class="center tap" data-go="open:홈">${cv('today', 100, 164, 5)}</div>
    <div class="col grow" style="justify-content:space-between">
      <div class="row between"><span class="streak s16">${streakText(true)}</span><button class="ibtn" data-go="open:듣기 (바로 시작)" title="듣기">${I.head}</button></div>
      <div class="s16 b two">${cheer()}</div>
      <div class="col gap4">${bar(day().pct)}<div class="muted s12 one">${leftText()}</div></div>
      <button class="btn" data-go="cta">${cta().label}</button>
    </div>
  </div>`
}

/* ---------- 위젯 2. 단어 카드 ---------- */
function word4x1() {
  const w = word()
  return `<div class="w" style="width:340px;height:72px;padding:8px 12px 8px 18px;gap:8px">
    <div class="col grow gap4 tap" data-go="reveal">
      <div class="row gap6"><span class="s20 lemma">${w.lemma}</span><span class="chip">${w.pos}</span></div>
      <div class="s14 one ${revealed ? '' : 'muted'}">${revealed ? w.ko : '눌러서 뜻 보기'}</div>
    </div>
    ${revealed ? `<button class="rbtn no" data-go="unknown" title="몰랐어">${I.x}</button><button class="rbtn yes" data-go="know" title="알았어">${I.check}</button>` : `<span class="muted">${I.chev}</span>`}
  </div>`
}
function answerRow() {
  return revealed
    ? `<div class="row gap8"><button class="btn2 grow" data-go="unknown">${I.x} 몰랐어</button><button class="btn grow" data-go="know">${I.check} 알았어</button></div>`
    : `<button class="btn2" data-go="reveal">뜻 보기</button>`
}
function word4x2() {
  const w = word()
  return `<div class="w col" style="width:340px;height:190px;padding:12px 14px 14px;align-items:stretch;gap:6px">
    <div class="row between s13"><span class="streak">${streakText(false)}</span><span class="muted">${tally()}</span></div>
    <div class="row grow gap8 tap" data-go="reveal">
      ${cv('word', 56, 64, 3)}
      <div class="col grow gap4">
        <div class="row gap6"><span class="s28 lemma">${w.lemma}</span><span class="chip">${w.pos}</span></div>
        <div class="s16 two ${revealed ? '' : 'muted'}">${revealed ? w.ko : '뜻을 떠올려 보세요'}</div>
      </div>
    </div>
    ${answerRow()}
  </div>`
}
function word4x3() {
  const w = word()
  return `<div class="w col" style="width:340px;height:300px;padding:12px 14px 14px;align-items:stretch;gap:8px">
    <div class="row between s13"><span class="streak">${streakText(false)}</span><span class="muted">${tally()}</span></div>
    <div class="row gap8 tap" data-go="reveal">
      ${cv('word', 64, 76, 3)}
      <div class="col grow gap4">
        <div class="row gap6"><span class="s28 lemma">${w.lemma}</span><span class="chip">${w.pos}</span></div>
        <div class="s16 two ${revealed ? '' : 'muted'}">${revealed ? w.ko : '뜻을 떠올려 보세요'}</div>
      </div>
    </div>
    <div class="card col gap4 grow tap" data-go="reveal" style="padding:10px 12px">
      <div class="s14 en" style="line-height:1.45">${exHtml(w)}</div>
      <div class="muted s13" style="line-height:1.45">${revealed ? w.exKo : '예문 해석은 뜻을 본 뒤에'}</div>
    </div>
    ${answerRow()}
    <div class="muted s12 one">${footer()}</div>
  </div>`
}

/* ---------- 위젯 3. 듣기 (12/9 새 안) ---------- */
// 지금 읽는 단어를 보여 주고(소리 + 글자), 음악 앱처럼 ⏮ ⏯ ⏭. 단추는 48dp 안팎, 빈 곳을 눌러도 앱이 안 열림(글자 칸만)
// 빠르기 · 배경음악 · 다음 곡은 2x2 · 4x2 에만 (자주 안 바꾸는 것)
const SONGS = ['바닷가 낮 · 칼림바', '숲속 밤 · 오카리나', '내 음악 · 첫 마을', '편지 읽기 · 오르골']
let song = 0
const lbar = () => `<div class="lbar"><i style="width:${started ? Math.round(((LTOTAL - lleft) / LTOTAL) * 100) : 0}%"></i></div>`
const nowWord = () => WORDS[(LTOTAL - lleft) % WORDS.length]
const leftLine = () => (started ? `${lleft}개 남음 · 약 ${Math.max(1, Math.ceil((lleft * 0.45) / speed))}분` : '30단어 · 최근 배운 단어')
const tr = (big = false) =>
  started
    ? `<button class="tbtn" data-go="lprev" title="이전 단어">${I.prev}</button><button class="pbtn${big ? ' big' : ''}" data-go="play">${playing ? I.pause : I.play}</button><button class="tbtn" data-go="lnext" title="다음 단어">${I.next}</button>`
    : `<button class="pbtn${big ? ' big' : ''}" data-go="play">${I.play}</button>`
function wordBlock(lemmaSize: number, koSize: number, two = false) {
  if (!started) return `<span class="s${lemmaSize === 24 ? 22 : 16} b one">15분 듣기</span><span class="muted s${koSize} one">단어 · 뜻 · 예문을 읽어 줘요</span>`
  const w = nowWord()
  return `<span class="lemma one" style="font-size:${lemmaSize}px">${w.lemma}</span><span class="s${koSize} ${two ? 'two' : 'one'}" style="color:#c5cae9">${w.ko}</span>`
}
function listen2x1() {
  return `<div class="w" style="width:170px;height:72px;padding:8px 10px 10px 16px;gap:8px">
    <div class="col grow gap4 tap" data-go="open:듣기">${wordBlock(16, 12)}</div>
    <button class="pbtn" data-go="play">${playing ? I.pause : I.play}</button>
    ${lbar()}
  </div>`
}
function listen2x2() {
  return `<div class="w col" style="width:165px;height:185px;padding:10px 12px 14px;align-items:stretch;gap:6px">
    <div class="row gap6"><span class="muted s12 grow one">${started ? `${lleft}개 남음`.replace(' 남음', '') : '30단어'}</span><button class="chip2" data-go="scycle">${speed.toFixed(1)}×</button><button class="chip2 ic" data-go="bgm">${bgm ? I.music : I.musicOff}</button></div>
    <div class="row gap6 grow tap" data-go="open:듣기">${cv('listen', 40, 40, 2)}<div class="col grow gap4">${wordBlock(18, 12, true)}</div></div>
    <div class="row between">${started ? tr() : `<span></span>${tr()}<span></span>`}</div>
    ${lbar()}
  </div>`
}
function listen4x1() {
  return `<div class="w" style="width:340px;height:72px;padding:8px 10px 10px 4px;gap:6px">
    ${cv('listen', 50, 52, 3)}
    <div class="col grow gap4 tap" data-go="open:듣기">${wordBlock(17, 13)}</div>
    ${tr()}
    ${lbar()}
  </div>`
}
function listen4x2() {
  // 12/9 사용자: 「1x1 정도에 캐릭터가 있고 전체는 4x2」 → 왼쪽 한 칸(76×76)은 친구, 오른쪽에 단어 · 막대 · ⏮ ⏯ ⏭ · 빠르기/음악/다음 곡
  const done = LTOTAL - lleft
  return `<div class="w" style="width:340px;height:190px;padding:12px 14px 12px 10px;gap:10px;align-items:stretch">
    <div class="col tap" data-go="open:듣기" style="width:80px;align-items:center;justify-content:center;gap:6px">
      <div class="card center" style="width:80px;height:80px;border-radius:20px">${cv('listen', 76, 76, 4)}</div>
      <span class="muted s12">${started ? `${done}/${LTOTAL}` : '30단어'}</span>
    </div>
    <div class="col grow" style="justify-content:space-between">
      <div class="col gap4 tap" data-go="open:듣기">${wordBlock(22, 14)}</div>
      ${bar(started ? Math.round((done / LTOTAL) * 100) : 0, 4)}
      <div class="row" style="justify-content:space-around">${started ? tr(true) : `<span></span>${tr(true)}<span></span>`}</div>
      <div class="row gap6">
        <div class="speed card" style="height:32px"><button data-go="sdown" style="height:32px">−</button><span data-go="scycle">${speed.toFixed(1)}×</span><button data-go="sup" style="height:32px">+</button></div>
        <span class="grow"></span>
        <button class="chip2 ic" data-go="bgm" title="배경음악">${bgm ? I.music : I.musicOff}</button>
        <button class="chip2" data-go="song" title="다음 곡" ${bgm ? '' : 'disabled style="opacity:.45"'}>${I.skipSong}<span style="margin-left:4px">곡</span></button>
      </div>
    </div>
  </div>`
}

/* ---------- 위젯 4. 한눈에 ---------- */
function glance4x4() {
  const w = word()
  const d = day()
  return `<div class="w col" style="width:340px;height:420px;padding:14px;align-items:stretch;gap:8px">
    <div class="row between"><span class="streak s16">${streakText(true)}</span><span class="chip rank">실버 B2 · 상위 67%</span></div>
    <div class="row gap8 tap" data-go="open:홈" style="height:80px">${cv('today', 80, 80, 4)}<div class="s17 b two grow">${cheer()}</div></div>
    <div class="card col gap6" style="padding:10px 12px"><div class="row between s13"><span class="muted">오늘</span><span>${leftText()}</span></div>${bar(d.pct)}</div>
    <div class="card col gap4 grow tap" data-go="reveal" style="padding:10px 12px">
      <div class="row between gap6">
        <div class="row gap6"><span class="s22 lemma">${w.lemma}</span><span class="chip">${w.pos}</span></div>
        ${revealed ? `<span class="row gap6"><button class="rbtn sm no" data-go="unknown" title="몰랐어">${I.x}</button><button class="rbtn sm yes" data-go="know" title="알았어">${I.check}</button></span>` : known + unknown ? `<span class="muted s12">알았어 ${known}/${known + unknown}</span>` : ''}
      </div>
      <div class="s14 one ${revealed ? '' : 'muted'}">${revealed ? w.ko : '눌러서 뜻 보기'}</div>
      <div class="muted s12 two en">${exHtml(w)}</div>
    </div>
    <button class="btn" data-go="cta">${cta().label}</button>
    <div class="row gap8">
      <button class="smallbtn" data-go="open:듣기 (바로 시작)">${I.head}듣기</button>
      <button class="smallbtn" data-go="open:재미있는 지문">${I.book}지문</button>
      <button class="smallbtn" data-go="open:1분 학습">${I.zap}1분</button>
    </div>
  </div>`
}

/* ---------- 겹침 표 ---------- */
function matrix() {
  const cols = ['연속', '오늘 진도', '응원', '단어', '학습 단추', '듣기', '지문', '1분', '등급']
  type R = [string, string, (string | 0 | 1)[], string]
  const groups: [string, R[]][] = [
    ['4x1 에 셋', [
      ['단어 한 줄', '4x1', [1, 0, 0, 1, 0, 0, 0, 0, 0], '단어 카드'],
      ['응원 · 진도', '4x1', [1, '%', 1, 0, 0, 0, 0, 0, 0], '오늘'],
      ['듣기 모드', '4x1', [0, 0, 0, 0, 0, '조작', 0, 0, 0], '듣기'],
    ]],
    ['작은 것 둘', [
      ['오늘', '2x1', [1, '남은 수', '높을 때', 0, 0, 0, 0, 0, 0], '오늘'],
      ['응원 · 진도', '2x2', [1, '%', 0, 0, 0, 0, 0, 0, 0], '오늘'],
    ]],
    ['4x2 에 둘', [
      ['오늘의 단어', '4x2', ['+최고', '단추 글', 0, 1, 1, 1, 1, 0, 0], '단어 카드'],
      ['응원 · 진도', '4x2', [1, '막대·%·남은 수', 1, 0, 0, 1, 0, 0, 0], '오늘'],
    ]],
    ['4x3 이상에 둘', [
      ['오늘의 단어 + 지문', '4x3', ['+최고', '단추 글', 0, 1, 1, 1, '제목', 0, 0], '단어 카드'],
      ['키위 대시보드', '4x4', [1, '막대·남은 수', 1, '+예문', 1, 0, 0, 1, 1], '한눈에'],
    ]],
  ]
  const cell = (v: string | 0 | 1) => (v === 1 ? '<td class="dot">●</td>' : v === 0 ? '<td></td>' : `<td class="txt">${v}</td>`)
  let h = `<table class="mx"><thead><tr><th>지금 위젯</th>${cols.map((c) => `<th>${c}</th>`).join('')}<th>→ 새 위젯</th></tr></thead><tbody>`
  for (const [g, rows] of groups) {
    h += `<tr class="grp"><td colspan="${cols.length + 2}">${g}</td></tr>`
    for (const [name, size, vals, to] of rows) h += `<tr><td>${name}<span class="sz">${size}</span></td>${vals.map(cell).join('')}<td class="to">${to}</td></tr>`
  }
  return h + '</tbody></table>'
}

/* ---------- 그리기 ---------- */
function render() {
  const root = document.getElementById('widgets')!
  root.innerHTML = `
  <div class="block">
    <h3>① 오늘 <span class="muted s13">2x1 · 2x2 · 4x1 · 4x2</span></h3>
    <div class="desc">친구와 연속 학습, 오늘 막대, 지금 할 일. 아무 데나 누르면 그 할 일로 가요. <b>합치는 것: 오늘(2x1), 응원·진도 3종</b></div>
    <div class="wall">${fig('2x1', today2x1())}${fig('2x2', today2x2())}${fig('4x1', today4x1())}${fig('4x2 · 큰 단추 + 듣기', today4x2())}</div>
  </div>
  <div class="block">
    <h3>② 단어 카드 <span class="muted s13">4x1 · 4x2 · 4x3</span></h3>
    <div class="desc">단어를 보고 뜻을 떠올린 뒤 누르면 뜻이 나오고, <b>알았어 · 몰랐어</b>를 고르면 다음 단어. 몰랐던 단어는 다음 학습 때 먼저 나와요. <b>합치는 것: 단어 한 줄, 오늘의 단어, 오늘의 단어 + 지문</b></div>
    <div class="wall">${fig('4x1', word4x1())}${fig('4x2', word4x2())}${fig('4x3 · 예문까지', word4x3())}</div>
  </div>
  <div class="block">
    <h3>③ 듣기 <span class="muted s13">2x1 · 2x2 · 4x1 · 4x2 (새 안)</span></h3>
    <div class="desc"><b>지금 읽는 단어와 뜻</b>이 보이고(소리와 글자를 같이), 음악 앱처럼 <b>⏮ ⏯ ⏭</b>. 단추는 손가락 크기(40~56)로 키우고, 빈 곳을 눌러도 앱이 안 열려요. 빠르기 · 배경음악 · <b>다음 곡</b>은 2x2 · 4x2 에. ▶ 를 눌러 보세요.${started ? ` · 지금 곡: ${SONGS[song]}` : ''}</div>
    <div class="wall">${fig('2x1', listen2x1())}${fig('2x2', listen2x2())}${fig('4x1', listen4x1())}${fig('4x2 · 왼쪽 한 칸 친구 · 빠르기 · 음악 · 다음 곡', listen4x2())}</div>
  </div>
  <div class="block">
    <h3>④ 한눈에 <span class="muted s13">4x3 ~ 4x5 (기본 4x4)</span></h3>
    <div class="desc">오늘 + 단어 카드 + 작은 단추 셋(듣기 · 지문 · 1분). 겹치던 학습 단추·응원 자리를 한 번씩만. <b>합치는 것: 키위 대시보드</b></div>
    <div class="wall">${fig('4x4', glance4x4())}</div>
  </div>`
  mount(root)
}

function controls() {
  const seg = (id: string, items: [string, string][], cur: string, key: string) => {
    document.getElementById(id)!.innerHTML = items.map(([k, label]) => `<button class="${k === cur ? 'on' : ''}" data-${key}="${k}">${label}</button>`).join('')
  }
  seg('segState', Object.entries(STATE_NAME), state, 'state')
  seg('segFriend', Object.entries(FRIEND_NAME), friend, 'friend')
  seg('segFont', Object.entries(FONT_NAME), wordFont, 'font')
  document.body.classList.toggle('sysfont', wordFont === 'system')
}

/* ---------- 친구 움직임 ---------- */
type Reg = { c: CanvasRenderingContext2D; w: number; h: number; p: number; scene: Scene; seed: number }
let regs: Reg[] = []
function mount(root: HTMLElement) {
  regs = []
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  root.querySelectorAll<HTMLCanvasElement>('canvas[data-scene]').forEach((el, i) => {
    const w = Number(el.dataset.w)
    const h = Number(el.dataset.h)
    el.width = w * dpr
    el.height = h * dpr
    el.style.width = `${w}px`
    el.style.height = `${h}px`
    const c = el.getContext('2d')!
    c.scale(dpr, dpr)
    c.imageSmoothingEnabled = false
    regs.push({ c, w, h, p: Number(el.dataset.p), scene: el.dataset.scene as Scene, seed: i * 1.7 })
  })
}

const POOLS: Record<State, ClawdMove[]> = {
  before: ['wave', 'look', 'nod', 'stretch', 'card'],
  doing: ['read', 'type', 'think', 'nod'],
  done: ['cheer', 'dance', 'jump', 'balloon', 'love'],
  missed: ['sweat', 'shiver', 'look', 'yawn'],
}
const WORD_POOL: ClawdMove[] = ['card', 'think', 'read', 'nod']
const LISTEN_POOL: ClawdMove[] = ['sing', 'dance', 'nod', 'tapdance', 'jelly']

function drawFriend(r: Reg, t: number) {
  const { c, w, h, p: P, scene } = r
  if (friend === 'plant') {
    const health: PlantHealth = state === 'missed' && scene !== 'listen' ? 'thirsty' : 'ok'
    const mood: PlantMood = scene === 'listen' || state === 'done' ? 'grin' : state === 'missed' ? 'worried' : 'smile'
    const cell = P >= 4 ? 3 : 2 // 화분이는 24×30칸이라 클라드보다 한 칸을 작게
    const cells = plantCells(6, health, mood, t % 3.2 < 0.12, { season: 'winter' })
    drawPlant(c, cells, w / 2, Math.min(h - 2, (h + 26 * cell) / 2), cell, { ...plantMotion(mood, t), t })
    return
  }
  const pool = scene === 'word' ? WORD_POOL : scene === 'listen' ? LISTEN_POOL : POOLS[state]
  const slot = 3
  const k = Math.floor(t / slot)
  const m = pool[(k + Math.round(r.seed * 3)) % pool.length]
  const { pose, lift } = clawdMovePose(m, Math.min(t - k * slot, CLAWD_MOVES[m]))
  const p: ClawdPose = { ...pose }
  if (scene === 'listen') p.extra = 'headphones'
  // 오늘 옷 (looks.ts 규칙): 오늘 몫을 끝내면 학사모, 12월엔 산타 모자. 헤드폰과 겹치는 모자는 빼요
  const outfit: ClawdOutfit = state === 'done' ? 'grad' : 'santa'
  if (friend === 'clawd' && scene !== 'listen') p.outfit = outfit
  const top = p.extra === 'headphones' ? 1 : p.outfit === 'santa' ? 6 : p.outfit === 'grad' ? 2 : p.outfit === 'crown' ? 3 : 0
  const ground = Math.min(h - 2, Math.round((h + (10 + top) * P) / 2))
  drawClawd(c, w / 2, ground - lift * P * 10, P, p, 1, friend as PixelKind)
}

const t0 = performance.now()
function frame(now: number) {
  const t = (now - t0) / 1000
  for (const r of regs) {
    r.c.clearRect(0, 0, r.w, r.h)
    drawFriend(r, t + r.seed)
  }
  requestAnimationFrame(frame)
}

/* ---------- 누르기 ---------- */
let toastTimer = 0
function toast(msg: string) {
  const el = document.getElementById('toast')!
  el.textContent = msg
  el.classList.add('on')
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => el.classList.remove('on'), 1800)
}
let tick = 0
function setPlaying(on: boolean) {
  playing = on
  clearInterval(tick)
  if (on) {
    if (!started || lleft === 0) {
      started = true
      lleft = LTOTAL
    }
    tick = window.setInterval(() => {
      lleft = Math.max(0, lleft - 1)
      if (lleft === 0) setPlaying(false)
      render()
    }, 1600 / speed)
  }
}

document.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-go],[data-state],[data-friend],[data-font]')
  if (!el) return
  if (el.dataset.state) {
    state = el.dataset.state as State
    controls()
    return render()
  }
  if (el.dataset.friend) {
    friend = el.dataset.friend as Friend
    controls()
    return render()
  }
  if (el.dataset.font) {
    wordFont = el.dataset.font as WordFont
    return controls()
  }
  const go = el.dataset.go!
  if (go === 'cta') toast(`앱이 열리고 「${cta().to}」로 가요`)
  else if (go.startsWith('open:')) toast(`앱이 열리고 「${go.slice(5)}」로 가요`)
  else if (go === 'reveal') revealed = true
  else if (go === 'know' || go === 'unknown') {
    if (go === 'know') known++
    else unknown++
    wi++
    revealed = false
  } else if (go === 'play') {
    if (!started) toast('앱이 열리며 듣기가 시작돼요 (듣는 중엔 앱을 안 열고 바로 멈추고 이어요)')
    setPlaying(!playing)
  } else if (go === 'sdown' || go === 'sup' || go === 'scycle') {
    let i = SPEEDS.indexOf(speed)
    i = go === 'scycle' ? (i + 1) % SPEEDS.length : Math.max(0, Math.min(SPEEDS.length - 1, i + (go === 'sup' ? 1 : -1)))
    speed = SPEEDS[i]
    if (playing) setPlaying(true)
  } else if (go === 'lprev' || go === 'lnext') {
    lleft = Math.max(1, Math.min(LTOTAL, lleft + (go === 'lprev' ? 1 : -1)))
  } else if (go === 'song') {
    song = (song + 1) % SONGS.length
    toast(`다음 곡: ${SONGS[song]}`)
  } else if (go === 'bgm') bgm = !bgm
  render()
})

document.getElementById('matrix')!.innerHTML = matrix()
controls()
render()
requestAnimationFrame(frame)
