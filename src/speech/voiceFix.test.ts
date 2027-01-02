import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, expect, it, vi } from 'vitest'

const native = { on: false, kinds: {} as Record<string, unknown> }
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native.on, convertFileSrc: (p: string) => `local:${p}` }, registerPlugin: () => ({}) }))
vi.mock('@/native/audioPack', () => ({
  packStatus: async () => ({ dir: '/audio', kinds: native.kinds }),
  localUrl: (kind: string, key: string) => (native.kinds[kind] ? `local:${kind}/${key}` : null),
  remoteUrl: (kind: string, key: string) => `pages:${kind}/${key}`,
}))

const { audioKey } = await import('./audioKey')
const { default: fix } = await import('./voiceFix.json')
const { fixPath, isFixed, spokenText, voiceText } = await import('./voiceFix')
const { naturalPick, naturalUrls, setVoiceGender } = await import('./natural')
const pub = path.resolve(__dirname, '../../public')
// 앱 단어 파일은 빌드가 만든다: npm test 가 먼저 만든다 (homophones.test.ts 와 같다)
type W = { id: string; lemma: string; examples?: { en: string }[]; collocations?: { en: string }[] }
const { words } = JSON.parse(readFileSync(path.resolve(__dirname, '../data/oxford.generated.json'), 'utf8')) as { words: W[] }
const byId = new Map(words.map((w) => [w.id, w]))
const live = audioKey('live')

beforeEach(() => {
  native.on = false
  native.kinds = {}
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ w: [live], wm: [live] }) }))
})

it('목록에 있는 글마다 두 목소리의 파일이 있고, 남는 파일은 없다', () => {
  const keys = [...Object.keys(fix.words), ...Object.keys(fix.texts)].map(audioKey)
  expect(new Set(keys).size).toBe(keys.length)
  for (const kind of ['f', 'fm'] as const) {
    for (const k of keys) expect(existsSync(path.join(pub, fixPath(kind, k))) && statSync(path.join(pub, fixPath(kind, k))).size > 1000, `${kind}/${k}`).toBe(true)
    expect(readdirSync(path.join(pub, 'voice-fix', kind)).length).toBe(keys.length)
  }
})

it('목록의 카드와 문장이 단어 자료에 그대로 있다 (문장을 고치면 음성도 다시 만들어야 한다)', () => {
  for (const id of Object.keys(fix.words)) expect(byId.has(id), id).toBe(true)
  const all = new Set(Object.keys(fix.words).flatMap((id) => [...(byId.get(id)!.examples ?? []), ...(byId.get(id)!.collocations ?? [])].map((e) => e.en)))
  for (const t of Object.keys(fix.texts)) expect(all.has(t), t).toBe(true)
})

it('품사에 맞는 소리를 고른다: 살다 live 와 생방송의 live', async () => {
  const v = byId.get('live#v')!
  const adj = byId.get('live#adj')!
  expect(voiceText(v)).toBe('live#v')
  expect(voiceText(adj)).toBe('live')
  // 빈칸의 답이 다른 꼴이면 그 꼴을 그대로 읽는다
  expect(voiceText(v, 'lived')).toBe('lived')
  setVoiceGender('female')
  expect(await naturalUrls(voiceText(v))).toEqual([expect.stringMatching(new RegExp(`voice-fix/f/${audioKey('live#v')}\\.ogg$`))])
  expect(await naturalUrls(voiceText(adj))).toEqual([expect.stringMatching(new RegExp(`audio/w/${live}\\.ogg$`))])
})

it('예문은 글 그대로 찾아도 바로 읽은 파일이 먼저다 (대괄호가 있든 없든)', () => {
  const t = 'Please [wind] the cable around the spool after you use it.'
  expect(isFixed(audioKey(t))).toBe(true)
  expect(isFixed(audioKey(t.replace(/[[\]]/g, '')))).toBe(true)
  expect(isFixed(audioKey('The [wind] is strong today.'))).toBe(false)
})

it('폰 음성으로 읽을 때는 품사 표시를 떼고, 다른 글은 건드리지 않는다', () => {
  expect(spokenText('live#v')).toBe('live')
  expect(spokenText('C#')).toBe('C#')
  expect(spokenText('live')).toBe('live')
})

it('앱에서 남자 묶음을 안 받았으면 남자를 골라도 다른 단어처럼 여자 목소리로 읽는다', async () => {
  native.on = true
  setVoiceGender('male')
  expect((await naturalPick('live#v'))?.kind).toBe('f')
  native.kinds = { wm: {} }
  expect((await naturalPick('live#v'))?.kind).toBe('fm')
})

/** 묶음 목록은 한 번만 읽으므로 새로 불러서 본다 */
async function withIndex(index: Record<string, string[]>) {
  vi.resetModules()
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => index }))
  return import('./natural')
}

it('바로잡은 문장(y)은 예전 파일(s)보다 먼저 튼다. 앱에서 새 묶음을 안 받았으면 받아 둔 예전 파일로 읽는다', async () => {
  const t = 'Please close the door.'
  const k = audioKey(t)
  const web = await withIndex({ s: [k], sm: [k], y: [k], ym: [k] })
  web.setVoiceGender('female')
  expect((await web.naturalPick(t))?.kind).toBe('y')
  web.setVoiceGender('male')
  expect((await web.naturalPick(t))?.kind).toBe('ym')

  native.on = true
  native.kinds = { s: 'v1', sm: 'v1' }
  const app = await withIndex({ s: [k], sm: [k], y: [k], ym: [k] })
  app.setVoiceGender('female')
  expect(await app.naturalUrls(t)).toEqual([`local:s/${k}`, `pages:s/${k}`])
  app.setVoiceGender('male')
  expect((await app.naturalPick(t))?.kind).toBe('sm')
  native.kinds = { s: 'v1', sm: 'v1', y: 'v1', ym: 'v1' }
  expect((await app.naturalPick(t))?.kind).toBe('ym')
  app.setVoiceGender('female')
  expect((await app.naturalPick(t))?.kind).toBe('y')
})

it('새로 더한 문장은 새 묶음을 안 받은 앱에서도 인터넷 주소로 튼다', async () => {
  const t = 'The garden has an artificial lake.'
  const k = audioKey(t)
  native.on = true
  native.kinds = { s: 'v1', x: 'v1' }
  const app = await withIndex({ s: [], y: [k], ym: [k] })
  for (const g of ['female', 'male'] as const) {
    app.setVoiceGender(g)
    expect(await app.naturalUrls(t)).toEqual([`pages:y/${k}`])
  }
})
