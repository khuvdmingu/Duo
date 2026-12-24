import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { packStatus } from '@/native/audioPack'
import { accessError, accessStatus, checkToken, clearToken, daysLeft, saveToken, tokenRefused, type AccessStatus } from '@/native/privateAccess'

/** 이름 · 권한(Contents 읽기) · 기한을 미리 채운 토큰 만들기 화면. 저장소는 직접 골라야 한다 */
const NEW_TOKEN = 'https://github.com/settings/personal-access-tokens/new?name=Duo%20phone&description=Duo%20app%20downloads&contents=read&expires_in=365'

/** 비공개 저장소에서 받을 GitHub 토큰 넣기 (12/24, native/privateAccess.ts). 넣은 토큰은 다시 보여 주지 않는다 */
export function PrivateAccessField() {
  const [st, setSt] = useState<AccessStatus | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  // 넣어 둔 토큰이 안 된다는 답을 받았다 → 새 토큰을 넣을 칸을 바로 보여 준다
  // (12/24 QA: 「새로 만들어 넣어 주세요」라고 하면서 넣을 칸은 「토큰 빼기」를 눌러야 나왔다)
  const [bad, setBad] = useState(false)
  useEffect(() => {
    void accessStatus().then(setSt)
  }, [])

  const run = async (job: () => Promise<AccessStatus>, done: string) => {
    setBusy(true)
    setMsg(null)
    try {
      setSt(await job())
      setText('')
      setBad(false)
      setMsg({ ok: true, text: done })
      // 저장소가 비공개인지가 바뀌었을 수 있다 (낱개 음성 주소를 부를지)
      void packStatus(true)
    } catch (e) {
      if (tokenRefused(e)) setBad(true)
      setMsg({ ok: false, text: accessError(e) })
    } finally {
      setBusy(false)
      setAsking(false)
    }
  }

  if (!st) return null
  const days = daysLeft(st.expires)
  return (
    <div className="flex flex-col gap-2 text-meta">
      {st.has ? (
        <>
          <span>
            <b>토큰을 넣어 두었어요</b>
            <span className="text-muted-foreground">
              , 저장소는 {st.private ? '비공개' : '공개'}예요
              {days === null ? '' : days > 0 ? `, ${days}일 뒤에 기한이 끝나요` : ', 기한이 지났어요'}
            </span>
          </span>
          {days !== null && days <= 14 && <span className="text-warning">기한이 끝나면 업데이트와 음성을 못 받아요. 새 토큰을 만들어 바꿔 넣어 주세요.</span>}
          <div className="flex flex-wrap gap-2">
            {asking ? (
              <>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(clearToken, '토큰을 뺐어요.')}>
                  정말 뺄게요
                </Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => setAsking(false)}>
                  그대로 두기
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(checkToken, '잘 돼요. 이 토큰으로 받을 수 있어요.')}>
                  {busy ? '확인하는 중…' : '지금 되는지 확인'}
                </Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => setAsking(true)}>
                  토큰 빼기
                </Button>
              </>
            )}
          </div>
        </>
      ) : (
        <span className="text-muted-foreground">아직 넣지 않았어요. 저장소가 공개일 때는 없어도 돼요.</span>
      )}
      {(!st.has || bad || (days !== null && days <= 14)) && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void run(() => saveToken(text), '토큰을 넣었어요. 이제 업데이트와 음성을 이 토큰으로 받아요.')
          }}
        >
          <a href={NEW_TOKEN} target="_blank" rel="noopener" className="py-1 font-semibold text-primary underline">
            GitHub에서 토큰 만들기
          </a>
          <span className="text-cap text-muted-foreground">Repository access에서 Only select repositories를 누르고 Duo만 고르세요. 권한은 Contents 읽기(Read-only) 하나면 돼요.</span>
          <Input type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} lang="en" aria-label="GitHub 토큰" placeholder="github_pat_" value={text} onChange={(e) => setText(e.target.value)} />
          <Button size="sm" className="self-start" disabled={busy || !text.trim()}>
            {busy ? '확인하는 중…' : '확인하고 넣기'}
          </Button>
        </form>
      )}
      <span aria-live="polite" className={msg?.ok ? 'text-muted-foreground' : 'text-danger'}>
        {msg?.text}
      </span>
    </div>
  )
}
