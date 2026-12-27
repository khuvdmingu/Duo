import { describe, expect, it } from 'vitest'
import { placeReply } from '../components/actTalk'
import { clawdCells, type ClawdPose } from '../components/clawd'
import { FRIENDS, type FriendKind } from '../components/clawdFriends'
import { checkFriend } from './check'
import { DRAFTS } from './drafts'
import { GROUP_NAME, type FriendDef } from './friend'
import { key } from './keys'
import { Raster, apply, xf } from './raster'

/* 캐릭터 규격 시험 (12/23): 새 친구를 더하면 여기서 저절로 걸러진다. 규격은 docs/char-system.md */

describe('친구 규격', () => {
  it('모든 친구가 규격을 지킨다 (격자, 눈 대비, 자리표, 자세)', () => {
    const bad = (Object.keys(FRIENDS) as FriendKind[]).flatMap((k) => checkFriend(k, FRIENDS[k]).map((x) => `${k}: ${x}`))
    expect(bad).toEqual([])
  })
  it('시안도 같은 규격을 지킨다 (고르면 바로 옮길 수 있게)', () => {
    const bad = Object.entries(DRAFTS).flatMap(([k, d]) => checkFriend(k, d).map((x) => `${k}: ${x}`))
    expect(bad).toEqual([])
    for (const k of Object.keys(DRAFTS)) expect(FRIENDS, k).not.toHaveProperty(k)
  })
  it('이름이 겹치지 않고, 갈래가 있고, 대사는 짧고 가운뎃점이 없다', () => {
    const defs: FriendDef[] = Object.values(FRIENDS)
    expect(new Set(defs.map((d) => d.name)).size).toBe(defs.length)
    for (const d of defs) {
      expect(GROUP_NAME[d.group], d.name).toBeTruthy()
      for (const line of d.talk ?? []) {
        expect([...line].length, line).toBeLessThanOrEqual(18)
        expect(line).not.toContain('·')
      }
    }
  })
  it('우리 동네 친구는 사는 곳과 제 말이 있고, 옆 친구가 받아 주는 말도 짧다', () => {
    const local = (Object.values(FRIENDS) as FriendDef[]).filter((d) => d.group === 'region')
    expect(local.length).toBe(12)
    for (const d of local) {
      expect(d.place, d.name).toBeTruthy()
      expect(d.talk?.length ?? 0, d.name).toBeGreaterThanOrEqual(3)
      for (const line of [...placeReply(d.place!, false), ...placeReply(d.place!, true)]) {
        expect([...line].length, line).toBeLessThanOrEqual(18)
        expect(line).not.toContain('·')
      }
    }
    // 이름이 앱 글에 들어가도 다른 뜻으로 읽히지 않게 한 글자 이름은 쓰지 않는다 (밤이 기다려요, 배가 고파요)
    for (const d of Object.values(FRIENDS)) expect([...d.name].length, d.name).toBeGreaterThanOrEqual(2)
  })
  it('먼지 친구의 팔다리와 눈은 클라드와 같은 칸에 있다 (서기, 걷기, 팔 들기, 앉기, 입체, 표정)', () => {
    const poses: ClawdPose[] = [{}, { legs: [1, 0, 1, 0] }, { legs: [0, 1, 0, 1] }, { armF: 2 }, { armB: 3, armF: -1 }, { cheer: true }, { sit: true }, { depth: 3 }, { eyes: 'happy' }, { eyes: 'wide', look: 1 }, { blink: true }]
    const at = (k: { c: number; r: number; w: number; h: number }) => `${k.c},${k.r},${k.w},${k.h}`
    const dusty = (Object.keys(FRIENDS) as FriendKind[]).filter((k) => FRIENDS[k].group === 'dust')
    expect(dusty.length).toBeGreaterThan(0)
    for (const pose of poses) {
      // 클라드의 칸에서 몸통(3칸부터 열두 칸)만 뺀 나머지가 팔, 다리, 눈이다
      const limbs = clawdCells(pose).filter((k) => !(k.c === 3 && k.w === 12)).map(at)
      expect(limbs.length).toBeGreaterThanOrEqual(4)
      for (const kind of dusty) {
        const mine = new Set(clawdCells(pose, 1, kind).map(at))
        expect(limbs.filter((x) => !mine.has(x)), `${kind} ${JSON.stringify(pose)}`).toEqual([])
      }
    }
  })
  it('검사기가 틀린 그림을 잡아낸다 (눈이 어두운 몸 위, 땅에 안 닿음, 팔이 안 움직임)', () => {
    const broken: FriendDef = {
      name: '틀린 친구',
      group: 'basic',
      spots: { blush: [4, 12, 4, 2], tear: [5, 12, 4], hand: [0, 0], head: 0, eye: 2 },
      body: (_p, put) => {
        put(3, 0, 12, 7.3, '#2a2020')
        put(6, 2, 1, 2, '#1b1310', 1)
        put(11, 2, 1, 2, '#1b1310', 1)
      },
    }
    const said = checkFriend('broken', broken).join('\n')
    for (const word of ['땅', '반 칸', '대비', 'armF', '웃는 눈']) expect(said).toContain(word)
  })
})

describe('촘촘한 그림 도구', () => {
  it('key: 앞뒤로는 끝값에 머물고, 가운데는 이어진다', () => {
    const f = [[0, 0], [1, 10], [2, 4]] as const
    expect(key(-1, f)).toBe(0)
    expect(key(9, f)).toBe(4)
    expect(key(1, f)).toBeCloseTo(10)
    const mid = key(0.5, f)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(10)
  })
  it('xf: 옮기고 돌린 자리가 맞다 (시계 방향으로 90도 돌리면 앞이 아래로)', () => {
    const [x, y] = apply(xf(0, 0, 0, 3, 2), 1, 1)
    expect([x, y]).toEqual([4, 3])
    const [rx, ry] = apply(xf(90), 2, 0)
    expect(Math.abs(rx)).toBeLessThan(1e-6)
    expect(ry).toBeCloseTo(-2)
  })
  it('Raster: 기울여 찍어도 점은 반 칸 격자에 떨어지고, 왼쪽을 보면 거울이 된다', () => {
    const g = new Raster()
    g.rect(1, 1, 3, 2, '#ff0000', xf(30, 2, 2))
    const draw = (face: 1 | -1) => {
      const out: [number, number, number, number][] = []
      g.paint({ fillStyle: '', fillRect: (x: number, y: number, w: number, h: number) => void out.push([x, y, w, h]) } as unknown as CanvasRenderingContext2D, 100, 100, 4, face)
      return out
    }
    const right = draw(1)
    expect(right.length).toBeGreaterThan(3)
    for (const [x, y, w, h] of right) for (const n of [x, y, w, h]) expect(n % 2).toBe(0)
    expect(draw(-1).map(([x, y, w, h]) => [200 - x - w, y, w, h])).toEqual(right)
  })
})
