import { useEffect, useState } from 'react'
import { ClipboardPaste } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetClose } from '@/components/ui/sheet'
import { db, getKV } from '@/db/db'
import type { Word } from '@/data/types'
import { ASKED_KEY, lemmaOfKey, readPackage, resolveNotes, saveNotes, type ResolvedNotes } from '@/lib/aiNotes'

/*
 * 「받은 답 넣기」 (12/22): Claude 에게 물어 받은 외우는 법을 붙여 넣으면 그 단어 카드에 나온다 (lib/aiNotes.ts).
 * 오답노트와 설정 두 곳에서 연다. 붙여 넣는 대로 읽어서 몇 단어에 들어가는지 먼저 보여 주고, 단추를 눌러야 넣는다.
 */
export function AiNotesSheet({ onClose, onSaved }: { onClose: () => void; onSaved?: () => void }) {
  const [text, setText] = useState('')
  const [res, setRes] = useState<ResolvedNotes | null>(null)
  const [saved, setSaved] = useState<number | null>(null)
  const [pasteMsg, setPasteMsg] = useState('')

  // 붙여 넣는 대로 읽는다: 글이 가리키는 단어만 DB 에서 꺼내 잇는다
  useEffect(() => {
    let stale = false
    const pkg = readPackage(text)
    if (!pkg.items.length) {
      setRes(text.trim() ? { notes: [], skipped: pkg.dropped, ...(pkg.error ? { error: pkg.error } : {}) } : null)
      return
    }
    // 새 글을 읽는 동안 앞 글의 결과로 넣지 않게 비운다 (12/24 QA M3)
    setRes(null)
    void (async () => {
      try {
        const keys = pkg.items.map((x) => x.key)
        const byId = (await db.words.bulkGet(keys)).filter((w): w is Word => !!w)
        // 표제어는 대소문자 없이 (12/24 QA M6: Claude 가 소문자로만 적으면 대문자가 든 단어를 못 찾았다)
        const byLemma = await db.words.where('lemma').anyOfIgnoreCase([...new Set(keys.map(lemmaOfKey))]).toArray()
        const words = [...new Map([...byId, ...byLemma].map((w) => [w.id, w])).values()]
        const asked = new Set(await getKV<string[]>(ASKED_KEY, []))
        if (!stale) setRes(resolveNotes(pkg, words, Date.now(), asked))
      } catch (e) {
        console.warn('받은 답 잇기 실패', e)
        if (!stale) setRes({ notes: [], skipped: [], error: '단어를 찾지 못했어요. 다시 붙여 넣어 주세요.' })
      }
    })()
    return () => {
      stale = true
    }
  }, [text])

  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText()
      if (t.trim()) {
        setText(t)
        setPasteMsg('')
      } else setPasteMsg('복사한 글이 없어요.')
    } catch {
      setPasteMsg('아래 칸을 길게 눌러 붙여 넣어 주세요.')
    }
  }

  const n = res?.notes.length ?? 0
  return (
    <Sheet label="받은 답 넣기" onClose={onClose} className="sheet-in flex max-h-[88dvh] w-full max-w-[440px] flex-col gap-3 rounded-t-[38px] border-t bg-card px-4 pt-4 pb-sheet">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">받은 답 넣기</h2>
        <SheetClose onClose={onClose} className="-mr-2" />
      </div>
      {saved !== null ? (
        <>
          <p className="text-note leading-6">{saved}개 단어에 넣었어요. 카드 뒷면과 오답노트, 단어장에서 그 단어를 열면 나와요.</p>
          <Button onClick={onClose}>닫기</Button>
        </>
      ) : (
        <>
          <p className="text-note leading-6 text-muted-foreground">Claude 답에서 코드 상자의 복사 단추를 누르거나 답 전체를 복사해서 붙여 넣어 주세요.</p>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void paste()}>
              <ClipboardPaste className="size-4" /> 붙여 넣기
            </Button>
            {pasteMsg && <span className="text-cap text-muted-foreground">{pasteMsg}</span>}
          </div>
          <textarea
            aria-label="Claude에게 받은 답"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={5}
            placeholder={'{"duo":"notes-1","notes":[…]}'}
            className="w-full shrink-0 resize-none rounded-md border bg-background px-3 py-2 text-cap leading-5"
          />
          {res?.error && <p className="text-note leading-6 text-warning">{res.error}</p>}
          {res && !res.error && (
            <div className="flex min-h-0 flex-col gap-2 overflow-y-auto">
              <p className="text-note font-semibold">{n > 0 ? `${n}개 단어에 넣을 수 있어요` : '넣을 수 있는 단어가 없어요'}</p>
              {res.notes.map(({ word, note }) => (
                <div key={word.id} className="flex flex-col rounded-md bg-secondary px-3 py-2">
                  <span lang="en" className="text-note font-semibold">
                    {word.lemma}
                    {word.aiNote && <span lang="ko" className="font-normal text-muted-foreground"> (전에 받은 것을 바꿔요)</span>}
                  </span>
                  <span className="text-note leading-6">{note.tip}</span>
                </div>
              ))}
              {res.habit && <p className="text-cap leading-5 text-muted-foreground">내 실수 버릇: {res.habit}</p>}
              {res.skipped.length > 0 && (
                <div className="flex flex-col text-cap leading-5 text-muted-foreground">
                  <span className="font-semibold">건너뛴 줄 {res.skipped.length}개</span>
                  {res.skipped.slice(0, 8).map((s, i) => (
                    <span key={i}>
                      {s.key}: {s.why}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
          <Button
            disabled={n === 0}
            onClick={async () => {
              if (!res) return
              try {
                setSaved(await saveNotes(res))
                onSaved?.()
              } catch (e) {
                console.warn('받은 요령 넣기 실패', e)
                setRes({ ...res, error: '넣지 못했어요. 다시 눌러 주세요.' })
              }
            }}
          >
            카드에 넣기{n > 0 ? ` (${n}개)` : ''}
          </Button>
        </>
      )}
    </Sheet>
  )
}

/** 「받은 답 넣기」 단추와 창 한 묶음 (설정에서 쓴다) */
export function AiNotesButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" className="self-start" onClick={() => setOpen(true)}>
        <ClipboardPaste className="size-4" /> 받은 답 넣기
      </Button>
      {open && <AiNotesSheet onClose={() => setOpen(false)} />}
    </>
  )
}
