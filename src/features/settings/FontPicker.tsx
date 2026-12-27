import { useEffect, useRef, useState } from 'react'
import { FolderOpen, X } from 'lucide-react'
import { lines } from '@/components/Lines'
import { Button } from '@/components/ui/button'
import type { Settings } from '@/data/types'
import { addMyFonts, applyFont, FONT_AREAS, FONTS, fontOf, loadMyFonts, removeMyFont, toggleArea, type AppFont } from '@/lib/appFont'
import { ask } from '@/lib/ask'
import { cn } from '@/lib/utils'

/* 설정 「글자, 보기」의 글꼴 고르기 (12/22, lib/appFont.ts). 줄마다 그 글꼴로 이름과 예를 보여 준다 */
type P = { s: Settings; update: (p: Partial<Settings>) => void }
/** 저장은 0.4초 뒤에 모아서 하므로 화면은 먼저 바꾼다 (글자 크기와 같게) */
const now = ({ s, update }: P, p: Partial<Settings>) => {
  applyFont({ ...s, ...p })
  update(p)
}
const picked = 'border-primary bg-secondary text-secondary-foreground'

export function FontPicker(props: P) {
  const { s } = props
  const update = (p: Partial<Settings>) => now(props, p)
  const [mine, setMine] = useState<AppFont[]>([])
  const [msg, setMsg] = useState('')
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => {
    void loadMyFonts().then(setMine)
  }, [])
  const cur = fontOf(s.font).key
  async function add(list: FileList | null) {
    if (!list?.length) return
    setMsg('넣는 중…')
    const { added: keys, failed } = await addMyFonts([...list]).catch(() => ({ added: [] as string[], failed: [] as string[] }))
    if (file.current) file.current.value = ''
    setMine(await loadMyFonts())
    setMsg(failed.length ? `못 넣은 파일: ${failed.join(', ')}. ttf, otf, woff2 파일인지 봐 주세요.` : keys.length ? '' : '글꼴을 찾지 못했어요. ttf, otf, woff2 파일인지 봐 주세요.')
    if (keys[0]) update({ font: keys[0] })
  }
  return (
    <div className="flex flex-col gap-2">
      {/* 고르는 단추는 눌림 상태로 (12/24 QA M10: 라디오 묶음 안에 「빼기」 단추가 섞이고 화살표 키도 안 됐다) */}
      <div role="group" aria-label="글꼴" className="flex flex-col gap-2">
        {[...FONTS, ...mine].map((f) => (
          <div key={f.key} className="flex items-center gap-1">
            <button
              aria-pressed={cur === f.key}
              onClick={() => update({ font: f.key === 'pretendard' ? undefined : f.key })}
              style={{ fontFamily: `'${f.family}', 'Pretendard Variable', sans-serif` }}
              className={cn('flex min-h-14 min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-md border px-4 py-2 text-left', cur === f.key ? picked : 'text-muted-foreground')}
            >
              <span className={cn('truncate text-md', cur === f.key ? 'text-foreground' : 'text-foreground/90')}>{f.name}</span>
              <span className="truncate text-meta">오늘 새 단어 20개, abandon</span>
            </button>
            {f.key.startsWith('my:') && (
              <button
                aria-label={`${f.name} 빼기`}
                className="grid size-12 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-muted"
                onClick={async () => {
                  if (!(await ask({ title: `「${f.name}」 글꼴을 뺄까요?`, text: '이 폰에서만 빠져요. 파일을 다시 넣으면 돌아와요.', yes: '빼기', danger: true }))) return
                  if (cur === f.key) update({ font: undefined })
                  void removeMyFont(f.key).then(() => loadMyFonts()).then(setMine)
                }}
              >
                <X className="size-5" />
              </button>
            )}
          </div>
        ))}
      </div>
      <input ref={file} type="file" multiple className="hidden" onChange={(e) => void add(e.target.files)} />
      <Button variant="outline" size="sm" className="self-start" onClick={() => file.current?.click()}>
        <FolderOpen /> 내 글꼴 파일 넣기
      </Button>
      {msg && <p role="status" className="text-cap leading-5 text-muted-foreground">{lines(msg)}</p>}
    </div>
  )
}

/** 글꼴을 쓸 곳: 앱 전체 또는 아래 메뉴 탭과 학습, 설정 가운데 여러 곳 */
export function FontAreas(props: P) {
  const { s } = props
  const update = (p: Partial<Settings>) => now(props, p)
  const all = !s.fontAreas
  const chip = (on: boolean) => cn('min-h-11 rounded-md border px-2 text-sm font-semibold', on ? picked : 'text-muted-foreground')
  return (
    <div className="grid grid-cols-3 gap-2">
      <button aria-pressed={all} className={cn(chip(all), 'col-span-3')} onClick={() => update({ fontAreas: undefined })}>
        앱 전체
      </button>
      {FONT_AREAS.map((a) => {
        const on = !all && s.fontAreas!.includes(a.key)
        return (
          <button key={a.key} aria-pressed={on} className={chip(on)} onClick={() => update({ fontAreas: all ? [a.key] : toggleArea(s.fontAreas, a.key) })}>
            {a.name}
          </button>
        )
      })}
    </div>
  )
}
