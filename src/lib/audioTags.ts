/*
 * 음악 파일 태그 읽기 (12/8): ogg(opus·vorbis) 안의 제목·묶음·곡 번호
 * - scripts/music-split.mjs 가 자른 곡에는 title·album·TRACKNUMBER 와 DUO_LUFS(맞춘 소리 크기)가 들어 있다
 * - 파일 앞부분만 본다. 못 읽으면 빈 값 (mp3·m4a 는 파일 이름을 그대로 쓴다)
 */
export type AudioTags = { title?: string; album?: string; track?: number; lufs?: number }

const MAGIC = [
  [0x4f, 0x70, 0x75, 0x73, 0x54, 0x61, 0x67, 0x73], // OpusTags
  [0x03, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73], // \x03vorbis (주석 묶음)
]

function find(b: Uint8Array, magic: number[]): number {
  outer: for (let i = 0; i + magic.length <= b.length; i++) {
    for (let k = 0; k < magic.length; k++) if (b[i + k] !== magic[k]) continue outer
    return i + magic.length
  }
  return -1
}

export function readAudioTags(buf: ArrayBuffer): AudioTags {
  try {
    const b = new Uint8Array(buf, 0, Math.min(buf.byteLength, 64 * 1024))
    let p = -1
    for (const m of MAGIC) if ((p = find(b, m)) >= 0) break
    if (p < 0) return {}
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
    const u32 = () => {
      if (p + 4 > b.length) throw new Error('end')
      const n = v.getUint32(p, true)
      p += 4
      return n
    }
    p += u32() // 만든 프로그램 이름
    const n = u32()
    if (n > 200) return {}
    const dec = new TextDecoder('utf-8')
    const tags: Record<string, string> = {}
    for (let i = 0; i < n; i++) {
      const len = u32()
      if (p + len > b.length) break
      const s = dec.decode(b.subarray(p, p + len))
      p += len
      const eq = s.indexOf('=')
      if (eq > 0) tags[s.slice(0, eq).toUpperCase()] ??= s.slice(eq + 1).trim()
    }
    const track = parseInt(tags.TRACKNUMBER ?? tags.TRACK ?? '', 10)
    const lufs = Number(tags.DUO_LUFS)
    return {
      title: tags.TITLE || undefined,
      album: tags.ALBUM || undefined,
      track: Number.isFinite(track) && track > 0 ? track : undefined,
      lufs: tags.DUO_LUFS && Number.isFinite(lufs) ? lufs : undefined,
    }
  } catch {
    return {}
  }
}
