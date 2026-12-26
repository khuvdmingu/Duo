import { Fragment, type ReactNode } from 'react'

/**
 * 닫는 괄호와 뒤 조사를 붙인다 (12/22): 「위젯」에서 → 줄 끝에서 「위젯」 / 에서 로 갈리지 않게.
 * 꼬리말의 줄표와 글자도 붙인다 (12/27): 동사에 -s가 → 「-」 / 「s가」 로 갈리지 않게.
 * keep-all 은 닫는 괄호와 줄표 뒤에서 줄을 끊는다. 보이지 않는 글자(U+2060)를 넣으니 글끼리 견주는 곳에는 쓰지 않는다
 */
export const stick = (text: string): string => text.replace(/([」』)”’])(?=[가-힣])/g, '$1\u2060').replace(/(^|[\s(「/,])-(?=[a-z])/g, '$1-\u2060')

/**
 * 문장마다 줄을 바꾼다: 「요.」「다.」 「?」 「!」 뒤 빈칸, 그리고 \n 에서.
 * 한 문장이면 글 그대로 돌려준다. 예: <p>{lines('뜻을 떠올려요. 그다음 뒤집어요.')}</p>
 */
export function lines(text: string): ReactNode {
  const parts = stick(text).split(/\n|(?<=[가-힣)」'"][.?!])\s+(?=[가-힣「(0-9A-Z])/)
  if (parts.length < 2) return parts[0]
  return parts.map((p, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {p}
    </Fragment>
  ))
}
