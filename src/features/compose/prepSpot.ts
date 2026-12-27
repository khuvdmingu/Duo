import type { Tok } from './tokens'

/*
 * 전치사가 곳이나 물건의 자리를 말하는가 (12/27). 그럴 때만 전치사 그림을 보여 준다:
 * on Monday, interested in history 의 in, on 에 상자 그림을 붙이면 더 헷갈린다
 */
const PLACE = new Set((
  'airport apartment attic backyard bag balcony bank bar basement basket bathroom beach bed bedroom bench bin boat book bookshelf border bottle bottom bowl box branch bridge building bus cabinet cafe café cage ' +
  'campus car castle cave ceiling chair church cinema city classroom clinic closet coast coat corner corridor countryside court cup cupboard desk door drawer dish elevator entrance envelope factory farm fence field ' +
  'fire floor forest fridge garage garden gate glass grass ground gym hall hill hole home hospital hotel house island jar kitchen lab laboratory lake library lobby mailbox map market meadow mirror mountain mouth ' +
  'mud museum neck nest office oven page park path pavement plane plate platform playground pocket pond pool porch pot restaurant river road roof room school screen sea seat shelf ship shop shoulder sidewalk sink ' +
  'sky snow soil sofa stage stairs stadium station stop store stream street suitcase supermarket surface table taxi temple tent theater theatre top tower town train tray tree tunnel valley village wall wallet water ' +
  'well window woods yard zoo'
).split(' '))
/** 전치사를 정해 놓고 데려오는 말: 자리를 말하는 것이 아니다 (depend on, interested in, good at) */
const FIXED = new Set((
  'depend rely believe belong agree apologize apply ask beg pay search care hope wish long prepare worry think dream talk speak tell hear learn know complain succeed specialize result consist concentrate focus insist base ' +
  'interest interested good bad great famous popular similar different afraid proud full tired responsible ready sorry married involved engaged experience interest increase decrease rise fall change difference investment demand ' +
  'need reason solution damage access attention addicted used opposed close allergic satisfied pleased bored angry spend invest ' +
  'lawsuit protest campaign vote fight expenditure spending tax ban attack comment advice research'
).split(' '))
/** on the bus 의 on 은 「위에 닿아서」 그림과 맞지 않는다: 타는 것과 쪽수는 관용으로 on 을 쓴다 */
const ON_IDIOM = new Set(['bus', 'train', 'plane', 'ship', 'boat', 'page', 'campus', 'stage'])
const stem = (k: string) => (PLACE.has(k) ? k : k.replace(/ies$/, 'y').replace(/(sh|ch|x|ss)es$/, '$1').replace(/s$/, ''))

export function isPlaceSpot(R: readonly Tok[], i: number): boolean {
  const p = R[i - 1]
  if (p && !p.cls && (FIXED.has(p.k) || (!!p.lem && FIXED.has(p.lem)))) return false
  const k = R[i].k
  if (k === 'to' && (p?.lem ?? p?.k) === 'key') return false // the key to the city
  let j = i + 1
  while (R[j]?.cls === 'art' || R[j]?.cls === 'pron') j++
  const bare = j === i + 1
  // by train(탈것), by building schools(-ing), to drink water(to 부정사)는 자리가 아니다
  if (bare && (k === 'by' || R[j]?.form === 'ing')) return false
  if (bare && k === 'to' && !PLACE.has(stem(R[j]?.k ?? ''))) return false
  for (let n = 0; n < 3 && R[j] && !R[j].cls; n++, j++) {
    const w = stem(R[j].k)
    if (PLACE.has(w)) return !(ON_IDIOM.has(w) && (k === 'on' || k === 'in'))
    if (R[j].comma || R[j].end) return false
  }
  return false
}
