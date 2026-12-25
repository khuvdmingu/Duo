/**
 * 지문 머리 그림 (12/12): public/img/reading/<지문 id>.webp (640×480, 단어 그림과 같은 밤 팔레트)
 * 원본·장면은 work/duo-assets/reading-2026-12-12 (scenes.tsv). 새 지문에 그림을 그리면 여기 id 를 더한다.
 * 12/25: 새 지문 열 편 가운데 후보가 한 장인 여덟 편을 넣었다 (원본은 work/duo-assets/reading-2026-12-25).
 * 후보가 두 장이던 gps-relativity 는 「시계 비교」(cells/gps-relativity.webp), oxygen-poison 은 「두 바다」(cells/oxygen-poison-b.webp)를 넣었다
 * (12/25 밤, 질문지의 추천대로). 이로써 지문 50편 모두 그림이 있다. 파일과 이 목록이 어긋나면 readingArt.test.ts 가 잡는다.
 */
const IDS = new Set<string>([
  'octopus-hearts', 'wombat-cubes', 'venus-day', 'cleopatra-moon', 'crow-faces', 'sharks-trees', 'honey-forever', 'banana-berry',
  'tardigrade-space', 'dolphin-sleep', 'mars-sunset', 'space-taller', 'baby-bones', 'lightning-heat', 'viking-horns', 'emu-war',
  'ok-origin', 'nice-silly', 'microwave-candy', 'bubble-wrap', 'otter-hands', 'arctic-tern-trip', 'axolotl-regrow', 'bee-waggle-dance',
  'forest-fungus-network', 'neptune-by-math', 'moon-moving-away', 'penicillin-dish', 'velcro-burrs', 'napoleon-height', 'great-wall-space',
  'goldfish-memory', 'ostrich-sand', 'lightning-twice', 'einstein-math', 'elephant-feet-listen', 'mars-sol-clock', 'glass-frog-blood',
  'jupiter-red-spot', 'mariana-everest',
  'antikythera-gears', 'voyager-far', 'jellyfish-rewind', 'swift-ten-months', 'onion-tears', 'war-38-minutes', 'year-without-summer', 'cholera-pump-map',
  'gps-relativity', 'oxygen-poison',
])

/** 그림이 있으면 주소, 없으면 undefined */
export const readingArt = (id: string): string | undefined => (IDS.has(id) ? `${import.meta.env.BASE_URL}img/reading/${id}.webp` : undefined)
