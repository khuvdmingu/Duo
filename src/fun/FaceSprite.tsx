import { cn } from '@/lib/utils'
import { CELLS, FRAMES, faceCells, moodOf, type Face, type Mood } from './emote'
import './fine/fine.css'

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

/** 촘촘한 판(12/25): 열두 컷. 몸이 반 칸씩 오르내리고, 모자는 몸이 내려갈 때 한 박자 늦게 따라온다 */
const FINE = 12
const BOB = {
  slow: [0, 0, 0, 0.5, 0.5, 1, 1, 1, 1, 0.5, 0.5, 0],
  fast: [0, 0.5, 1, 0.5, 0, 0.5, 1, 0.5, 0, 0.5, 1, 0.5],
}
function fineStripOf(face: Face, mood: Mood): string {
  const key = ['fine', face.kind, face.pal ?? 0, face.hat ?? '', mood].join()
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  const cv = document.createElement('canvas')
  cv.width = CELLS * 2 * FINE
  cv.height = CELLS * 2
  const c = cv.getContext('2d')
  let url = ''
  if (c) {
    const fast = mood === 'laugh' || mood === 'cheer'
    const bobs = mood === 'wow' ? BOB.slow.map(() => 0) : fast ? BOB.fast : BOB.slow
    for (let f = 0; f < FINE; f++) {
      const dy = bobs[f] * 2
      const falling = bobs[f] > bobs[(f + FINE - 1) % FINE]
      // 표정은 예전 여섯 컷 박자 그대로, 눈 깜빡임만 짧게 (한 컷)
      const pose = f === 10 && mood === 'idle' ? 0 : f >> 1
      faceCells(face, mood, pose, { hat: face.hat && falling ? -1 : 0 }).forEach((row, y) =>
        row.forEach((col, x) => {
          if (!col) return
          c.fillStyle = col
          c.fillRect((f * CELLS + x) * 2, y * 2 + dy, 2, Math.min(2, CELLS * 2 - y * 2 - dy))
        }),
      )
    }
    url = cv.toDataURL()
  }
  cache.set(key, url)
  return url
}

/** 채팅 줄 앞 픽셀 프로필. 바탕 없이 캐릭터만, 표정은 친 말에서 (emote.ts) */
export function FaceSprite({ face, text = '', bot, mood = moodOf(text, bot), fine }: { face: Face; text?: string; bot?: boolean; mood?: Mood; fine?: boolean }) {
  return <span aria-hidden className={cn(fine ? `fx-face fx-face-${mood}` : `hype-face hype-face-${mood}`)} style={{ backgroundImage: `url(${fine ? fineStripOf(face, mood) : stripOf(face, mood)})` }} />
}
