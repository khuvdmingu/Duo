import { beforeEach, describe, expect, it, vi } from 'vitest'
import 'fake-indexeddb/auto'

/* 비공개 저장소에서 받기 (12/24): 토큰이 있으면 네이티브로, 없으면 예전 공개 주소로 */
const plugin = vi.hoisted(() => ({
  has: true,
  pagesOff: false,
  latest: vi.fn(async () => ({ tag: 'v0.1.300' })),
  text: vi.fn(async (_: { url: string }) => ({ text: JSON.stringify({ version: 'r', packs: [{ kind: 'w', bytes: 10, files: 1 }] }) })),
  download: vi.fn(async (_: { url: string }) => ({ files: 1 })),
  setToken: vi.fn(async (_: { token?: string }) => ({ has: true, private: false, expires: '' })),
}))
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', convertFileSrc: (s: string) => s },
  registerPlugin: (name: string) => {
    const addListener = async () => ({ remove: async () => {} })
    if (name === 'PrivateAccess') return { status: async () => ({ has: plugin.has, private: plugin.pagesOff, expires: '' }), latest: plugin.latest, text: plugin.text, setToken: plugin.setToken, addListener }
    if (name === 'AudioPack') return { status: async () => ({ dir: '/d', kinds: {}, bytes: 0, pagesOff: plugin.pagesOff }), download: plugin.download, addListener }
    return {}
  },
}))
vi.stubEnv('VITE_DUO_BUILD', '200')

const { checkForUpdate } = await import('./update')
const pack = await import('./audioPack')
const { accessError, daysLeft, saveToken } = await import('./privateAccess')

beforeEach(() => {
  plugin.has = true
  plugin.pagesOff = false
  vi.clearAllMocks()
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ tag_name: 'v0.1.250', version: 'p', packs: [] }), { status: 200 })))
})

describe('토큰으로 받기', () => {
  it('업데이트: 토큰이 있으면 네이티브로 묻고 앱 안에서 받는다', async () => {
    expect(await checkForUpdate(true)).toMatchObject({ tag: 'v0.1.300', inApp: true })
    expect(fetch).not.toHaveBeenCalled()
  })
  it('업데이트: 토큰이 없으면 공개 주소 그대로', async () => {
    plugin.has = false
    const u = await checkForUpdate(true)
    expect(u?.tag).toBe('v0.1.250')
    expect(u?.inApp).toBeUndefined()
    expect(plugin.latest).not.toHaveBeenCalled()
  })
  it('발음 묶음: 목록과 zip 을 같은 곳에서 받는다', async () => {
    const m = (await pack.packManifest())!
    expect(m.version).toBe('r')
    await pack.downloadPacks(m, () => {})
    expect(plugin.download.mock.calls[0][0].url).toBe(`${pack.PACK_RELEASE}w.zip`)
  })
  it('발음 묶음: Releases 에 아직 없으면 Pages 로', async () => {
    plugin.text.mockRejectedValueOnce(Object.assign(new Error('HTTP 404'), { code: '404' }))
    const m = (await pack.packManifest())!
    expect(m).toMatchObject({ version: 'p' })
    expect(m.base).toBeUndefined()
  })
  it('비공개면 Pages 의 낱개 음성 주소를 주지 않는다', async () => {
    await pack.packStatus(true)
    expect(pack.remoteUrl('w', 'a')).toBe(`${pack.REMOTE}audio/w/a.ogg`)
    plugin.pagesOff = true
    await pack.packStatus(true)
    expect(pack.remoteUrl('w', 'a')).toBeNull()
  })
})

describe('토큰 넣기', () => {
  const box = globalThis as { __duoToken?: string }
  const TOKEN = 'github_pat_' + 'a1B2'.repeat(8)

  it('토큰을 호출 내용에 싣지 않고 화면의 변수로 건넨 뒤 지운다', async () => {
    let seen: string | undefined
    plugin.setToken.mockImplementationOnce(async () => {
      seen = box.__duoToken
      return { has: true, private: true, expires: '' }
    })
    expect((await saveToken(`  ${TOKEN}\n`)).has).toBe(true)
    expect(plugin.setToken).toHaveBeenCalledTimes(1)
    expect(plugin.setToken).toHaveBeenCalledWith({})
    expect(seen).toBe(TOKEN)
    expect(box.__duoToken).toBeUndefined()
  })

  it('네이티브가 변수를 읽지 못했다고 할 때만 예전처럼 실어 보낸다', async () => {
    plugin.setToken.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'empty' }))
    await saveToken(TOKEN)
    expect(plugin.setToken.mock.calls).toEqual([[{}], [{ token: TOKEN }]])
    expect(box.__duoToken).toBeUndefined()
  })

  it('틀린 토큰이라는 답에는 다시 부르지 않고, 변수도 남기지 않는다', async () => {
    plugin.setToken.mockRejectedValueOnce(Object.assign(new Error('x'), { code: '401' }))
    await expect(saveToken(TOKEN)).rejects.toMatchObject({ code: '401' })
    expect(plugin.setToken).toHaveBeenCalledTimes(1)
    expect(box.__duoToken).toBeUndefined()
  })

  it('빈 글은 네이티브를 부르지 않는다', async () => {
    await expect(saveToken('   ')).rejects.toMatchObject({ code: 'shape' })
    expect(plugin.setToken).not.toHaveBeenCalled()
  })
})

describe('만료일과 실패 글', () => {
  it('GitHub 만료일 글을 날수로', () => {
    expect(daysLeft('2027-01-10 00:00:00 UTC', Date.UTC(2027, 0, 1))).toBe(9)
    expect(daysLeft('')).toBeNull()
  })
  it('글 규칙: 가운뎃점이 없고, 까닭마다 다르다', () => {
    const xs = ['shape', '401', '404', 'net', 'busy'].map((code) => accessError({ code }))
    expect(new Set(xs).size).toBe(xs.length)
    for (const x of xs) expect(x).not.toContain('·')
  })
})
