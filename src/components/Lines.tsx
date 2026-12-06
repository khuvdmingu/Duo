import { Fragment, type ReactNode } from 'react'

/**
 * 문장마다 줄을 바꾼다: 「요.」「다.」 「?」 「!」 뒤 빈칸, 그리고 \n 에서.
 * 한 문장이면 글 그대로 돌려준다. 예: <p>{lines('뜻을 떠올려요. 그다음 뒤집어요.')}</p>
 */
export function lines(text: string): ReactNode {
  const parts = text.split(/\n|(?<=[가-힣)」'"][.?!])\s+(?=[가-힣「(0-9A-Z])/)
  if (parts.length < 2) return text
  return parts.map((p, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {p}
    </Fragment>
  ))
}
