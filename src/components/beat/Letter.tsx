import './beat.css'

/** 편지 봉투 (12/28): 뜨면서 뚜껑이 열리고 편지가 올라온다. 차례는 beat.css 의 bt-letter. 움직임을 껐으면 열린 모습 그대로 */
export function Letter() {
  return (
    <span aria-hidden className="bt-letter mt-4">
      <span className="bt-letter-back" />
      <span className="bt-letter-flap" />
      <span className="bt-letter-paper">
        <i />
        <i />
        <i />
      </span>
      <span className="bt-letter-front" />
    </span>
  )
}
/** 편지가 다 올라온 때(ms) */
export const LETTER_UP = 900
