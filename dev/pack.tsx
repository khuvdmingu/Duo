// 단어 팩 미리보기 (12/23): npm run dev 뒤 /dev/pack.html
//   ?view=open (봉투) · guess (수준 맞히기) · all (철마다 봉투)   ?season=spring|summer|autumn|winter   ?light=1 밝은 화면
import { createRoot } from 'react-dom/client'
import '@/index.css'
import type { Level, Word } from '@/data/types'
import { PackLevelGuess, PackOpen, startRarity } from '@/fun/Pack'
import { PACK_SCENE, STICKER_KINDS, type PackSeason } from '@/fun/packArt'
import { PackSticker } from '@/fun/PackScene'

const q = new URLSearchParams(location.search)
const season = (q.get('season') as PackSeason) ?? undefined
if (q.get('light')) document.documentElement.dataset.theme = 'light'
const words = ['reluctant', 'harvest', 'negotiate', 'glimpse', 'sturdy', 'commute', 'fragile', 'scarce', 'linger', 'vivid'].map((lemma, i) => ({ id: `w${i}${lemma}`, lemma, level: (['B2', 'B1', 'C1', 'B2', 'C1'] as Level[])[i % 5], tags: [] }) as unknown as Word)
const frame = 'relative flex h-dvh w-full flex-col bg-background text-foreground'
const view = q.get('view') ?? 'open'

createRoot(document.getElementById('root')!).render(
  view === 'guess' ? (
    <div className={frame}>
      <PackLevelGuess word={words[Number(q.get('n') ?? 0)]} index={1} count={10} season={season} onDone={() => location.reload()} />
    </div>
  ) : view === 'all' ? (
    <div className="fixed inset-0 overflow-auto bg-background text-foreground">
      <div className="grid grid-cols-4">
        {(Object.keys(PACK_SCENE) as PackSeason[]).map((s) => (
          <div key={s} className="flex h-150 flex-col">
            <PackOpen words={words} rarity={startRarity(words)} season={s} onDone={() => {}} />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap bg-[#1B1E25]">
        {STICKER_KINDS.map((k, i) => (
          <PackSticker key={k} kind={k} pose={i} tilt={i % 2 ? 9 : -9} cell={4.4} dots className="h-44 w-28" />
        ))}
      </div>
    </div>
  ) : (
    <div className={frame}>
      <PackOpen words={words} rarity={startRarity(words)} season={season} onDone={() => location.reload()} />
    </div>
  ),
)
