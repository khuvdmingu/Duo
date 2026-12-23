import { Capacitor } from '@capacitor/core'
import { getKV, setKV } from '@/db/db'
import { accessStatus, latestTag } from './privateAccess'

/*
 * 앱 업데이트 안내 (안드로이드 앱에서만).
 * GitHub Releases 의 최신 버전 번호와 이 앱의 빌드 번호를 비교한다. 하루 한 번만 묻는다.
 * 12/24: 설정에 GitHub 토큰을 넣었으면 토큰으로 묻고, 받기도 앱 안에서 한다 (inApp, components/UpdateLink.tsx).
 */
export const BUILD = Number(import.meta.env.VITE_DUO_BUILD ?? 0)
export const APK_URL = 'https://github.com/khuvdmingu/Duo/releases/latest/download/duo.apk'
const API = 'https://api.github.com/repos/khuvdmingu/Duo/releases/latest'

/** 새 버전 확인은 APK 가 있는 안드로이드에서만. 아이폰판은 컴퓨터로 덮어 설치한다 (docs/아이폰.md) */
export const isIos = () => Capacitor.getPlatform() === 'ios'

export interface UpdateInfo {
  tag: string
  url: string
  /** 토큰으로 앱 안에서 받아 설치한다 (비공개 저장소는 브라우저로 못 받는다) */
  inApp?: boolean
}

/** 마지막 checkForUpdate 가 GitHub 에 묻지 못했나 (설정의 「업데이트 확인」이 「최신 버전이에요」 대신 알린다) */
export let lastCheckFailed = false

export async function checkForUpdate(force = false): Promise<UpdateInfo | null> {
  if (!Capacitor.isNativePlatform() || isIos() || !BUILD) return null
  const cached = await getKV<{ at: number; tag: string } | null>('updateCheck', null)
  let tag = cached?.tag ?? ''
  const inApp = (await accessStatus()).has
  lastCheckFailed = false
  if (force || !cached || Date.now() - cached.at > 86_400_000) {
    // 실패해도 받아 둔 tag 로 견주고, 1시간 뒤에 다시 묻는다 (Duet X5: 인터넷이 없거나 403·5xx 면 「최신 버전이에요」라고 하고,
    // 어제 알아낸 새 버전 배너도 사라지고, 홈에 올 때마다 GitHub API 를 다시 불렀다). 응답이 없으면 8초에 끊는다
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), 8_000)
    try {
      if (inApp) tag = await latestTag()
      else {
        const r = await fetch(API, { headers: { Accept: 'application/vnd.github+json' }, signal: ctl.signal })
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        tag = String((await r.json()).tag_name ?? '')
      }
      await setKV('updateCheck', { at: Date.now(), tag })
    } catch {
      lastCheckFailed = true
      await setKV('updateCheck', { at: Date.now() - 86_400_000 + 3_600_000, tag })
    } finally {
      clearTimeout(timer)
    }
  }
  const latest = Number(tag.split('.').pop())
  return latest > BUILD ? { tag, url: APK_URL, ...(inApp ? { inApp } : {}) } : null
}
