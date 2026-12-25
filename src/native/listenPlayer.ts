import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'

/*
 * 듣기 모드 재생 서비스 (안드로이드, 12/7): 화면을 꺼도 읽는다 (ListenService.java · ListenPlayerPlugin.java).
 * 웹은 단어마다 읽을 차례(steps)를 만들어 넘기고, 서비스가 보내는 상태로 화면을 맞춘다.
 */
export interface ListenStep {
  t: 'say' | 'pause'
  lang?: 'en' | 'ko'
  text?: string
  /** 빠르기 배율 (두 번째로 읽는 단어 0.85) */
  rel?: number
  /** 받아 둔 음성 파일 경로 → 없으면 url → 둘 다 안 되면 폰 음성 */
  path?: string
  url?: string
  /** 화면 표시: word · ko · ex · blank(빈칸 퀴즈) */
  mark?: 'word' | 'ko' | 'ex' | 'blank'
  ms?: number
}
export interface ListenItem {
  id: string
  lemma: string
  ko: string
  /** 어림 시간 (초): 위젯의 남은 분 */
  est: number
  steps: ListenStep[]
}
export interface PlayerState {
  session: string
  index: number
  total: number
  playing: boolean
  ended: boolean
  mark: string
  alive: boolean
}

interface ListenPlayerPlugin {
  start(o: { session: string; items: ListenItem[]; index: number; bgm: { volume: number; tracks: string[]; steady?: boolean } }): Promise<PlayerState>
  /** 12/12: 읽지 않고 파일로만 넘겨 둔다 — 위젯 ▶ 가 앱을 열지 않고 이 판을 바로 읽는다 (ListenService.ACT_PLAY_READY) */
  prepare(o: { session: string; items: ListenItem[]; index: number; bgm: { volume: number; tracks: string[]; steady?: boolean } }): Promise<void>
  pause(): Promise<void>
  resume(): Promise<void>
  /** session: 이 판일 때만 옮긴다. 서비스가 끝나 있으면 적어 둔 자리만 고친다 */
  seek(o: { index: number; session: string }): Promise<void>
  stop(): Promise<void>
  state(): Promise<PlayerState>
  addListener(e: 'state', f: (s: PlayerState) => void): Promise<PluginListenerHandle>
}
const Player = registerPlugin<ListenPlayerPlugin>('ListenPlayer')

/** 이 기기에서 재생 서비스를 쓰나 (안드로이드 앱) */
export const nativeListen = () => Capacitor.getPlatform() === 'android'

export async function playerState(): Promise<PlayerState | null> {
  if (!nativeListen()) return null
  try {
    return await Player.state()
  } catch {
    return null
  }
}

export const playerStart = (o: Parameters<ListenPlayerPlugin['start']>[0]) => Player.start(o)
export const playerPrepare = (o: Parameters<ListenPlayerPlugin['prepare']>[0]) => Player.prepare(o)
export const playerPause = () => Player.pause().catch(() => {})
export const playerResume = () => Player.resume().catch(() => {})
export const playerSeek = (index: number, session: string) => Player.seek({ index, session }).catch(() => {})
export const playerStop = () => Player.stop().catch(() => {})
export const onPlayerState = (f: (s: PlayerState) => void) => Player.addListener('state', f)
