import { readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { SCENES, SCENE_BACK, SCENE_DONE, SCENE_PERFECT, SCENE_REST, SCENE_STAGEUP, SCENE_TIDY, sceneTurn } from './SceneArt'

/* 빈 화면, 끝 화면 그림 (12/25): 목록(SCENES)과 파일(public/img/ui)이 어긋나면 그림 자리가 비거나, 넣은 그림이 안 쓰인다 */
const dir = path.resolve(__dirname, '../../public/img/ui')
const files = readdirSync(dir).filter((f) => f.endsWith('.webp')).map((f) => f.replace(/\.webp$/, ''))

describe('빈 화면, 끝 화면 그림', () => {
  it('목록의 그림은 모두 파일이 있고, 파일은 모두 목록에 있다', () => {
    expect(SCENES.filter((n) => !files.includes(n)), '그림 파일이 없다').toEqual([])
    expect(files.filter((f) => !(SCENES as readonly string[]).includes(f)), 'SCENES 에 더한다').toEqual([])
    expect(new Set(SCENES).size).toBe(SCENES.length)
  })
  it('번갈아 쓰는 묶음은 서로 겹치지 않는다', () => {
    const all = [SCENE_DONE, SCENE_PERFECT, SCENE_STAGEUP, SCENE_TIDY, SCENE_REST, SCENE_BACK].flat()
    expect(new Set(all).size).toBe(all.length)
  })
  it('차례: 한 장이면 늘 그 장, 저장소가 없으면 첫 장부터', () => {
    expect(sceneTurn('done', 1)).toBe(0)
    expect(sceneTurn(SCENE_DONE.join('|'), SCENE_DONE.length)).toBe(0)
  })
})
