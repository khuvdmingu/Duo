// 주접 채팅 픽셀 프로필 표 (12/22): src/fun/emote.ts 를 그대로 돌려 색 칸을 JSON 으로 낸다. 줄마다 캐릭터나 소품, 칸마다 표정.
//   node --experimental-transform-types --no-warnings scripts/face-sheet.mjs > faces.json
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
const E = await import(pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/fun/emote.ts')).href)
const rows = []
for (const kind of E.KIND_KEYS) rows.push({ name: kind, cells: E.MOODS.map((m) => E.faceCells({ kind }, m, 1)) })
rows.push({ name: 'hats', cells: E.HAT_KEYS.map((hat, i) => E.faceCells({ kind: ['cat', 'bear', 'boy', 'bob', 'tofu'][i % 5], hat }, 'idle', 0)) })
const T = ['INTJ', 'INTP', 'ENTJ', 'ENTP', 'INFJ', 'INFP', 'ENFJ', 'ENFP', 'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ', 'ISTP', 'ISFP', 'ESTP', 'ESFP']
rows.push({ name: 'mbti', cells: T.map((text) => E.faceCells(E.faceFor('mbti', { nick: text, tag: { text, color: '' } }), 'idle', 0)) })
console.log(JSON.stringify(rows))
