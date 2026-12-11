/**
 * 지문 머리 그림 (12/12): public/img/reading/<지문 id>.webp (640×480, 단어 그림과 같은 밤 팔레트)
 * 원본·장면은 work/duo-assets/reading-2026-12-12 (scenes.tsv). 새 지문에 그림을 그리면 여기 id 를 더한다.
 */
const IDS = new Set<string>([
  'octopus-hearts', 'wombat-cubes', 'venus-day', 'cleopatra-moon', 'crow-faces', 'sharks-trees', 'honey-forever', 'banana-berry',
  'tardigrade-space', 'dolphin-sleep', 'mars-sunset', 'space-taller', 'baby-bones', 'lightning-heat', 'viking-horns', 'emu-war',
  'ok-origin', 'nice-silly', 'microwave-candy', 'bubble-wrap', 'otter-hands', 'arctic-tern-trip', 'axolotl-regrow', 'bee-waggle-dance',
  'forest-fungus-network', 'neptune-by-math', 'moon-moving-away', 'penicillin-dish', 'velcro-burrs', 'napoleon-height', 'great-wall-space',
  'goldfish-memory', 'ostrich-sand', 'lightning-twice', 'einstein-math', 'elephant-feet-listen', 'mars-sol-clock', 'glass-frog-blood',
  'jupiter-red-spot', 'mariana-everest',
])

/** 그림이 있으면 주소, 없으면 undefined */
export const readingArt = (id: string): string | undefined => (IDS.has(id) ? `${import.meta.env.BASE_URL}img/reading/${id}.webp` : undefined)
