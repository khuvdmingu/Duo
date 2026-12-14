import { Component, type ErrorInfo, type ReactNode } from 'react'

/**
 * 화면을 그리다 오류가 나면 앱 전체가 검은 화면으로 꺼지던 것을 받아 준다 (12/14).
 * 공부 기록은 폰에 그대로 있으니, 다시 여는 단추와 오류 글(신고용)만 보여 준다.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('화면 오류', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="flex min-h-dvh flex-col justify-center gap-4 p-8 break-keep">
        <p className="text-[20px] font-bold">화면을 그리다 문제가 생겼어요</p>
        <p className="text-[15px] leading-6 text-muted-foreground">공부 기록은 그대로 있어요. 다시 열면 대부분 괜찮아져요.</p>
        <button onClick={() => window.location.reload()} className="h-14 rounded-2xl bg-primary px-6 text-[17px] font-bold text-primary-foreground active:opacity-80">
          다시 열기
        </button>
        <p className="text-[12px] leading-5 break-all text-muted-foreground/70 select-text">
          {error.name}: {error.message}
        </p>
      </div>
    )
  }
}
