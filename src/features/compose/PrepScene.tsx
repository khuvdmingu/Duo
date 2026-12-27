import { prepArtOf, prepArtUrl, prepKo } from '@/data/prepArt'
import type { Diff } from './grade'

/** 전치사를 바꿔 썼을 때: 내가 쓴 것과 정답의 자리 그림을 나란히 (12/27). 그림이 둘 다 있을 때만 나온다 */
export function PrepScene({ ds }: { ds: readonly Diff[] }) {
  const d = ds.find((x) => x.scene)
  const got = prepArtOf(d?.got)
  const want = prepArtOf(d?.want)
  if (!got || !want || got === want) return null
  return (
    <div className="mt-2 grid max-w-80 grid-cols-2 gap-2">
      {([[got, '내가 쓴 것'], [want, '정답']] as const).map(([p, who]) => (
        <figure key={who} className="flex min-w-0 flex-col gap-1">
          <img src={prepArtUrl(p)} alt="" loading="lazy" decoding="async" className="aspect-square w-full rounded-lg object-cover" />
          <figcaption className="text-meta leading-5 text-muted-foreground">
            <span className="block">{who}</span>
            <span lang="en" className="font-word font-semibold text-foreground">{p}</span>{' '}
            <span className="inline-block">{prepKo(p)}</span>
          </figcaption>
        </figure>
      ))}
    </div>
  )
}
