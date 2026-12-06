import { Capacitor } from '@capacitor/core'
import { getKV, setKV } from '@/db/db'

/*
 * 앱 업데이트 안내 (안드로이드 앱에서만).
 * GitHub Releases 의 최신 버전 번호와 이 앱의 빌드 번호를 비교한다. 하루 한 번만 묻는다.
 */
export const BUILD = Number(import.meta.env.VITE_DUO_BUILD ?? 0)
export const APK_URL = 'https://github.com/khuvdmingu/Duo/releases/latest/download/duo.apk'
const API = 'https://api.github.com/repos/khuvdmingu/Duo/releases/latest'

export interface UpdateInfo {
  tag: string
  url: string
}

export async function checkForUpdate(force = false): Promise<UpdateInfo | null> {
  if (!Capacitor.isNativePlatform() || !BUILD) return null
  const cached = await getKV<{ at: number; tag: string } | null>('updateCheck', null)
  let tag = cached?.tag ?? ''
  if (force || !cached || Date.now() - cached.at > 86_400_000) {
    try {
      const r = await fetch(API, { headers: { Accept: 'application/vnd.github+json' } })
      if (r.ok) {
        tag = String((await r.json()).tag_name ?? '')
        await setKV('updateCheck', { at: Date.now(), tag })
      }
    } catch {
      return null
    }
  }
  const latest = Number(tag.split('.').pop())
  return latest > BUILD ? { tag, url: APK_URL } : null
}
