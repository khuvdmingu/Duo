// 듣기 위젯의 픽셀 친구(Clawd·버섯이) 장면: 헤드폰을 쓰고 박자에 맞춰 까딱이며 음표가 떠오른다.
// 칸 모양은 앱과 같은 src/components/clawd.ts 를 그대로 불러 쓴다 (Node 의 TypeScript 타입 벗기기).
//   node scripts/widget-pixel-listen.mjs  → 표준 출력에 장면 JSON
// scripts/widget-kiwi-frames.py listen 이 불러서 PNG 로 그린다.
import { clawdCells } from '../src/components/clawd.ts'

const N = 24 // 110ms × 24 = 2.6초에 한 바퀴, 6장마다 한 박
const out = {}
for (const variant of ['clawd', 'mushroom']) {
  const frames = []
  for (let k = 0; k < N; k++) {
    const beat = k % 6
    const pose = {
      // 박마다 앞발 까딱 (버섯이는 앞다리)
      legs: beat < 2 ? [0, 0, 0, 1] : [0, 0, 0, 0],
      // 가운데쯤 눈웃음, 끝에 한 번 깜빡
      eyes: k >= 8 && k < 16 ? 'happy' : 'open',
      blink: k === 21,
    }
    const body = clawdCells(pose, 1, variant)
    const phones = clawdCells({ ...pose, extra: 'headphones' }, 1, variant).slice(body.length)
    // 음표: 12장마다 한 번 앞쪽 위로 떠오른다
    const note = clawdCells({ ...pose, extra: 'note', extraT: (k % 12) / 12 }, 1, variant).slice(body.length)
    frames.push({
      cells: [...body, ...phones, ...note],
      // 박에 살짝 눌리고, 몸은 느리게 좌우로 기운다
      sy: beat === 0 ? 0.94 : 1,
      lean: Math.round(Math.sin((k / N) * 2 * Math.PI) * 0.8 * 4) / 4,
      lift: beat === 3 ? 0.02 : 0,
      rows: 10,
    })
  }
  out[variant] = frames
}
process.stdout.write(JSON.stringify(out))
