import { useEffect, useState } from 'react'
import { Play } from 'lucide-react'
import { db } from '@/db/db'
import { cn } from '@/lib/utils'
import { fmtClock, LANG_LABEL, listTitle, thumbUrl, type Category, type Episode, type RadioLang } from './episodes'
import { onRadio, radioState, type RadioState } from './radioPlayer'
import type { RadioPos } from './radioStore'

/* 라디오 화면 · 홈이 같이 쓰는 작은 부품 */

export function useRadio(): RadioState {
  const [s, setS] = useState(radioState())
  useEffect(() => onRadio(setS), [])
  return s
}

/** 단어 뜻 (단어 DB 에서, 없으면 빈 칸) */
export function useMeanings(words: string[]): Record<string, string> {
  const [meanings, setMeanings] = useState<Record<string, string>>({})
  const key = words.join('|')
  useEffect(() => {
    const lemmas = key ? key.split('|').map((w) => w.toLowerCase()) : []
    if (!lemmas.length) return
    void db.words
      .where('lemma')
      .anyOf(lemmas)
      .toArray()
      .then((ws) => {
        const m: Record<string, string> = {}
        for (const w of ws) if (w.ko && !m[w.lemma]) m[w.lemma] = w.ko
        setMeanings(m)
      })
  }, [key])
  return meanings
}

const FALLBACK: Record<string, string> = {
  words: 'from-indigo-500/50 via-sky-500/25 to-transparent',
  affix: 'from-emerald-500/50 via-teal-500/25 to-transparent',
  pron: 'from-rose-500/50 via-orange-500/25 to-transparent',
  test: 'from-amber-500/50 via-yellow-500/20 to-transparent',
  speak: 'from-cyan-500/50 via-sky-500/20 to-transparent',
}

/** 썸네일 (없으면 카테고리 색 + 아이콘) */
export function Thumb({ ep, cat, className }: { ep: Episode; cat: Category; className?: string }) {
  const url = thumbUrl(ep)
  const [bad, setBad] = useState(false)
  if (url && !bad)
    return <img src={url} alt="" aria-hidden draggable={false} onError={() => setBad(true)} className={cn('shrink-0 rounded-[20px] bg-muted object-cover select-none', className)} />
  return (
    // 바탕색은 임의 속성으로 (bg-muted 를 쓰면 tailwind-merge 가 그라데이션을 지운다)
    <span aria-hidden className={cn('grid shrink-0 place-items-center rounded-[20px] bg-linear-to-br text-3xl [background-color:var(--muted)]', FALLBACK[ep.category] ?? 'from-primary/50 to-transparent', className)}>
      {cat.icon}
    </span>
  )
}

export function LangTag({ lang, className }: { lang: RadioLang; className?: string }) {
  return (
    <span className={cn('inline-flex h-6 items-center rounded-full px-2 text-cap font-semibold whitespace-nowrap', lang === 'en' ? 'bg-warning/15 text-warning' : 'bg-muted text-muted-foreground', className)}>
      {LANG_LABEL[lang]}
      {lang === 'en' && ', 어려움'}
    </span>
  )
}

export function ProgressLine({ value, className }: { value: number; className?: string }) {
  return (
    <span aria-hidden className={cn('block h-1 w-full overflow-hidden rounded-full bg-muted', className)}>
      <span className={cn('block h-full rounded-full', value >= 1 ? 'bg-success' : 'bg-primary')} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </span>
  )
}

/** 「이어서 듣기」 카드 (라디오 맨 위 · 홈). 상자 없이 색이 배경으로 번지게 */
export function ResumeCard({ ep, cat, p, playing, onPlay, label = '이어 듣기' }: { ep: Episode; cat: Category; p: RadioPos; playing?: boolean; onPlay: () => void; label?: string }) {
  const dur = p.dur || ep.durationSec
  const left = Math.max(0, dur - p.pos)
  // 「접두사 re- - 다시, 뒤로」는 줄표가 겹쳐 보여 앞뒤로 나눠 보인다 (12/25)
  const t = listTitle(ep)
  return (
    <button
      onClick={onPlay}
      aria-label={`${label}: ${ep.title}, ${fmtClock(p.pos)}부터`}
      className="flex items-center gap-3 rounded-[28px] bg-gradient-to-r from-primary/20 via-primary/[0.06] to-transparent py-3 pr-1 pl-3 text-left active:scale-[0.99]"
    >
      {/* 그림과 단추는 px: 글자를 키워도 글 자리가 남게 (12/22: 150% 에서 제목이 「접두사 …」만 보였다) */}
      <Thumb ep={ep} cat={cat} className="size-[64px]" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-cap leading-4 font-semibold text-primary">
          {/* 「·」에서만 줄이 바뀌게 (12/14: 좁은 폰에서 「접두사 / ·접미사」로 갈렸다) */}
          <span className="whitespace-nowrap">{playing ? '▶ 지금 듣는 중' : label},</span>{' '}
          <span className="whitespace-nowrap">
            {cat.icon} {cat.label}
          </span>
        </span>
        <span className="line-clamp-2 text-body leading-6 font-semibold break-keep">
          {t.head}
          {t.head !== ep.title && <span className="font-normal text-muted-foreground"> {t.sub}</span>}
        </span>
        <ProgressLine value={dur ? p.pos / dur : 0} />
        <span className="text-cap leading-4 text-muted-foreground tabular-nums">
          {fmtClock(p.pos)} / {fmtClock(dur)}, {Math.max(1, Math.round(left / 60))}분 남음
        </span>
      </span>
      <span className="grid size-[48px] shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_8px_24px_-8px_rgb(0_0_0/0.7)]">
        <Play className="size-5 translate-x-px fill-current" />
      </span>
    </button>
  )
}
