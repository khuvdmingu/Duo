// 화분이 시안 (12/8): src/components/plant.ts 의 칸을 그대로 JSON 으로 → python 이 PNG 로
//   node scripts/plant-preview.mjs > cells.json
import { PLANT_STAGE_NAME, plantCells } from '../src/components/plant.ts'

const rows = []
PLANT_STAGE_NAME.forEach((name, s) => rows.push({ name, cells: plantCells(s, 'ok', s === 0 ? 'sleep' : s >= 6 ? 'grin' : 'smile') }))
rows.push({ name: '목마름 (2~3일)', cells: plantCells(5, 'thirsty', 'worried') })
rows.push({ name: '시듦 (4~6일)', cells: plantCells(6, 'wilting', 'sad') })
rows.push({ name: '되찾기 (×3)', cells: plantCells(4, 'ok', 'fired'), ghost: plantCells(6, 'ok', 'smile') })
process.stdout.write(JSON.stringify(rows))
