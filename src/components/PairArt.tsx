import type { ReactNode } from 'react'
import { pairArtUrl, type Pair } from '@/data/pairArt'
import { cn } from '@/lib/utils'

/**
 * 짝 그림 (12/26): 두 단어의 장면을 왼쪽과 오른쪽에 나란히 놓는다. 철자가 헷갈리는 짝(pairArt.ts)이 기본이고,
 * 뜻이 가까운 짝(nearArt.ts, 12/27)은 url 로 그 그림의 주소를 준다.
 * 그림에는 글자가 없어서 단어를 바로 아래에 쓴다. caption 을 주면 단어 대신 그것을 그린다 (맞음 표시, 뜻).
 * 폭은 화면을 따라 늘어난다 (px 로 고정하지 않는다: 큰 글자에서도 아래 글과 어긋나지 않게)
 */
export function PairArt({ pair, caption, className, url = pairArtUrl }: { pair: Pair; caption?: (lemma: string) => ReactNode; className?: string; url?: (pair: Pair, side: 0 | 1) => string }) {
  return (
    <div className={cn('grid grid-cols-2 gap-2', className)}>
      {pair.map((lemma, i) => (
        <figure key={lemma} className="flex min-w-0 flex-col gap-1.5">
          <img src={url(pair, i as 0 | 1)} alt="" loading="lazy" decoding="async" width={600} height={450} className="aspect-[4/3] h-auto w-full rounded-lg bg-muted object-cover" />
          <figcaption className="min-w-0">
            {caption ? caption(lemma) : (
              <span lang="en" className="font-word text-md font-semibold">
                {lemma}
              </span>
            )}
          </figcaption>
        </figure>
      ))}
    </div>
  )
}
