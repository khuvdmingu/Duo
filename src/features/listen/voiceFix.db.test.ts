import 'fake-indexeddb/auto'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { expect, it, vi } from 'vitest'

/*
 * 화면이 꺼진 채 듣는 재생 서비스(ListenService.java)에 넘기는 차례 (12/29).
 * 품사마다 소리가 다른 단어는 앱에 든 바로 읽은 파일(asset:public/…)을 가리키고, 폰 음성이 읽을 글에는 품사 표시가 없다.
 */
vi.mock('@/native/listenPlayer', () => ({ nativeListen: () => true, playerState: async () => null, playerPrepare: async () => {} }))
vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({}) }))

const { appWordsForTest } = await import('@/features/compose/testdata')
const { LISTEN_DEFAULT, buildItems } = await import('./listenPlan')

it('live(살다)는 바로 읽은 파일로, live(생방송의)는 전과 같이 읽는다', async () => {
  const pick = (id: string) => appWordsForTest().find((w) => w.id === id)!
  const [v, adj] = await buildItems([pick('live#v'), pick('live#adj')], LISTEN_DEFAULT)
  const say = (it: typeof v) => it.steps.filter((s) => s.mark === 'word')
  expect(say(v).length).toBeGreaterThan(0)
  for (const s of say(v)) {
    expect(s.text).toBe('live')
    expect(s.path).toMatch(/^asset:public\/voice-fix\/fm?\/[0-9a-f]{16}\.ogg$/)
    expect(existsSync(path.resolve(__dirname, '../../../public', s.path!.slice('asset:public/'.length)))).toBe(true)
  }
  for (const s of say(adj)) {
    expect(s.text).toBe('live')
    expect(s.path).toBeUndefined()
  }
})
