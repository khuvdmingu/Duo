import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Music2, Trash2, Volume2, X } from 'lucide-react'
import { ask } from '@/lib/ask'
import { cn } from '@/lib/utils'
import {
  MEME_TAGS,
  addMyMemes,
  listMyMemes,
  loadMyMemes,
  memeUrl,
  onMyMemes,
  removeMemeSound,
  removeMyMeme,
  setMemeSound,
  setMemeTags,
  type MyMeme,
} from './meme'

/*
 * 설정 → 도파민 모드 → 밈 짤 → 「내 짤」 (12/13).
 * 폰에 저장해 둔 그림·GIF·짧은 영상(25MB)·소리(5MB)를 넣고, 언제 나올지(맞힘·틀림·큰 순간·한 판 끝) 고른다.
 * 그림에는 소리를 따로 붙일 수 있다. 파일은 이 폰에만 저장 (내 음악과 같음).
 */
const mb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))}KB` : `${(n / 1024 / 1024).toFixed(1)}MB`)

export function MyMemes() {
  const [mine, setMine] = useState<MyMeme[]>(listMyMemes())
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const pick = useRef<HTMLInputElement>(null)
  const soundFor = useRef<string | null>(null)
  const soundPick = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const off = onMyMemes(setMine)
    void loadMyMemes().then(() => setMine(listMyMemes()))
    return off
  }, [])

  async function add(fs: FileList | null) {
    if (!fs?.length) return
    setBusy(true)
    const r = await addMyMemes([...fs])
    setBusy(false)
    setNote(r.failed.length ? `${r.added}개를 넣었어요. ${r.failed.length}개는 못 넣었어요 (그림 10MB, 영상 25MB, 소리 5MB까지 넣을 수 있어요).` : `${r.added}개 넣었어요`)
  }

  const toggleTag = (m: MyMeme, key: MyMeme['tags'][number]) => {
    const tags = m.tags.includes(key) ? m.tags.filter((t) => t !== key) : [...m.tags, key]
    void setMemeTags(m.id, tags)
  }

  // 상자 안 상자를 풀었다 (12/14 U10): 도파민 모드 카드 > 내 짤 상자 > 짤 상자 세 겹이라 좁은 폰에서 이름 칸이 60px 만 남았다 → 선으로만 나눈다
  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-note font-semibold">내 짤 {mine.length ? `${mine.length}개` : ''}</span>
        <button
          className="flex h-9 items-center gap-1.5 rounded-full bg-primary px-3 text-meta font-semibold text-primary-foreground disabled:opacity-50"
          disabled={busy}
          onClick={() => pick.current?.click()}
        >
          <ImagePlus className="size-4" aria-hidden />
          {busy ? '넣는 중…' : '짤 넣기'}
        </button>
      </div>
      <p className="text-cap leading-5 break-keep text-muted-foreground">
        폰에 저장한 짤, GIF, 짧은 영상, 소리를 넣어요. 이 폰에만 저장되고 다른 데로는 안 나가요. 처음엔 맞힘, 틀림, 큰 순간에 나오고, 칩을 눌러 바꿔요.
      </p>
      {note && <p className="text-cap text-primary">{note}</p>}
      <input ref={pick} type="file" multiple accept="image/*,video/*,audio/*" className="hidden" onChange={(e) => void add(e.target.files).finally(() => (e.target.value = ''))} />
      <input
        ref={soundPick}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          const id = soundFor.current
          e.target.value = ''
          if (f && id) void setMemeSound(id, f).then((ok) => !ok && setNote('소리는 5MB까지 넣을 수 있어요'))
        }}
      />
      {mine.map((m) => (
        <div key={m.id} className="flex gap-3 border-t py-2">
          <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-md bg-black">
            {m.kind === 'image' && <img src={memeUrl(m.id)} alt="" className="size-full object-cover" />}
            {m.kind === 'video' && <video src={memeUrl(m.id)} muted playsInline preload="metadata" className="size-full object-cover" />}
            {m.kind === 'audio' && <Music2 className="size-6 text-white" aria-hidden />}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-meta font-semibold">{m.name}</span>
              <span className="shrink-0 text-cap text-muted-foreground">
                {m.kind === 'image' ? '그림' : m.kind === 'video' ? '영상' : '소리'}, {mb(m.size)}
              </span>
              <button
                aria-label={`${m.name} 지우기`}
                className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground active:bg-muted"
                onClick={() => void ask({ title: `「${m.name}」 짤을 지울까요?`, text: '이 폰에서 지워져요. 원래 파일은 그대로예요.', yes: '지우기', danger: true }).then((ok) => void (ok && removeMyMeme(m.id)))}
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {MEME_TAGS.map((t) => (
                <button
                  key={t.key}
                  aria-pressed={m.tags.includes(t.key)}
                  onClick={() => toggleTag(m, t.key)}
                  className={cn('h-7 rounded-full border px-2.5 text-cap', m.tags.includes(t.key) ? 'border-primary bg-secondary text-secondary-foreground font-semibold' : 'text-muted-foreground')}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {m.kind === 'image' &&
              (m.sound ? (
                <button className="flex items-center gap-1 self-start text-cap text-muted-foreground" onClick={() => void removeMemeSound(m.id)}>
                  <Volume2 className="size-3.5" aria-hidden /> 붙인 소리 빼기 <X className="size-3" aria-hidden />
                </button>
              ) : (
                <button
                  className="flex items-center gap-1 self-start text-cap font-semibold text-primary"
                  onClick={() => {
                    soundFor.current = m.id
                    soundPick.current?.click()
                  }}
                >
                  <Volume2 className="size-3.5" aria-hidden /> 소리 붙이기
                </button>
              ))}
          </div>
        </div>
      ))}
    </div>
  )
}
