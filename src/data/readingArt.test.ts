import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { readingArt } from './readingArt'
import { READINGS } from './readings'

/* 지문 머리 그림 (12/25): 목록(readingArt.ts)과 파일(public/img/reading)이 어긋나면 그림 자리가 비거나, 넣은 그림이 안 나온다 */
const dir = path.resolve(__dirname, '../../public/img/reading')
const files = readdirSync(dir).filter((f) => f.endsWith('.webp')).map((f) => f.replace(/\.webp$/, ''))
const ids = READINGS.map((r) => r.id)

describe('지문 머리 그림', () => {
  it('목록에 있는 지문은 그림 파일이 있다', () => {
    expect(ids.filter((id) => readingArt(id) && !existsSync(path.join(dir, `${id}.webp`)))).toEqual([])
  })
  it('그림 파일은 모두 목록에 있고, 그 이름의 지문이 있다', () => {
    expect(files.filter((f) => !ids.includes(f)), '지문 id 와 파일 이름이 다르다').toEqual([])
    expect(files.filter((f) => !readingArt(f)), 'readingArt.ts 의 목록에 더한다').toEqual([])
  })
  it('후보가 두 장이던 두 편도 그림이 있다 (12/25 밤: 「시계 비교」와 「두 바다」)', () => {
    expect(readingArt('gps-relativity')).toBeTruthy()
    expect(readingArt('oxygen-poison')).toBeTruthy()
    expect(files.length).toBe(50)
  })
})
