import { Capacitor } from '@capacitor/core'
import { Share } from '@capacitor/share'
import type { Word } from '@/data/types'
import { plainExample } from '@/data/load'
import { exampleAt, POS_KO } from '@/features/study/WordDetail'

/*
 * 「Claude 에게 묻기」 (말해보카 AI 질문의 1인 앱판): 앱 안에 AI 를 붙이지 않고,
 * 이 단어·문장·내 결과를 담은 질문을 만들어 공유(Claude 앱으로) 또는 복사한다. 비용·티켓 없음.
 */
export function buildQuestion(w: Word, o: { sentence?: string; correct?: boolean } = {}): string {
  // 문장을 받지 않았으면 대표 뜻의 예문 (12/27: 첫 예문이 둘째 뜻인 단어가 89개다)
  const sentence = plainExample(o.sentence ?? exampleAt(w)?.en ?? '')
  const lines = [
    'DET 135점을 준비하고 있어요. 단어 앱에서 이 단어를 공부하다 막혔어요. 한국어로 짧고 정확하게 알려 주세요.',
    '',
    `- 단어: ${w.lemma} (${POS_KO[w.pos] ?? w.pos}${w.level ? `, ${w.level}` : ''})`,
    `- 앱에 적힌 뜻: ${w.ko}${w.moreSenses?.length ? ` / 다른 뜻: ${w.moreSenses.map((m) => m.ko).join(', ')}` : ''}`,
    ...(sentence ? [`- 문장: ${sentence}`] : []),
    ...(o.correct === false ? ['- 이 문장 빈칸에서 틀렸어요.'] : []),
    '',
    '1. 이 문장에서 이 단어가 어떤 뜻으로, 왜 쓰였는지',
    '2. 헷갈리기 쉬운 비슷한 단어 1~2개와의 차이 (O/X 예문으로)',
    '3. DET 지문에 나올 법한 예문 2개 (해석 포함)',
    '4. 어원은 확실할 때만 한 줄 (모르면 생략)',
  ]
  return lines.join('\n')
}

/**
 * 문장 만들기 직접 쓰기(L5)에서 「Claude 에게 묻기」 (12/11, 문서 4.3): 한글 뜻 · 정답 · 내 문장 · 앱이 본 차이.
 * 묻는 것은 셋: 내 문장이 문법에 맞는지, 정답과 뜻 차이가 있는지, 틀린 곳의 규칙 한 줄.
 */
export function buildComposeQuestion(o: { ko: string; answer: string; mine: string; diffs?: string[] }): string {
  return [
    'DET 135점을 준비하고 있어요. 한글 뜻을 보고 영어 문장을 직접 써 봤어요. 한국어로 짧고 정확하게 알려 주세요.',
    '',
    `- 한글 뜻: ${o.ko}`,
    `- 앱의 정답: ${o.answer}`,
    `- 내가 쓴 문장: ${o.mine}`,
    ...(o.diffs?.length ? [`- 앱이 본 차이: ${o.diffs.join(', ')}`] : []),
    '',
    '1. 내 문장이 문법에 맞는지 (틀렸다면 고친 문장 하나)',
    '2. 정답과 뜻이나 느낌 차이가 있는지',
    '3. 틀린 곳이 있다면 그 규칙 한 줄과 O/X 예문 하나씩',
  ].join('\n')
}

/**
 * 공유 창(Claude 앱 고르기)이 있으면 공유, 없으면 복사. 돌려준 값: 'shared' | 'copied' | 'cancelled'
 * 공유 창을 그냥 닫으면 'cancelled' (12/20 D13: 닫아도 클립보드를 덮고 「복사했어요」가 뜨던 것)
 */
export async function askClaude(text: string): Promise<'shared' | 'copied' | 'cancelled'> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Share.share({ title: 'Claude에게 묻기', text })
      return 'shared'
    }
    if (navigator.share) {
      await navigator.share({ text })
      return 'shared'
    }
  } catch (e) {
    // 사용자가 닫은 것(Capacitor 「Share canceled」, 웹 AbortError)이면 복사하지 않는다. 그 밖에 공유가 안 되면 복사로
    const why = e instanceof Error ? `${e.name} ${e.message}` : String(e)
    if (/AbortError|cancel/i.test(why)) return 'cancelled'
  }
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    ta.remove()
  }
  return 'copied'
}
