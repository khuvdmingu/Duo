import { useState, type ReactNode } from 'react'
import { accessError, installUpdate } from '@/native/privateAccess'
import type { UpdateInfo } from '@/native/update'

/**
 * 새 버전 받기 (12/24): 보통은 브라우저로 여는 링크. 설정에 GitHub 토큰을 넣었으면 앱이 직접 받아 안드로이드 설치 화면을 연다
 * (비공개 저장소의 APK 는 브라우저로 못 받는다). 진행과 실패는 단추 글 자리에 보여 준다.
 */
export function UpdateLink({ update, className, icon, children }: { update: UpdateInfo; className?: string; icon?: ReactNode; children: ReactNode }) {
  const [ratio, setRatio] = useState<number | null>(null)
  const [msg, setMsg] = useState('')
  if (!update.inApp)
    return (
      <a href={update.url} target="_blank" rel="noopener" className={className}>
        {icon}
        {children}
      </a>
    )
  const start = async () => {
    setMsg('')
    setRatio(0)
    try {
      if (!(await installUpdate(update.url, update.tag, setRatio))) setMsg('「이 출처 허용」을 켜고 돌아와 다시 눌러 주세요.')
    } catch (e) {
      setMsg(accessError(e))
    } finally {
      setRatio(null)
    }
  }
  return (
    <button type="button" className={className} disabled={ratio !== null} onClick={() => void start()}>
      {icon}
      <span className="min-w-0 flex-1 text-left" aria-live="polite">
        {ratio !== null ? `새 버전 받는 중 ${Math.round(ratio * 100)}%` : msg || children}
      </span>
    </button>
  )
}
