/**
 * 미리 만든 발음 파일 이름: 읽을 글을 고르게 다듬어(괄호 빼고, 빈칸 하나로, 소문자) 64비트 해시 16자리.
 * 음성을 만드는 쪽(work/duo-assets/tts/gen.mjs)도 똑같은 셈을 쓴다 — 바꾸면 둘 다 바꿀 것.
 */
export function audioKey(text: string): string {
  const s = text.replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()
  let h1 = 0x811c9dc5
  let h2 = 0x4ab3d0ba
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 16777619)
    h2 = Math.imul(h2 ^ c, 2246822519)
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')
}
