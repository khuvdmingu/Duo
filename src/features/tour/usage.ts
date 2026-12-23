import { allWords, db, getKV } from '@/db/db'
import { getSettings } from '@/srs/session'
import { labOn } from '@/fun/lab'
import { packStatus } from '@/native/audioPack'
import { widgetCounts } from '@/native/widget'

/*
 * 「아직 안 해 봤어요」 (12/22): 이미 남아 있는 기록으로 써 봤는지 안다. 따로 세지 않는다.
 * 기록이 남지 않는 기능(통계 보기, 단어장, 되돌리기 …)은 써 봤는지 알 수 없으니 여기 넣지 않는다 → 표시도 없다.
 * 틀렸을 때만, 끝까지 했을 때만 남는 것은 「해 봤다」만 말한다. 해 본 사람에게 「안 해 봤어요」라고 하지 않는 게 먼저다.
 */
type Ids = Record<string, boolean>

const has = (x: unknown): boolean => (Array.isArray(x) ? x.length > 0 : !!x && typeof x === 'object' && Object.keys(x).length > 0)

/** 기능 이름(tourScripts 의 id) → 써 봤나. 모르는 것은 아예 없다 */
export async function loadUsage(): Promise<Ids> {
  const s = await getSettings()
  const [placements, composeLog, translateLog, readings, listenHeard, listenPhase, listenPrefs, radioPos, sound, meaningMix, myMusic, lastExport, speak, riddlePast] = await Promise.all([
    getKV<unknown>('placements', []),
    getKV<unknown>('composeLog', []),
    getKV<unknown>('translateLog', []),
    getKV<unknown>('readings', {}),
    getKV<{ ids?: string[] } | null>('listenHeard', null),
    getKV<{ idx?: number } | null>('listenPhase', null),
    getKV<unknown>('listenPrefs', {}),
    getKV<unknown>('radioPos', {}),
    getKV<{ c?: object; chunks?: object } | null>('soundTrain', null),
    getKV<{ src?: string }[]>('meaningMix', []),
    getKV<unknown>('myMusic', []),
    getKV<number>('lastExportAt', 0),
    getKV<{ done?: object } | null>('speakTrain', null),
    getKV<unknown>('riddlePast', []),
  ])
  let mine = false
  let picked = false
  for (const w of await allWords()) {
    if (w.source === 'user') mine = true
    if (w.screened) picked = true
    if (mine && picked) break
  }
  const out: Ids = {
    study: (await db.logs.limit(1).count()) > 0,
    today: (s.homeTop ?? 'quote') !== 'quote',
    compose: has(composeLog),
    translate: has(translateLog),
    reading: has(readings),
    screening: picked,
    placement: has(placements),
    add: mine,
    radio: has(radioPos),
    sound: has(sound?.c) || has(sound?.chunks),
    speak: has(speak?.done),
    dex: labOn('dex', s),
    lab: Object.values(s.lab ?? {}).some(Boolean),
    picture: !!s.pictureQuiz,
    music: has(myMusic),
    backup: lastExport > 0,
  }
  // 단어 구별 둘은 틀렸을 때만 기록이 남는다
  if (await db.logs.filter((l) => l.fmt === 'confuse').limit(1).count()) out.confuse = true
  // 하루 한 단어는 끝까지 했을 때만 남는다
  if (has(riddlePast)) out.riddle = true
  if (meaningMix.some((m) => m.src === 'similar')) out.similar = true
  // 듣기 모드는 한 판을 다 들어야 남는다. 듣기 설정을 만진 적도 없고 듣던 자리도 없으면 안 해 본 것
  if (has(listenHeard?.ids) || (listenPhase?.idx ?? 0) > 0) out.listen = true
  else if (!has(listenPrefs)) out.listen = false
  // 안드로이드 앱에서만 아는 것: 음성을 받아 두었나, 위젯을 놓았나
  const pack = await packStatus()
  if (pack) out.voice = has(pack.kinds)
  const widgets = await widgetCounts()
  if (widgets) out.widgets = Object.values(widgets).some((n) => n > 0)
  return out
}

/** 아직 안 해 본 것 (써 본 걸 모르는 것은 빼고) */
export const untried = (used: Ids): Set<string> => new Set(Object.keys(used).filter((k) => !used[k]))
