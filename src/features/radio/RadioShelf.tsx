import { useState, type ReactNode } from 'react'
import { ArrowDownToLine, Check, ChevronDown, LoaderCircle, Pause, Play, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TopBar } from '@/components/TopBar'
import { SceneArt } from '@/components/SceneArt'
import { beatOn } from '@/components/beat/cue'
import { cn } from '@/lib/utils'
import { categoryOf, fmtMB, fmtMin, type Category, type Episode, type RadioCatalog } from './episodes'
import { radioToggle, type RadioState } from './radioPlayer'
import { heardRatio, resumeOf, type RadioPosMap, type RadioPrefs } from './radioStore'
import { KEEP_FILES, canDownload, removeAllFiles, type RadioFile } from './radioFiles'
import { ResumeCard, Thumb } from './RadioParts'
import { affixMarks, episodeNo, freshEpisodes, isHeard, lookOf, rowText, shelfGroups, shortTitle, upNext, type ShelfGroup } from './shelf'

/*
 * 라디오 서가 (12/25, 사용자: 「카테고리 같은거 알아보기 쉽게 ui 바꾸자. 구조 자체를」)
 * - 전체: 이어 듣기, 카테고리 칸(몇 편, 몇 편 들었나), 다음 차례, 새로 들어온 회차, 폰에 받아 둔 회차
 * - 카테고리: 묶음으로 나눈 짧은 줄. 단어는 번호와 단어, 접사는 접사 글자를 왼쪽에 크게
 * - 듣던 회차는 아래 작은 막대로 계속 나온다 (12/25: 들으면서 다음 회차를 고르게). 막대가 있으면 큰 「듣기」 단추는 숨긴다
 * - 아래 탭으로 어디서든 카테고리를 바꾼다 (엄지 자리). 색은 카테고리마다 하나 (radio.css 의 rc-*)
 * 줄마다 같던 글(카테고리 이름, 한국어 진행, 새 회차)은 뺐다. 영어 진행은 맨 아래 묶음으로 따로 둔다.
 */
