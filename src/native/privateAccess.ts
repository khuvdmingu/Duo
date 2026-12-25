import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'

/*
 * 비공개 저장소에서 받기 (12/24, 안드로이드 앱에서만): 저장소를 비공개로 바꾸면 APK · 라디오 · 발음 묶음을 로그인 없이는 못 받는다.
 * 설정 「도움말, 버전」에 GitHub 토큰(Duo 만, 읽기만)을 한 번 넣으면 네이티브(PrivateAccess.java)가 그 토큰으로 받는다.
 * - 토큰은 네이티브가 이 폰의 키 저장소로 잠가 둔다. 넣은 뒤에는 웹에서 다시 읽을 수 없고, 백업 파일에도 들어가지 않는다
 * - 토큰이 없거나 웹판이면 모두 예전처럼 공개 주소로 받는다
 */
export interface AccessStatus {
  has: boolean
  /** 마지막으로 확인했을 때 저장소가 비공개였나 */
  private: boolean
  /** 토큰 만료일 (GitHub 글 그대로, 없으면 빈 글) */
  expires: string
}

type Progress = { url: string; bytes: number; contentLength: number }

interface PrivateAccessPlugin {
  status(): Promise<AccessStatus>
  setToken(o: { token?: string }): Promise<AccessStatus>
  check(): Promise<AccessStatus>
  clear(): Promise<AccessStatus>
  latest(): Promise<{ tag: string }>
  text(o: { url: string }): Promise<{ text: string }>
  downloadRadio(o: { url: string; name: string }): Promise<void>
  install(o: { url: string; tag: string }): Promise<{ allow: boolean }>
  addListener(e: 'progress', f: (p: Progress) => void): Promise<PluginListenerHandle>
}
const Access = registerPlugin<PrivateAccessPlugin>('PrivateAccess')

const NONE: AccessStatus = { has: false, private: false, expires: '' }

export const accessSupported = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'

/** 넣어 둔 토큰의 상태 (웹이거나 옛 앱이면 없음) */
export async function accessStatus(): Promise<AccessStatus> {
  if (!Capacitor.isNativePlatform()) return NONE
  try {
    return await Access.status()
  } catch {
    return NONE
  }
}

/**
 * 토큰을 GitHub 에 확인해 보고, 되면 폰에 넣어 둔다.
 * 토큰은 플러그인 호출 내용에 싣지 않는다: Capacitor 는 디버그 빌드에서 호출 내용을 로그에 남긴다 (12/25 검토).
 * 화면의 변수에 잠깐 두면 네이티브가 직접 읽어 가고 지운다. 네이티브가 읽지 못했다고 할 때만('empty') 예전처럼 실어 보낸다.
 */
export async function saveToken(token: string): Promise<AccessStatus> {
  const t = token.trim()
  if (!t) throw Object.assign(new Error('empty token'), { code: 'shape' })
  const box = globalThis as { __duoToken?: string }
  box.__duoToken = t
  try {
    return await Access.setToken({})
  } catch (e) {
    if ((e as { code?: string } | null)?.code !== 'empty') throw e
    return await Access.setToken({ token: t })
  } finally {
    delete box.__duoToken
  }
}
export const checkToken = () => Access.check()
export const clearToken = () => Access.clear()

export const latestTag = async (): Promise<string> => (await Access.latest()).tag
export const releaseText = async (url: string): Promise<string> => (await Access.text({ url })).text

async function withProgress<T>(url: string, onBytes: (p: Progress) => void, run: () => Promise<T>): Promise<T> {
  const h = await Access.addListener('progress', (p) => {
    if (p.url === url) onBytes(p)
  })
  try {
    return await run()
  } finally {
    await h.remove()
  }
}

/** 라디오 회차를 앱 데이터 폴더 radio/<name> 에 */
export const downloadRadio = (url: string, name: string, onBytes: (p: Progress) => void) => withProgress(url, onBytes, () => Access.downloadRadio({ url, name }))

/** 새 APK 를 받아 안드로이드 설치 화면을 연다. false = 「이 앱에서 설치 허용」부터 켜야 해서 그 설정을 열었다 */
export const installUpdate = (url: string, tag: string, onRatio: (r: number) => void): Promise<boolean> =>
  withProgress(
    url,
    (p) => p.contentLength > 0 && onRatio(Math.min(1, p.bytes / p.contentLength)),
    async () => (await Access.install({ url, tag })).allow,
  )

/** 실패한 까닭을 화면 글로 */
export function accessError(e: unknown): string {
  switch ((e as { code?: string } | null)?.code) {
    case 'shape':
      return '토큰이 아닌 것 같아요. github_pat_ 으로 시작하는 글을 빠짐없이 붙여 넣어 주세요.'
    case '401':
      return '토큰이 틀렸거나 기한이 지났어요. 새로 만들어 넣어 주세요.'
    case '403':
    case '404':
      return '이 토큰으로는 Duo 저장소를 볼 수 없어요. 토큰을 만들 때 Duo 저장소와 Contents 읽기 권한을 골랐는지 봐 주세요.'
    case 'net':
      return 'GitHub에 연결하지 못했어요. 인터넷을 확인하고 다시 해 주세요.'
    case 'busy':
      return '이미 받고 있어요. 잠시만 기다려 주세요.'
    default:
      return `안 됐어요. 다시 해 주세요. (${String((e as Error)?.message ?? e)})`
  }
}

/** 토큰이 안 돼서 실패했나 (틀림, 기한 지남, 이 저장소를 못 봄). 인터넷 문제와 가려 말하려고 본다 */
export const tokenRefused = (e: unknown): boolean => ['401', '403', '404'].includes(String((e as { code?: string } | null)?.code))

/** 만료일까지 남은 날 (기한이 없거나 읽지 못하면 null) */
export function daysLeft(expires: string, now = Date.now()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(expires)
  if (!m) return null
  return Math.ceil((Date.UTC(+m[1], +m[2] - 1, +m[3]) - now) / 86_400_000)
}
