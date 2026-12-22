import { useEffect, useRef } from 'react'
import { clawdMovePose, drawClawd, type ClawdOutfit } from '@/components/clawd'
import type { ClawdSkin } from '@/components/clawdLooks'
import { PLANT_H, PLANT_W, drawPlant, plantCells, type PlantLook, type PlantStage } from '@/components/plant'
import type { PlantDeco } from '@/components/plantMore'
import { TREE_H, TREE_W, drawTree } from '@/components/stageTree'
import { cn } from '@/lib/utils'

/*
 * 꾸미기 버튼 (12/22): 글자만 있던 버튼에 「고르면 이렇게 보여요」 그림을 얹는다.
 * 무대와 같은 그리기 코드로 한 번만 그린다 (움직임 없음). 지금 차림에 그 버튼 하나만 바꿔 입힌 모습이다
 */

/** 그림을 얹은 버튼. row = 넓은 버튼(두 칸짜리)은 그림을 글 왼쪽에 */
export function LookChip({ on, onClick, label, row, children }: { on: boolean; onClick: () => void; label: string; row?: boolean; children?: React.ReactNode }) {
  return (
    <button
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'flex min-h-11 items-center justify-center rounded-md border px-0.5 py-1.5 text-cap leading-tight font-semibold text-balance',
        row ? 'gap-2' : 'flex-col justify-end gap-1',
        on ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground',
      )}
    >
      {children}
      <span>{label}</span>
    </button>
  )
}

/** 폰 화면 점에 맞춰 또렷하게 그리는 작은 판 (key 가 바뀔 때만 다시) */
function Pixels({ w, h, id, draw }: { w: number; h: number; id: string; draw: (c: CanvasRenderingContext2D, W: number, H: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const fn = useRef(draw)
  fn.current = draw
  useEffect(() => {
    const cv = ref.current
    const c = cv?.getContext('2d')
    if (!cv || !c) return
    const d = Math.max(2, Math.min(3, window.devicePixelRatio || 1))
    cv.width = Math.round(w * d)
    cv.height = Math.round(h * d)
    fn.current(c, cv.width, cv.height)
  }, [w, h, id])
  return <canvas ref={ref} aria-hidden style={{ width: w, height: h }} className="shrink-0" />
}

/** 클라드: 옷 하나 · 색 하나 · 입체 */
export function ClawdPreview({ outfit, skin, depth, tall }: { outfit?: ClawdOutfit; skin?: ClawdSkin; depth?: boolean; tall?: boolean }) {
  return (
    <Pixels
      w={60}
      h={tall ? 44 : 32}
      id={`${outfit}|${skin}|${depth}`}
      draw={(c, W, H) => {
        // 가로 18칸 (입체면 옆면 두 칸 더). 옷 고르기(tall)는 가장 높은 모자(7줄)까지 들어가게
        const p = Math.max(1, Math.floor(Math.min(W / (depth ? 20 : 18), H / (tall ? 17 : 10))))
        drawClawd(c, W / 2 + (depth ? p : 0), H, p, { outfit, skin, depth: depth ? 2 : undefined })
      }}
    />
  )
}

/** 움직임 그림: 스케이트 타는 한 장면을 촘촘하게 · 단순하게 */
export function MovePreview({ fine, skin }: { fine: boolean; skin?: ClawdSkin }) {
  return (
    <Pixels
      w={64}
      h={56}
      id={`${fine}|${skin}`}
      draw={(c, W, H) => {
        const p = Math.max(2, Math.floor(Math.min(W / 21, H / 18)))
        const r = clawdMovePose('skate', fine ? 1.3 : 0.5, 0, fine)
        drawClawd(c, W / 2 - (fine ? 2.5 * p : 0), H - p, p, { ...r.pose, skin }, 1)
      }}
    />
  )
}

/** 홈 구석의 연말 트리와 클라드 (tree 가 없으면 클라드만 있는 빈 무대) */
export function TreePreview({ tree, year }: { tree?: boolean; year?: number }) {
  return (
    <Pixels
      w={64}
      h={56}
      id={`${tree}|${year}`}
      draw={(c, W, H) => {
        const p = Math.max(1, Math.floor(Math.min(W / (TREE_W + 11), H / TREE_H)))
        drawClawd(c, p * 8, H, p, { look: 1, lookUp: tree, armF: tree ? 1 : 0 })
        if (tree) drawTree(c, W - (TREE_W / 2) * p, H, p, { hung: 10, flash: 0, pop: 0, full: 0 }, 0, year)
      }}
    />
  )
}

/** 화분이를 어디까지 보일지: 나무 통째 · 새싹 화분만 · 나무 아래쪽 · 나무 꼭대기 쪽. [높이(px), 보일 줄, 보일 칸 너비, 가운데 칸] */
export type PlantCrop = 'whole' | 'pot' | 'low' | 'top'
const CROP: Record<PlantCrop, [number, number, number, number]> = { whole: [60, 30, 24, 12], pot: [38, 12, 19, 13], low: [38, 14, 24, 12], top: [38, 12, 20, 12.5] }
const LOW: ReadonlySet<PlantDeco> = new Set<PlantDeco>(['ribbon', 'tag', 'glasses', 'snail', 'mushrooms', 'gifts', 'candycane', 'scarf'])
const HIGH: ReadonlySet<PlantDeco> = new Set<PlantDeco>(['star', 'santa', 'bird'])

/** 장식 하나만 골랐으면 그 장식이 있는 쪽만 크게 (꼭대기에 다는 것은 잎이 덜 찬 나무에, 눈은 걷고) */
export function DecoPreview({ look, deco }: { look: PlantLook; deco: PlantDeco[] }) {
  const one = deco.length === 1 ? deco[0] : undefined
  if (one && HIGH.has(one)) return <PlantPreview look={{ ...look, season: 'none', deco }} stage={5} crop="top" />
  return <PlantPreview look={{ ...look, deco }} crop={one && LOW.has(one) ? 'low' : 'whole'} />
}

export function PlantPreview({ look, stage = 7, crop = 'whole' }: { look: PlantLook; stage?: PlantStage; crop?: PlantCrop }) {
  const [h, rows, cols, mid] = CROP[crop]
  return (
    <Pixels
      w={60}
      h={h}
      id={`${crop}|${stage}|${JSON.stringify(look)}`}
      draw={(c, W, H) => {
        const cells = plantCells(stage, 'ok', 'smile', false, look)
        const top = cells.reduce((m, p) => Math.min(m, p.y), PLANT_H)
        // 맨 아랫줄(29)은 비어 있다. 보일 줄 = y0 부터 n 줄
        const n = Math.min(rows, PLANT_H - 1 - top)
        const y0 = crop === 'top' ? top : PLANT_H - 1 - n
        const cell = Math.max(1, Math.floor(Math.min(W / cols, H / n)))
        const seen = cells.filter((p) => p.y >= y0 && p.y < y0 + n)
        drawPlant(c, seen, W / 2 + (PLANT_W / 2 - mid) * cell, crop === 'top' ? (PLANT_H - y0) * cell : H + cell, cell)
      }}
    />
  )
}
