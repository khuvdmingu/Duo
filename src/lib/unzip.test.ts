import { describe, expect, it } from 'vitest'
import { deflateRawSync } from 'node:zlib'
import { listZip } from './unzip'

/** 시험용 zip: [이름, 내용, 압축?] */
function zip(files: [string, Uint8Array, boolean][], comment = ''): Uint8Array {
  const parts: Buffer[] = []
  const dir: Buffer[] = []
  let at = 0
  for (const [name, data, deflate] of files) {
    const n = Buffer.from(name)
    const body = deflate ? deflateRawSync(data) : Buffer.from(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(n.length, 26)
    local.writeUInt16LE(4, 28) // 목록에는 없는 덧붙임 칸 (자리 계산은 이 머리말로 해야 한다)
    const c = Buffer.alloc(46)
    c.writeUInt32LE(0x02014b50, 0)
    c.writeUInt16LE(0x800, 8)
    c.writeUInt16LE(deflate ? 8 : 0, 10)
    c.writeUInt32LE(body.length, 20)
    c.writeUInt32LE(data.length, 24)
    c.writeUInt16LE(n.length, 28)
    c.writeUInt32LE(at, 42)
    parts.push(local, n, Buffer.alloc(4), body)
    dir.push(c, n)
    at += 30 + n.length + 4 + body.length
  }
  const d = Buffer.concat(dir)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(d.length, 12)
  end.writeUInt32LE(at, 16)
  end.writeUInt16LE(comment.length, 20)
  return Buffer.concat([...parts, d, end, Buffer.from(comment)])
}

/** 읽은 바이트를 세는 파일 */
class Counted extends Blob {
  read = 0
  slice(a = 0, b = this.size, type?: string) {
    this.read += Math.max(0, Math.min(b, this.size) - a)
    return super.slice(a, b, type)
  }
}

describe('zip 풀기', () => {
  const song = new Uint8Array(200_000).map((_, i) => (i * 7) % 251)
  it('그대로 넣은 것과 압축한 것을 꺼내고, 폴더와 숨은 파일은 뺀다', async () => {
    const z = await listZip(new Blob([zip([['모음/1 곡.mp3', song, true], ['b.mp3', song.slice(0, 10), false], ['__MACOSX/b.mp3', song, false], ['.숨김', song, false], ['모음/', new Uint8Array(), false]], '설명') as BlobPart]))
    expect(z.map((e) => [e.name, e.size])).toEqual([['1 곡.mp3', 200_000], ['b.mp3', 10]])
    expect(await z[0].read()).toEqual(song)
    expect(await z[1].read()).toEqual(song.slice(0, 10))
  })
  it('목록을 볼 때와 한 곡을 꺼낼 때 나머지 곡은 읽지 않는다 (Duet D1)', async () => {
    const f = new Counted([zip(Array.from({ length: 10 }, (_, i) => [`${i}.mp3`, song, false] as [string, Uint8Array, boolean])) as BlobPart])
    const z = await listZip(f)
    expect(f.read).toBeLessThan(70_000)
    f.read = 0
    expect(await z[7].read()).toEqual(song)
    expect(f.read).toBe(song.length + 30)
  })
  it('zip 이 아니거나 잘린 파일은 알린다', async () => {
    await expect(listZip(new Blob(['그냥 글']))).rejects.toThrow('zip이 아니에요')
    await expect(listZip(new Blob([]))).rejects.toThrow('zip이 아니에요')
  })
})
