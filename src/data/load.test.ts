import 'fake-indexeddb/auto'
import { beforeAll, describe, expect, it } from 'vitest'
import { db, getKV, setKV } from '@/db/db'
import type { Word } from './types'
import { appWordMap, ensureOxford, hydrateWords, slimWords } from './load'

/*
 * D4 가벼운 처방 (12/9): 백업은 단어 내용을 빼고 담고, 되돌릴 때 앱 단어 파일로 다시 채운다.
 * 앱 단어 파일(src/data/oxford.generated.json)은 빌드가 만든다 — pnpm test 가 먼저 만든다.
 */
const plain = (x: unknown) => JSON.parse(JSON.stringify(x))

describe('ensureOxford — 메모리에서 합쳐 한 번에 넣기', () => {
  beforeAll(async () => {
    await Promise.all([db.words.clear(), db.kv.clear()])
    // 이미 배우는 단어 하나 (진도 + 직접 고친 뜻), 아직 안 들어간 단어들은 새로 들어가야 한다
    await db.words.put({
      id: 'abandon#v', lemma: 'abandon', pos: 'v', level: 'B2', ko: '내가 고친 뜻', examples: [], source: 'oxford', status: 'learning', priority: 5, addedAt: 1,
      introducedAt: 123, userEdited: true, mnemonic: '어! 밴을 버려', decision: { kind: 'learn', at: 123, via: 'intro' },
    })
    // 12/10 K1: 옛 앱 예문(해석 있음, 지금 자료엔 없음) · 예전에 직접 넣은 문장(해석 없음) · 표시 단 내 문장
    await db.words.put({
      id: 'ability#n', lemma: 'ability', pos: 'n', level: 'A2', ko: '능력', source: 'oxford', status: 'learning', priority: 6, addedAt: 1,
      examples: [{ en: 'An old [ability] sentence from the app.', ko: '옛 앱 예문', s: 1 }, { en: 'My own [ability] note.' }, { en: 'Marked [ability] line.', ko: '내 해석', user: true }],
    })
    await setKV('oxfordVersion', '')
    await ensureOxford()
  })

  it('모든 앱 단어가 들어가고 판 이름을 남긴다', async () => {
    const app = await appWordMap()
    expect(await db.words.count()).toBe(app.size)
    expect(await getKV<string>('oxfordVersion', '')).not.toBe('')
  })

  it('있던 단어는 진도·직접 고친 뜻을 그대로 두고 앱 칸만 새로', async () => {
    const w = (await db.words.get('abandon#v'))!
    expect(w).toMatchObject({ status: 'learning', introducedAt: 123, userEdited: true, ko: '내가 고친 뜻', mnemonic: '어! 밴을 버려', priority: 5 })
    expect(w.oxList).toBeDefined()
    expect(w.sem).toBeDefined()
  })

  it('자료가 바뀌면 옛 앱 예문은 버리고 내가 넣은 문장만 남긴다 (12/10 K1)', async () => {
    const ens = (await db.words.get('ability#n'))!.examples.map((e) => e.en)
    expect(ens).not.toContain('An old [ability] sentence from the app.')
    expect(ens.slice(0, 2)).toEqual(['My own [ability] note.', 'Marked [ability] line.'])
  })

  it('영·미 다른 철자가 정답 꼴(forms)로 들어간다 (12/10 Q3)', async () => {
    expect((await db.words.get('colour#n'))?.forms).toContain('color')
  })
})

describe('백업 줄이기 → 다시 채우기', () => {
  let words: Word[] = []
  beforeAll(async () => {
    words = await db.words.toArray() // 위에서 넣은 실제 앱 단어 5천여 개
  })

  it('통째로 담을 때보다 훨씬 작고, 다시 채우면 똑같다', async () => {
    const app = await appWordMap()
    const full = JSON.stringify(words)
    const slim = slimWords(words, app)
    expect(JSON.stringify(slim).length).toBeLessThan(full.length / 4)
    expect(plain(hydrateWords(plain(slim), app))).toEqual(plain(words))
  })

  it('내가 바꾼 내용은 남는다: 고친 뜻 · 「단어 넣기」로 더한 문장 · 직접 넣은 단어 · 앱 파일보다 오래된 칸', async () => {
    const app = await appWordMap()
    const pick = (id: string) => structuredClone(words.find((w) => w.id === id)!)
    const added = pick('abandon#v') // 위에서 고친 뜻
    const withSentence = pick('ability#n')
    withSentence.examples = [{ en: 'My own [ability] sentence.' }, ...withSentence.examples]
    withSentence.priority = -999
    const readingKo = pick('able#adj')
    readingKo.ko = '지문에서 채운 뜻'
    const stale = structuredClone(words.find((w) => w.motion && w.tags?.length)!) // 움직임·태그가 있는 단어를 옛 모양으로
    delete (stale as Partial<Word>).motion
    delete (stale as Partial<Word>).tags
    const mine: Word = { id: 'zeitgeist#n', lemma: 'zeitgeist', pos: 'n', level: null, ko: '시대정신', examples: [{ en: 'the [zeitgeist]' }], source: 'user', status: 'learning', priority: -1, addedAt: 9 }
    const before = [added, withSentence, readingKo, stale, mine]
    const slim = slimWords(before, app)
    expect(slim[0].ko).toBe('내가 고친 뜻')
    expect(slim[1].examples?.[0].en).toBe('My own [ability] sentence.')
    expect(slim[2].ko).toBe('지문에서 채운 뜻')
    expect(slim[2].examples).toBeUndefined() // 앱과 같은 칸은 뺐다
    expect(slim[4]).toEqual(mine)
    expect(plain(hydrateWords(plain(slim), app))).toEqual(plain(before))
  })

  it('앱 파일이 바뀐 뒤 되돌리면 바뀌지 않은 칸은 새 앱 내용으로 채운다', async () => {
    const app = await appWordMap()
    const w = structuredClone(words.find((x) => x.id === 'ability#n')!)
    const [slim] = slimWords([w], app)
    const changed = new Map(app)
    changed.set('ability#n', { ...app.get('ability#n')!, senses: [{ ko: '새 뜻' }] })
    expect(hydrateWords([plain(slim)], changed)[0].ko).toBe('새 뜻')
    expect(hydrateWords([plain(slim)], changed)[0].status).toBe(w.status)
  })
})
