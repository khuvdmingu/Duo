import type { Word } from '@/data/types'
import { markTyped } from '@/lib/spellDiff'
import { classifySpelling } from './mistakes'
import { wrongKind } from './wrongNote'
import { plainDots } from '@/lib/utils'

/*
 * 오답노트 「외우는 팁」 (12/10 사용자 요청): 틀린 단어마다 단어 데이터와 내 실수로 짧은 팁을 만든다.
 * - 너무 쉬운 단어(A1 · A2)는 팁을 안 붙인다 (재료도 거의 없고, 팁보다 그냥 다시 보는 게 빠르다)
 * - 재료: 내가 틀린 철자(어디가 틀렸나) · 헷갈린 뜻(무엇과 헷갈렸나) · 어원 · 같은 뿌리 · 외래어 · 비슷한 말/반대말
 * - 틀린 모양에 맞춰 순서를 바꾼다: 철자 · 듣기는 철자 팁부터, 뜻은 헷갈린 뜻 · 어원 · 비슷한 말부터. 많아야 3개
 */

export const EASY_LEVELS = new Set(['A1', 'A2'])

export interface Tip {
  kind: 'spell' | 'mix' | 'etym' | 'family' | 'loan' | 'syn'
  text: string
}

export interface TipInput {
  skill: 'meaning' | 'spelling' | 'listening'
  typed?: string[]
  /** 쓴 답 → 그 자리의 정답 (빈칸이 preferred 처럼 바뀐 꼴일 때, mistakes.ts) */
  answers?: Record<string, string>
  confusedWith?: string[]
  mixed?: { ko: string; lemma?: string }[]
  /** 다른 단어의 뜻 찾기 (헷갈리는 철자 짝의 뜻을 보여 줄 때) */
  koOf?: (lemma: string) => string | undefined
}

/** 정답에서 내가 틀린 자리만 대문자로: committee 를 comitee 로 쓰면 coMmitTee */
export function markAnswer(answer: string, typed: string): string {
  return markTyped(answer, typed)
    .map((c) => (c.ok ? c.ch : c.ch.toUpperCase()))
    .join('')
}

const first = (ko: string) => ko.split(/[;,·/]/)[0].trim()

function spellTip(word: Word, typed: string, koOf?: TipInput['koOf'], a = word.lemma): string | null {
  const kind = classifySpelling(typed, a)
  const marked = markAnswer(a, typed)
  if (wrongKind(word, typed, a) === 'form') return `같은 단어의 다른 꼴이에요. 이 자리에는 ${a}`
  switch (kind) {
    case 'double': {
      const runs = [...new Set(a.match(/(.)\1+/g) ?? [])]
      return runs.length ? `겹치는 글자 ${runs.join(', ')}: ${a.replace(/(.)\1+/g, (m) => m.toUpperCase())}` : null
    }
    case 'silent':
      return `소리 안 나는 글자를 꼭 써요: ${marked}`
    case 'suffix':
      return `끝부분을 눈으로 외워요: ${marked}`
    case 'vowel':
      return `약하게 읽는 모음 자리: ${marked}`
    case 'swap':
      return `붙은 두 글자 순서: ${marked}`
    case 'missing':
      return `빠뜨린 글자: ${marked}`
    case 'extra':
      return `더 쓴 글자를 빼요: ${typed} ✕ → ${a}`
    case 'other':
      return `틀린 자리: ${marked}`
    default: {
      const ko = koOf?.(typed)
      return `${a}(${first(word.ko)}) ↔ ${typed}${ko ? `(${first(ko)})` : ''}, 철자가 가까운 다른 단어예요`
    }
  }
}

export function tipsFor(word: Word, inp: TipInput): Tip[] {
  if (!word.level || EASY_LEVELS.has(word.level)) return []
  const spell: Tip[] = []
  if (inp.skill !== 'meaning' && inp.typed?.[0]) {
    const t = spellTip(word, inp.typed[0], inp.koOf, inp.answers?.[inp.typed[0]])
    if (t) spell.push({ kind: 'spell', text: t })
  }
  for (const c of inp.confusedWith ?? []) {
    const ko = inp.koOf?.(c)
    spell.push({ kind: 'spell', text: `${word.lemma}(${first(word.ko)}) ↔ ${c}${ko ? `(${first(ko)})` : ''}, 철자가 가까운 짝이에요` })
    break
  }
  const mix: Tip[] = (inp.mixed ?? []).slice(0, 1).map((m) => ({
    kind: 'mix',
    text: `「${first(word.ko)}」 = ${word.lemma}, 내가 고른 「${first(m.ko)}」 = ${m.lemma ?? '다른 단어'}`,
  }))
  const etym: Tip[] = word.etym
    ? [
        {
          kind: 'etym',
          text: word.etym.parts?.length
            ? `${word.etym.parts.map((p) => (p.ko ? `${p.text}(${p.ko})` : p.text)).join(' + ')} → ${word.etym.ko}`
            : word.etym.ko,
        },
      ]
    : []
  const family: Tip[] = word.family?.length ? [{ kind: 'family', text: `같은 뿌리: ${word.family.slice(0, 4).join(', ')}` }] : []
  const loan: Tip[] = word.loan
    ? [
        {
          kind: 'loan',
          text: word.loan.same
            ? `외래어 「${word.loan.ko}」, 뜻도 같아요`
            : `외래어 「${word.loan.ko}」, 영어 뜻은 달라요${word.loan.note ? `: ${word.loan.note}` : ''}`,
        },
      ]
    : []
  const synParts: string[] = []
  if (word.syn?.length) synParts.push(`비슷한 말 ${word.syn.slice(0, 2).map((s, i) => (word.synKo?.[i] ? `${s}(${word.synKo[i]})` : s)).join(', ')}`)
  if (word.ant?.length) synParts.push(`반대말 ${word.ant.slice(0, 2).join(', ')}`)
  const syn: Tip[] = synParts.length ? [{ kind: 'syn', text: synParts.join('\n') }] : []
  const order = inp.skill === 'meaning' ? [mix, etym, syn, loan, family] : [spell, etym, family, loan, syn]
  // 어원 자료의 가운뎃점은 화면에 안 쓴다 (12/22)
  return order
    .flat()
    .slice(0, 3)
    .map((t) => ({ ...t, text: plainDots(t.text) }))
}
