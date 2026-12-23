import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/* 앱 업데이트 확인 (Duet X5): 인터넷이 없거나 GitHub 가 거절해도 받아 둔 새 버전은 그대로 알리고, 실패를 「최신」이라 하지 않는다 */
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => platform }, registerPlugin: () => ({}) }))
let platform = 'android'
vi.stubEnv('VITE_DUO_BUILD', '48')

const { setKV, getKV } = await import('@/db/db')
const up = await import('./update')

describe('checkForUpdate', () => {
  beforeEach(async () => {
    await setKV('updateCheck', { at: Date.now() - 2 * 86_400_000, tag: 'v0.1.50' })
  })
  it('오프라인이어도 어제 알아낸 새 버전을 알리고, 실패를 표시하고, 1시간 뒤에 다시 묻게 한다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline') }))
    expect(await up.checkForUpdate()).toEqual({ tag: 'v0.1.50', url: up.APK_URL })
    expect(up.lastCheckFailed).toBe(true)
    const c = await getKV<{ at: number }>('updateCheck', { at: 0 })
    expect(Date.now() - c.at).toBeGreaterThan(86_400_000 - 3_600_000 - 1000)
    // 바로 다시 불러도 묻지 않는다
    await up.checkForUpdate()
    expect(fetch).toHaveBeenCalledTimes(1)
  })
  it('아이폰판은 묻지 않는다 (APK 를 권하지 않게)', async () => {
    platform = 'ios'
    vi.stubGlobal('fetch', vi.fn())
    expect(await up.checkForUpdate(true)).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
    platform = 'android'
  })
  it('403 도 실패로 친다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 403 })))
    await up.checkForUpdate(true)
    expect(up.lastCheckFailed).toBe(true)
  })
  it('성공하면 실패 표시를 지운다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ tag_name: 'v0.1.48' }), { status: 200 })))
    expect(await up.checkForUpdate(true)).toBeNull()
    expect(up.lastCheckFailed).toBe(false)
  })
})
