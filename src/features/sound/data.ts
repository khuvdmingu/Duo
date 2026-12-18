import raw from './soundData.json'
import { audioKey } from '@/speech/audioKey'

/*
 * 귀 훈련 자료 (12/13): 소리 짝(최소 대립쌍)·연음 덩어리·목소리. 내용은 soundData.json, 음성은 public/sound/<목소리>/<key>.ogg
 * 음성은 PC 에서 work/duo-assets/tts/gen-sound.mjs 로 만든다 (파일 이름 셈 soundKey 를 그쪽과 똑같이).
 */
export interface Voice {
  id: string
  label: string
  /** 1단계(미국 목소리 둘)에서 쓰는 목소리 */
  base?: boolean
}

export interface Contrast {
  key: string
  /** 짝의 첫 소리 이름 (pairs[i][0] 쪽) */
  a: string
  /** 둘째 소리 이름 (pairs[i][1] 쪽) */
  b: string
  tip: string
  pairs: [string, string][]
}

export interface Pattern {
  key: string
  label: string
  tip: string
}

export interface Chunk {
  id: string
  /** 패턴 key */
  p: string
  /** 원래 단어 (받아쓸 때 이렇게 쓴다) */
  chunk: string
  sentence: string
  /** 들리는 모양 (한글) */
  sounds: string
  /** 헷갈리는 조각 둘 */
  decoys: string[]
}

interface RadioLink {
  contrasts?: string[]
  chunks?: boolean
}

const data = raw as unknown as {
  voices: Voice[]
  chunkVoices: string[]
  contrasts: Contrast[]
  patterns: Pattern[]
  chunks: Chunk[]
  radio: Record<string, RadioLink>
}

export const VOICES = data.voices
export const CHUNK_VOICES = data.chunkVoices
export const CONTRASTS = data.contrasts
export const PATTERNS = data.patterns
export const CHUNKS = data.chunks
export const contrastOf = (key: string) => CONTRASTS.find((c) => c.key === key)
export const patternOf = (key: string) => PATTERNS.find((p) => p.key === key)
export const voiceLabel = (id: string) => VOICES.find((v) => v.id === id)?.label ?? id

/** 짝 이름 「r / l」 */
export const contrastName = (c: Contrast) => `${c.a} / ${c.b}`

/** 음성 종류: p 짝 단어, n 연음 문장(자연), c 덩어리(자연), s 덩어리 또박또박 */
export type SoundKind = 'p' | 'n' | 'c' | 's'
export const soundKey = (kind: SoundKind, text: string) => audioKey(`${kind}:${text}`)
export const soundUrl = (voice: string, kind: SoundKind, text: string) => `${import.meta.env.BASE_URL}sound/${voice}/${soundKey(kind, text)}.ogg`

/** 이 단어가 든 짝 (일반 학습 카드에 「소리 짝」을 이을 때) */
export function pairsOf(lemma: string): { contrast: Contrast; pair: [string, string] }[] {
  const w = lemma.toLowerCase()
  return CONTRASTS.flatMap((c) => c.pairs.filter((p) => p[0].toLowerCase() === w || p[1].toLowerCase() === w).map((pair) => ({ contrast: c, pair })))
}

/**
 * 라디오 발음 회차 → 귀 훈련 어디로: soundData.json 의 radio 칸 먼저, 없으면 회차 단어(plannedWords)가 든 짝,
 * 그것도 없으면 연음 (발음 회차인데 짝 단어가 없으면 연음 회차로 본다)
 */
export function radioTarget(ep: { id: string; words: string[]; plannedWords?: string[] }): SoundStart {
  const link = data.radio[ep.id]
  const words = [...new Set([...(ep.plannedWords ?? []), ...ep.words])]
  if (link?.chunks) return { kind: 'chunks', from: ep.id }
  // 두 단어가 다 회차에 나온 짝을 먼저 (pan 만 나오면 pan/pen 짝까지 끌려오지 않게)
  const has = new Set(words.map((w) => w.toLowerCase()))
  const full = CONTRASTS.filter((c) => c.pairs.some(([a, b]) => has.has(a.toLowerCase()) && has.has(b.toLowerCase()))).map((c) => c.key)
  const keys = link?.contrasts ?? (full.length ? full : [...new Set(words.flatMap((w) => pairsOf(w).map((x) => x.contrast.key)))])
  if (keys.length) return { kind: 'pairs', contrasts: keys, words, from: ep.id }
  return { kind: 'chunks', from: ep.id }
}

/** 귀 훈련을 어디서부터 여나 (라디오 「이 소리 연습하기」 등) */
export type SoundStart = { kind: 'pairs'; contrasts: string[]; words?: string[]; from?: string } | { kind: 'chunks'; patterns?: string[]; from?: string }

/**
 * 내 단어 중 이 짝의 어려운 소리가 든 단어 (「들리는 단어량」): 철자로 대강 가른다.
 * 철자로 가르기 힘든 모음 짝은 세지 않는다 (없음)
 */
export const SPELL: Partial<Record<string, RegExp>> = {
  rl: /[rl]/,
  fp: /f|ph/,
  vb: /v/,
  ths: /th/,
  thd: /th/,
  zj: /z|j|dge/,
  ssh: /sh|tion|sion/,
  ed: /ed$/,
}
