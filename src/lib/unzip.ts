/*
 * zip 풀기 (12/9, 「내 음악」에 압축 파일을 그대로 넣기). 따로 받는 라이브러리 없이:
 * - 저장(무압축, method 0)은 그대로 잘라 쓰고, deflate(method 8)는 브라우저의 DecompressionStream('deflate-raw') 로 푼다
 * - 파일 이름은 UTF-8 표시(flag 11)가 있으면 UTF-8, 없으면 한국어 윈도우가 쓰는 EUC-KR(CP949)로 읽는다
 * - 폴더·숨은 파일(__MACOSX, .으로 시작)은 건너뛰고, 파일 이름에서 폴더 경로는 뺀다
 * zip64(4GB 넘는 묶음)·암호 걸린 zip 은 다루지 않는다
 */
export interface ZipEntry {
  name: string
  size: number
  read: () => Promise<Uint8Array>
}

const u16 = (d: DataView, o: number) => d.getUint16(o, true)
const u32 = (d: DataView, o: number) => d.getUint32(o, true)

function decodeName(bytes: Uint8Array, utf8: boolean): string {
  if (utf8 || bytes.every((b) => b < 0x80)) return new TextDecoder('utf-8').decode(bytes)
  try {
    return new TextDecoder('euc-kr').decode(bytes)
  } catch {
    return new TextDecoder('utf-8').decode(bytes)
  }
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw')
  const out = new Response(new Blob([data as BlobPart]).stream().pipeThrough(ds))
  return new Uint8Array(await out.arrayBuffer())
}

const bytesOf = async (f: Blob, from: number, to: number) => new Uint8Array(await f.slice(from, to).arrayBuffer())
const viewOf = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength)

/**
 * zip 안의 파일 목록. 실제 내용은 read() 로 하나씩 꺼낸다.
 * zip 을 통째로 읽지 않고 끝의 목록과 꺼낼 파일 자리만 읽는다 (12/28 Duet D1: 음악 묶음 수백 MB 가 메모리에 두 벌 올라갔다)
 */
export async function listZip(f: Blob): Promise<ZipEntry[]> {
  // 끝에서 「중앙 목록 끝」(EOCD) 표시 찾기 (뒤에 붙는 설명은 최대 65535바이트)
  const tail = await bytesOf(f, Math.max(0, f.size - 22 - 65535), f.size)
  const t = viewOf(tail)
  let eocd = -1
  for (let i = tail.length - 22; i >= 0; i--) {
    if (u32(t, i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('zip이 아니에요')
  const count = u16(t, eocd + 10)
  const at = u32(t, eocd + 16)
  const all = await bytesOf(f, at, at + u32(t, eocd + 12))
  const d = viewOf(all)
  let p = 0
  const out: ZipEntry[] = []
  for (let k = 0; k < count; k++) {
    if (p + 46 > all.length || u32(d, p) !== 0x02014b50) break
    const flags = u16(d, p + 8)
    const method = u16(d, p + 10)
    const comp = u32(d, p + 20)
    const size = u32(d, p + 24)
    const nLen = u16(d, p + 28)
    const xLen = u16(d, p + 30)
    const cLen = u16(d, p + 32)
    const local = u32(d, p + 42)
    const full = decodeName(all.subarray(p + 46, p + 46 + nLen), (flags & 0x800) !== 0)
    p += 46 + nLen + xLen + cLen
    const base = full.split(/[\\/]/).pop() ?? ''
    if (!base || full.endsWith('/') || full.includes('__MACOSX') || base.startsWith('.')) continue
    if (flags & 0x1) continue // 암호 걸린 파일
    out.push({
      name: base,
      size,
      read: async () => {
        const head = await bytesOf(f, local, local + 30)
        if (head.length < 30 || u32(viewOf(head), 0) !== 0x04034b50) throw new Error('zip이 깨졌어요')
        const start = local + 30 + u16(viewOf(head), 26) + u16(viewOf(head), 28)
        const raw = await bytesOf(f, start, start + comp)
        if (raw.length !== comp) throw new Error('zip이 깨졌어요')
        if (method === 0) return raw
        if (method === 8) return inflateRaw(raw)
        throw new Error(`못 푸는 압축 방식(${method})`)
      },
    })
  }
  return out
}

export const isZip = (f: File) => /\.zip$/i.test(f.name) || f.type === 'application/zip' || f.type === 'application/x-zip-compressed'
