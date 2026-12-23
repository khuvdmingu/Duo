/*
 * 시안 (12/23): 아직 고르지 않은 친구를 여기에 적는다. 앱은 이 폴더를 읽지 않으므로 용량이 늘지 않는다.
 *   DRAFT=1 node scripts/charkit.mjs board <나올.png> <이름>
 * 고른 친구는 friends/ 로 옮기고 여기서 지운다. 12/23 우리 동네 친구 열둘은 모두 friends/region.ts 로 옮겼다
 */
import type { FriendDef } from '../friend'

export const DRAFTS: Record<string, FriendDef> = {}
