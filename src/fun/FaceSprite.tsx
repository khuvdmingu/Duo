import { CELLS, FRAMES, faceCells, moodOf, type Face, type Mood } from './emote'

const cache = new Map<string, string>()
/** 여섯 컷을 옆으로 이은 작은 그림 (한 칸 1px, 화면에서 2배로 키움) */
function stripOf(face: Face, mood: Mood): string {
  const key = [face.kind, face.pal ?? 0, face.hat ?? '', mood].join()
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  const cv = document.createElement('canvas')
  cv.width = CELLS * FRAMES
  cv.height = CELLS
  const c = cv.getContext('2d')
  let url = ''
  if (c) {
    for (let f = 0; f < FRAMES; f++)
      faceCells(face, mood, f).forEach((row, y) =>
        row.forEach((col, x) => {
          if (!col) return
          c.fillStyle = col
          c.fillRect(f * CELLS + x, y, 1, 1)
        }),
      )
    url = cv.toDataURL()
  }
  cache.set(key, url)
  return url
}

/** 채팅 줄 앞 픽셀 프로필. 바탕 없이 캐릭터만, 표정은 친 말에서 (emote.ts) */
export function FaceSprite({ face, text = '', bot, mood = moodOf(text, bot) }: { face: Face; text?: string; bot?: boolean; mood?: Mood }) {
  return <span aria-hidden className={`hype-face hype-face-${mood}`} style={{ backgroundImage: `url(${stripOf(face, mood)})` }} />
}
