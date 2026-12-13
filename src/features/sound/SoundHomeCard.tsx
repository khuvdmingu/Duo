import { useEffect, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Emoji } from '@/components/Emoji'
import { CONTRASTS, contrastName } from './data'
import { cstate, weakness } from './ladder'
import { loadSound } from './store'

/** 홈 입구 한 줄 (12/13): 진단 전엔 「첫 진단 3분」, 뒤엔 지금 가장 약한 소리 */
export function SoundHomeCard({ onOpen }: { onOpen: () => void }) {
  const [sub, setSub] = useState('소리 짝을 여러 목소리로 듣고 골라요')
  useEffect(() => {
    void loadSound().then((s) => {
      if (!s.diagAt) return setSub('r/l·th/s 같은 소리 짝 · 첫 진단 3분')
      const weak = [...CONTRASTS].sort((a, b) => weakness(cstate(s, b.key)) - weakness(cstate(s, a.key)))[0]
      const done = CONTRASTS.filter((c) => cstate(s, c.key).mastered).length
      setSub(`약한 소리 ${contrastName(weak)} · 익힌 짝 ${done}/${CONTRASTS.length}`)
    })
  }, [])
  return (
    <button onClick={onOpen} className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3 text-left active:scale-[0.99]">
      <Emoji name="headphone" className="size-8" />
      <span className="flex flex-1 flex-col">
        <span className="text-[15px] font-semibold">귀 훈련</span>
        <span className="text-[13px] text-muted-foreground">{sub}</span>
      </span>
      <ChevronRight className="size-5 text-muted-foreground" />
    </button>
  )
}
