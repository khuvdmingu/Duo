import { useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { Share } from '@capacitor/share'
import { Copy, Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { lines } from '@/components/Lines'
import { Emoji } from '@/components/Emoji'
import { buildStudyReport } from './report'

/** 학습 데이터를 한 번에 복사해 Claude 에게 보내기 (지금 수준·공부 주기·학습 패턴) */
export function ReportCard() {
  const [text, setText] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const [open, setOpen] = useState(false)

  async function get() {
    const t = text ?? (await buildStudyReport())
    setText(t)
    return t
  }

  async function copy() {
    const t = await get()
    try {
      await navigator.clipboard.writeText(t)
    } catch {
      // 클립보드 권한이 없으면 숨은 칸으로
      const ta = document.createElement('textarea')
      ta.value = t
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setMsg('복사했어요! Claude 에게 붙여 넣고 「이걸로 공부 방식 조정해 줘」라고 보내 주세요.')
  }

  async function share() {
    const t = await get()
    if (Capacitor.isNativePlatform()) await Share.share({ title: '발목 잡히지마! 학습 데이터', text: t })
    else if (navigator.share) await navigator.share({ title: '발목 잡히지마! 학습 데이터', text: t })
    else await copy()
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <div className="flex items-center gap-3">
        <Emoji name="memo" className="size-10" />
        <div className="flex flex-col">
          <h3 className="text-[15px] font-semibold">Claude 에게 학습 데이터 보내기</h3>
          <p className="text-[13px] leading-5 text-muted-foreground">{lines('지금 수준, 공부 주기, 학습 패턴을 한 번에 복사해요. 붙여 넣으면 공부 방식을 맞춰 줘요.')}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={copy}>
          <Copy /> 복사
        </Button>
        <Button variant="outline" onClick={share}>
          <Share2 /> 공유
        </Button>
      </div>
      {msg && <p className="text-[13px] text-success">{lines(msg)}</p>}
      <button
        className="self-start text-[13px] text-muted-foreground underline-offset-4 hover:underline"
        onClick={async () => {
          await get()
          setOpen((o) => !o)
        }}
      >
        {open ? '접기' : '무엇이 담기는지 보기'}
      </button>
      {open && text && <pre className="max-h-80 overflow-auto rounded-md bg-muted p-3 text-[12px] leading-5 whitespace-pre-wrap">{text}</pre>}
    </section>
  )
}