export function RadioShelf({
  c,
  pos,
  prefs,
  files,
  seen,
  rs,
  tab,
  onTab,
  onPrefs,
  onBack,
  onFind,
  onOpen,
  onShow,
}: {
  c: RadioCatalog
  pos: RadioPosMap
  prefs: RadioPrefs
  files: Record<string, RadioFile>
  /** 회차를 처음 본 때 (새로 들어온 회차) */
  seen: Record<string, number>
  rs: RadioState
  /** 'all' = 서가 첫 화면, 아니면 카테고리 */
  tab: string
  onTab: (key: string) => void
  onPrefs: (p: Partial<RadioPrefs>) => void
  onBack: () => void
  onFind: () => void
  /** 회차를 열고 튼다 */
  onOpen: (e: Episode) => void
  /** 듣던 회차 화면만 연다 (멈춰 있으면 멈춘 채로) */
  onShow: (e: Episode) => void
}) {
  const used = new Set(c.episodes.map((e) => e.category))
  const cats = c.categories.filter((x) => used.has(x.key))
  const cat = cats.find((x) => x.key === tab) ?? null
  const eps = cat ? c.episodes.filter((e) => e.category === cat.key) : c.episodes
  // 듣는 중이거나 멈춰 둔 회차 (아래 막대). 이어 듣기 카드와 단추에는 같은 회차를 또 보이지 않는다
  const now = nowOf(c, rs)
  // 아래 큰 단추: 듣다 만 회차, 없으면 다음 차례 (카테고리 안에서는 그 카테고리 것)
  const resume = resumeOf(pos, now ? eps.filter((e) => e !== now) : eps)
  const next = resume?.ep ?? upNext(eps, pos)[0] ?? null
  const ctx: RowCtx = { c, pos, files, rs, nextId: resume ? null : (next?.id ?? null), fresh: freshEpisodes(c.episodes, pos, seen), onOpen }

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title="라디오" onBack={onBack} />
      {/* pt-3: 윗줄 아래 흐림(12px)에 첫 줄이 가리지 않게 */}
      <div className="flex flex-1 flex-col gap-6 px-4 pt-3 pb-4">
        {c.episodes.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <SceneArt name="radioempty" className="max-w-48" />
            <p className="text-body text-muted-foreground">아직 회차가 없어요. 다음 업데이트를 기다려 주세요.</p>
          </div>
        ) : cat ? (
          <CategoryPage key={cat.key} cat={cat} eps={eps} left={prefs.left} ctx={ctx} />
        ) : (
          <FrontPage cats={cats} resume={resume} ctx={ctx} onTab={onTab} />
        )}
      </div>

      <div className="action-bar flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-end gap-2 empty:hidden">
          {cat && (
            <button
              aria-pressed={prefs.left}
              onClick={() => onPrefs({ left: !prefs.left })}
              className={cn('mr-auto inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-full border px-3 text-note font-semibold whitespace-nowrap', prefs.left ? 'border-primary/60 bg-secondary text-secondary-foreground' : 'bg-background text-muted-foreground')}
            >
              {prefs.left && <Check className="size-4" />} 안 들은 것만
            </button>
          )}
          {next && !now && (
            <Button className="shrink-0 px-4" onClick={() => onOpen(next)} aria-label={`${resume ? '이어 듣기' : '다음 차례 듣기'}: ${next.title}`}>
              <Play className="fill-current" /> {resume ? '이어 듣기' : '듣기'}
            </Button>
          )}
        </div>
        {now && <MiniBar ep={now} cat={categoryOf(c, now.category)} rs={rs} onShow={() => onShow(now)} />}
        {/* 카테고리 탭: 이름을 두 글자로 줄여 다섯, 여섯이 돼도 한 줄에 다 보인다. 찾기는 엄지에 가장 가까운 오른쪽 끝 */}
        {cats.length > 0 && (
          <div className="flex rounded-[24px] bg-muted p-1 shadow-[0_8px_24px_-8px_rgb(0_0_0/0.7)]">
            <div className="flex min-w-0" style={{ flex: cats.length + 1 }} role="tablist" aria-label="카테고리">
              <CatTab icon="📻" short="전체" label="전체" on={!cat} onClick={() => onTab('all')} />
              {cats.map((x) => (
                <CatTab key={x.key} icon={x.icon} short={lookOf(x.key, x.label).short} label={x.label} tone={lookOf(x.key).tone} on={cat?.key === x.key} onClick={() => onTab(x.key)} />
              ))}
            </div>
            <button onClick={onFind} aria-label="회차 찾기" className="flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[20px] text-cap leading-4 font-semibold whitespace-nowrap active:bg-background">
              <span className="grid h-5 place-items-center">
                <Search className="size-[18px]" />
              </span>
              찾기
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/** 한 줄 제목: 접사 회차는 접사 글자를 색으로 앞에 */
export function ShortTitle({ ep }: { ep: Episode }) {
  const t = shortTitle(ep)
  return (
    <>
      {t.mark && (
        <span lang="en" className="font-word text-[var(--rc)]">
          {t.mark}{' '}
        </span>
      )}
      <span lang={t.en ? 'en' : undefined}>{t.text}</span>
    </>
  )
}

/** 아래 막대에 보일 회차: 트는 중이거나 멈춰 둔 것 (끝까지 들었으면 없음) */
export const nowOf = (c: RadioCatalog, rs: RadioState): Episode | null => (rs.ended ? null : (c.episodes.find((e) => e.id === rs.id) ?? null))

/** 듣던 회차 막대: 누르면 그 회차 화면, 오른쪽 끝은 재생과 멈춤 */
export function MiniBar({ ep, cat, rs, onShow }: { ep: Episode; cat: Category; rs: RadioState; onShow: () => void }) {
  const dur = rs.dur || ep.durationSec
  const left = `${Math.max(1, Math.round((dur - rs.pos) / 60))}분 남음`
  const note = rs.error ? '틀지 못했어요. 눌러서 확인해 주세요.' : rs.fetch != null ? `음성을 받는 중 ${Math.round(rs.fetch * 100)}%` : rs.playing ? left : `멈춤, ${left}`
  return (
    <section aria-label="듣던 회차" className={cn('rc-mini flex items-center gap-2 rounded-[24px] p-2 shadow-[0_8px_24px_-8px_rgb(0_0_0/0.7)]', lookOf(ep.category).tone)}>
      <button onClick={onShow} aria-label={`${cat.label}, ${ep.title}, ${note}, 회차 화면 열기`} className="flex min-w-0 flex-1 items-center gap-3 text-left active:opacity-70">
        <Thumb ep={ep} cat={cat} className="size-[48px] rounded-[16px] text-xl" />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate text-note leading-5 font-semibold">
            <ShortTitle ep={ep} />
          </span>
          <ToneLine value={dur ? rs.pos / dur : 0} />
          <span className={cn('truncate text-cap leading-4 tabular-nums', rs.error ? 'text-danger' : 'text-muted-foreground')}>{note}</span>
        </span>
      </button>
      <button onClick={radioToggle} aria-label={rs.playing ? '멈춤' : '재생'} className="grid size-[48px] shrink-0 place-items-center rounded-full bg-primary text-primary-foreground active:scale-95">
        {rs.loading && rs.playing ? <LoaderCircle className="size-5 animate-spin" /> : rs.playing ? <Pause className="size-5 fill-current" /> : <Play className="size-5 translate-x-px fill-current" />}
      </button>
    </section>
  )
}

export interface RowCtx {
  c: RadioCatalog
  pos: RadioPosMap
  files: Record<string, RadioFile>
  rs: RadioState
  /** 「다음」 표시를 붙일 회차 */
  nextId: string | null
  /** 새로 들어온 회차 (새것부터) */
  fresh: Episode[]
  onOpen: (e: Episode) => void
}

function CatTab({ icon, short, label, tone, on, onClick }: { icon: string; short: string; label: string; tone?: string; on: boolean; onClick: () => void }) {
  return (
    <button
      role="tab"
      aria-selected={on}
      aria-label={label}
      onClick={onClick}
      className={cn('flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[20px] text-cap leading-4 font-semibold whitespace-nowrap transition-colors', tone, on ? 'bg-background text-foreground ring-1 ring-[var(--rc,var(--primary))]' : 'text-muted-foreground')}
    >
      <span aria-hidden className="text-[1.125rem] leading-5">
        {icon}
      </span>
      {short}
    </button>
  )
}

/* ---------------- 전체 (서가 첫 화면) ---------------- */

function FrontPage({ cats, resume, ctx, onTab }: { cats: Category[]; resume: ReturnType<typeof resumeOf>; ctx: RowCtx; onTab: (key: string) => void }) {
  const { c, pos, files, rs, fresh, onOpen } = ctx
  const ahead = upNext(c.episodes, pos)
    .filter((e) => e.id !== resume?.ep.id)
    .slice(0, 8)
  const stored = c.episodes.filter((e) => files[e.id]).sort((a, b) => (files[b.id].used ?? files[b.id].at) - (files[a.id].used ?? files[a.id].at))
  return (
    <>
      {resume ? (
        <ResumeCard ep={resume.ep} cat={categoryOf(c, resume.ep.category)} p={resume.p} playing={rs.id === resume.ep.id && rs.playing} onPlay={() => onOpen(resume.ep)} />
      ) : (
        Object.keys(pos).length === 0 && (
          <div className="flex items-center gap-3">
            <SceneArt name="radio" className="h-12 w-16 max-w-none shrink-0 rounded-md" />
            <p className="text-meta leading-5 text-muted-foreground break-keep">이동하면서 듣는 방송이에요. 회차를 누르면 바로 틀어요.</p>
          </div>
        )
      )}

      <section className="flex flex-col gap-3" aria-label="카테고리">
        <div className="grid grid-cols-2 gap-2">
          {cats.map((x, i) => (
            <CatTile key={x.key} cat={x} ctx={ctx} wide={cats.length % 2 === 1 && i === cats.length - 1} onClick={() => onTab(x.key)} />
          ))}
        </div>
      </section>

      {ahead.length > 0 && <Strip title="다음 차례" note={`${upNext(c.episodes, pos).length}편 남음`} eps={ahead} ctx={ctx} />}
      {fresh.length > 0 && <Strip title="새로 들어온 회차" note={`${fresh.length}편`} eps={fresh.slice(0, 12)} ctx={ctx} />}

      {canDownload() && stored.length > 0 && (
        <section className="flex flex-col gap-1">
          <GroupHead label="폰에 받아 둔 회차" note={`${stored.length}편`} />
          <ul className="flex flex-col">
            {stored.map((e) => (
              <Row key={e.id} e={e} ctx={ctx} showCat />
            ))}
          </ul>
          <StoredFiles files={files} keep={rs.id} />
        </section>
      )}
    </>
  )
}

/** 카테고리 한 칸: 이름, 무엇을 듣나, 몇 편 가운데 몇 편 들었나 */
function CatTile({ cat, ctx, wide, onClick }: { cat: Category; ctx: RowCtx; wide: boolean; onClick: () => void }) {
  const look = lookOf(cat.key, cat.label)
  const eps = ctx.c.episodes.filter((e) => e.category === cat.key)
  const heard = eps.filter((e) => isHeard(ctx.pos, e)).length
  const news = ctx.fresh.filter((e) => e.category === cat.key).length
  const cover = eps.find((e) => e.id === look.cover) ?? eps[0]
  return (
    <button
      onClick={onClick}
      aria-label={`${cat.label}, ${eps.length}편 가운데 ${heard}편 들음${news ? `, 새로 ${news}편` : ''}`}
      className={cn('rc-tile flex min-h-[136px] flex-col items-start gap-1 rounded-[24px] p-3 text-left active:scale-[0.98]', look.tone, wide && 'col-span-2')}
    >
      <span className="text-body leading-5 font-bold break-keep">{cat.label}</span>
      <span className="text-cap leading-4 text-muted-foreground break-keep">{look.desc}</span>
      {/* 글자를 키워 칸이 좁아지면(안쪽 7rem 아래) 그림을 빼고 「새로」만 남긴다. 안 그러면 편수가 한 글자씩 세로로 갈렸다 */}
      <span className="@container mt-auto w-full pt-1">
        <span className="flex w-full flex-wrap items-end justify-between gap-2">
          <span className="flex shrink-0 flex-col gap-0.5 whitespace-nowrap">
            <span className="text-title2 leading-7 font-bold tabular-nums">
              {eps.length}
              <span className="text-meta font-semibold">편</span>
            </span>
            <span className="text-cap leading-4 text-muted-foreground tabular-nums">{heard}편 들음</span>
          </span>
          <span className="relative shrink-0">
            <Thumb ep={cover} cat={cat} className="size-[72px] rounded-[18px] @max-[7rem]:hidden" />
            {news > 0 && <span className="rc-badge absolute -top-1.5 -right-1.5 rounded-full px-2 text-cap leading-5 font-bold whitespace-nowrap tabular-nums @max-[7rem]:static">새로 {news}</span>}
          </span>
        </span>
      </span>
    </button>
  )
}

/** 옆으로 넘기는 회차 줄 */
function Strip({ title, note, eps, ctx }: { title: string; note: string; eps: Episode[]; ctx: RowCtx }) {
  return (
    <section className="flex flex-col gap-3">
      <GroupHead label={title} note={note} />
      <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 [scrollbar-width:none]">
        {eps.map((e) => {
          const cat = categoryOf(ctx.c, e.category)
          const t = rowText(e)
          const r = heardRatio(ctx.pos[e.id], e.durationSec)
          return (
            <li key={e.id} className={cn('w-[132px] shrink-0 snap-start', lookOf(e.category).tone)}>
              <button onClick={() => ctx.onOpen(e)} aria-label={`${cat.label}, ${e.title}, ${fmtMin(e.durationSec)} 듣기`} className="flex w-full flex-col gap-1.5 text-left active:opacity-70">
                <span className="relative">
                  <Thumb ep={e} cat={cat} className="size-[132px]" />
                  <span className="rc-badge absolute bottom-2 left-2 max-w-[116px] truncate rounded-full px-2 text-cap leading-5 font-bold" lang={e.category === 'affix' && e.lang === 'ko' ? 'en' : undefined}>
                    {badgeOf(e, cat)}
                  </span>
                </span>
                <span lang={t.en ? 'en' : undefined} className="line-clamp-2 text-note leading-5 font-semibold break-keep">
                  {t.main}
                </span>
                <span className="text-cap leading-4 text-muted-foreground tabular-nums">
                  {fmtMin(e.durationSec)}
                  {r > 0 && r < 1 ? `, ${Math.max(1, Math.round(r * 100))}% 들음` : ''}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** 그림 위 짧은 표시: 단어 12회, -ment, 발음, 쓰기 유형 */
function badgeOf(e: Episode, cat: Category): string {
  if (e.lang === 'en') return '영어 진행'
  if (e.category === 'test') return `${shelfGroups([e])[0].label} 유형`
  const no = episodeNo(e)
  if (e.category === 'words' && no != null) return `단어 ${no}회`
  return (e.category === 'affix' && affixMarks(e)[0]) || lookOf(e.category, cat.label).short
}

/* ---------------- 카테고리 ---------------- */

function CategoryPage({ cat, eps, left, ctx }: { cat: Category; eps: Episode[]; left: boolean; ctx: RowCtx }) {
  const look = lookOf(cat.key, cat.label)
  const heard = eps.filter((e) => isHeard(ctx.pos, e)).length
  const groups = shelfGroups(left ? eps.filter((e) => !isHeard(ctx.pos, e)) : eps)
  return (
    <div className={cn('flex flex-col gap-6', look.tone)}>
      <header className="flex items-center gap-3">
        <span aria-hidden className="rc-tile grid size-14 shrink-0 place-items-center rounded-[18px] text-[1.75rem] leading-none">
          {cat.icon}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h2 className="text-title leading-7 font-bold break-keep">{cat.label}</h2>
          <ToneLine value={eps.length ? heard / eps.length : 0} />
          <p className="text-cap leading-4 text-muted-foreground tabular-nums">
            {eps.length}편 가운데 {heard}편 들었어요
          </p>
        </div>
      </header>
      {groups.length === 0 ? (
        <p className="py-8 text-body text-muted-foreground">여기 있는 회차는 다 들었어요. 「안 들은 것만」을 끄면 다시 들을 수 있어요.</p>
      ) : (
        groups.map((g) => <Group key={g.key} g={g} ctx={ctx} />)
      )}
    </div>
  )
}

/** 묶음 하나. 다 들은 묶음은 접어 둔다 (누르면 펼침) */
function Group({ g, ctx }: { g: ShelfGroup; ctx: RowCtx }) {
  const heard = g.eps.filter((e) => isHeard(ctx.pos, e)).length
  const all = heard === g.eps.length
  const [open, setOpen] = useState(!all)
  return (
    <section className="flex flex-col gap-1">
      {g.label &&
        (all ? (
          <button className="flex min-h-11 items-center gap-2 text-left" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            <GroupHead label={g.label} note={`${g.eps.length}편 다 들음`} />
            <ChevronDown aria-hidden className={cn('size-5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
          </button>
        ) : (
          <GroupHead label={g.label} note={heard ? `${g.eps.length}편 가운데 ${heard}편 들음` : `${g.eps.length}편`} />
        ))}
      {open && (
        <ul className={cn('flex flex-col', beatOn() && 'bt-open')}>
          {g.eps.map((e) => (
            <Row key={e.id} e={e} ctx={ctx} />
          ))}
        </ul>
      )}
    </section>
  )
}

function GroupHead({ label, note }: { label: string; note: string }) {
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
      <h3 className="text-md leading-6 font-bold break-keep text-[var(--rc,var(--foreground))]">{label}</h3>
      <span className="text-cap leading-5 text-muted-foreground tabular-nums">{note}</span>
    </span>
  )
}

/** 회차 한 줄: 왼쪽에 알아볼 표시(번호나 접사나 그림), 가운데 다른 점, 오른쪽에 길이와 들은 정도 */
export function Row({ e, ctx, showCat = false, children }: { e: Episode; ctx: RowCtx; showCat?: boolean; children?: ReactNode }) {
  const cat = categoryOf(ctx.c, e.category)
  const t = rowText(e)
  const r = heardRatio(ctx.pos[e.id], e.durationSec)
  const now = ctx.rs.id === e.id && ctx.rs.playing
  const no = episodeNo(e)
  const marks = e.category === 'affix' ? affixMarks(e) : []
  const state = now
    ? { text: '듣는 중', cls: 'text-[var(--rc)]' }
    : r >= 1
      ? { text: '들음', cls: 'text-success' }
      : r > 0
        ? { text: `${Math.max(1, Math.round(r * 100))}%`, cls: 'text-foreground' }
        : ctx.nextId === e.id
          ? { text: '다음', cls: 'text-[var(--rc)]' }
          : ctx.fresh.includes(e)
            ? { text: '새로', cls: 'text-[var(--rc)]' }
            : null
  return (
    <li className={lookOf(e.category).tone}>
      <button
        onClick={() => ctx.onOpen(e)}
        aria-label={`${no != null ? `${no}회, ` : ''}${e.title}, ${fmtMin(e.durationSec)}${state ? `, ${state.text}` : ''}${ctx.files[e.id] ? ', 받아 둠' : ''}`}
        className="flex w-full items-center gap-3 py-2 text-left active:opacity-70"
      >
        {marks.length ? (
          <span aria-hidden className="rc-tile grid size-[60px] shrink-0 place-items-center rounded-[18px]">
            <span lang="en" className={cn('font-word leading-none font-bold text-[var(--rc)]', marks[0].length > 5 ? 'text-[14px]' : marks[0].length > 4 ? 'text-[17px]' : 'text-[20px]')}>
              {marks[0]}
            </span>
          </span>
        ) : (
          <span aria-hidden className="relative shrink-0">
            <Thumb ep={e} cat={cat} className="size-[60px] rounded-[18px]" />
            {no != null && <span className="rc-badge absolute -bottom-0.5 -left-0.5 rounded-full px-1.5 text-[12px] leading-5 font-bold tabular-nums">{no}회</span>}
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {showCat && <span className="text-cap leading-4 text-[var(--rc)]">{cat.label}</span>}
          <span lang={t.en ? 'en' : undefined} className={cn('line-clamp-2 text-body leading-5 font-semibold break-keep', r >= 1 && 'text-muted-foreground')}>
            {t.main}
          </span>
          {marks.length > 1 && (
            <span lang="en" className="font-word text-cap leading-4 font-semibold text-[var(--rc)]">
              {marks.join(', ')}
            </span>
          )}
          {t.sub && (
            <span lang={t.en || e.category === 'affix' ? 'en' : undefined} className="line-clamp-1 text-meta leading-5 text-muted-foreground">
              {t.sub}
            </span>
          )}
          {r > 0 && r < 1 && <ToneLine value={r} className="mt-1" />}
        </span>
        <span className="flex w-[3.25rem] shrink-0 flex-col items-end gap-0.5 text-cap leading-4 whitespace-nowrap text-muted-foreground tabular-nums">
          <span className="flex items-center gap-1">
            {ctx.files[e.id] && <ArrowDownToLine className="size-3.5 text-success" />}
            {fmtMin(e.durationSec)}
          </span>
          {state && <span className={cn('font-semibold', state.cls)}>{state.text}</span>}
        </span>
      </button>
      {children}
    </li>
  )
}

function ToneLine({ value, className }: { value: number; className?: string }) {
  return (
    <span aria-hidden className={cn('block h-1 w-full overflow-hidden rounded-full bg-muted', className)}>
      <span className="block h-full rounded-full bg-[var(--rc)]" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </span>
  )
}

/** 받아 둔 음성 (안드로이드): 얼마나, 모두 지우기 (두 번 눌러야). 최근 KEEP_FILES 편만 저절로 남긴다 */
function StoredFiles({ files, keep }: { files: Record<string, RadioFile>; keep: string | null }) {
  const [sure, setSure] = useState(false)
  const bytes = Object.values(files).reduce((n, f) => n + f.bytes, 0)
  return (
    <div className="flex items-center gap-3 py-2 text-meta leading-5 text-muted-foreground">
      <span className="min-w-0 flex-1 break-keep">
        모두 {fmtMB(bytes)}. 최근 {KEEP_FILES}편만 남겨요. 넘으면 다 들은 것과 오래 안 들은 것부터 저절로 지워요.
      </span>
      <button
        className={cn('min-h-11 shrink-0 rounded-full border px-3 text-meta font-semibold whitespace-nowrap active:bg-muted', sure ? 'border-danger/60 text-danger' : 'text-muted-foreground')}
        onClick={() => {
          if (!sure) return setSure(true)
          setSure(false)
          void removeAllFiles(keep ?? undefined)
        }}
      >
        {sure ? '한 번 더 누르면 지워요' : '모두 지우기'}
      </button>
    </div>
  )
}
