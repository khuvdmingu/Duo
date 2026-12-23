import { describe, expect, it } from 'vitest'
import { earnRarity, startRarity } from './Pack'
import { PACK_GROUND, PACK_SCENE, STICKER_KINDS, dotLum, stickerOf, type PackSeason } from './packArt'
import type { Word } from '@/data/types'

/* 카드 팩 수준 맞히기 (12/19): 반짝이는 운이 아니라 맞혀서 */
describe('카드 팩 수준 맞히기', () => {
  it('팩을 열 때는 모두 보통 카드', () => {
    const ws = [{ id: 'a' }, { id: 'b' }] as Word[]
    expect(startRarity(ws)).toEqual({ a: 'plain', b: 'plain' })
  })
  it('정확히 맞히면 반짝이, C1 을 맞히면 황금, 틀리거나 넘기면 보통', () => {
    expect(earnRarity('B2', 'B2')).toBe('shine')
    expect(earnRarity('C1', 'C1')).toBe('gold')
    expect(earnRarity('B1', 'B2')).toBe('plain')
    expect(earnRarity(null, 'B2')).toBe('plain')
    expect(earnRarity('B2', null)).toBe('plain')
  })
})

describe('팩 그림 (12/23)', () => {
  it('철마다 풍경이 다르고, 점 밝기는 0~1, 하늘보다 땅이 밝다', () => {
    const seen = new Set<string>()
    for (const s of Object.keys(PACK_SCENE) as PackSeason[])
      for (const [W, H] of [[60, 62], [48, 30], [54, 76]]) {
        const v: number[] = []
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) v.push(dotLum(s, x, y, W, H))
        expect(v.every((n) => Number.isFinite(n) && n >= 0 && n <= 1), s).toBe(true)
        const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
        // 낮은 판은 나무 꼭대기가 잘려 하늘이 없다. 높은 판에서만 견준다
        if (H > 60) expect(mean(v.slice(0, W * PACK_GROUND)), s).toBeGreaterThan(mean(v.slice(-W * 4)))
        seen.add(v.map((n) => n.toFixed(1)).join())
      }
    expect(seen.size).toBe(12)
  })
  it('같은 단어는 늘 같은 친구 스티커이고, 친구가 골고루 나온다', () => {
    expect(stickerOf('abandon')).toBe(stickerOf('abandon'))
    const got = new Set(Array.from({ length: 400 }, (_, i) => stickerOf(`word-${i}`)))
    expect(got.size).toBe(STICKER_KINDS.length)
  })
})
