import type { InputStyle } from '@/components/SwipeCard'
import type { Word } from '@/data/types'
import { plainDots } from '@/lib/utils'
import type { PosAsk } from '@/srs/pos'
import { MeaningCard, type CardResult } from './Cards'
import { POS_KO } from './WordDetail'

/**
 * 다른 품사 한 번 묻기 (12/23, srs/pos.ts): 대표 뜻이 단단해진 복습 바로 뒤에 한 장 끼운다.
 * 12/31: 나머지 뜻을 배우는 때에는 품사가 같은 다른 뜻도 묻는다 (ask.same, srs/depth.ts)
 * 카드는 뜻 카드를 그대로 쓴다: 품사를 보고 뜻을 떠올린 뒤 스스로 채점한다.
 * 채점한 뒤의 일(카드 만들기, 「알아요」로 빼기)은 학습 화면이 맡는다 (srs/posAsk.ts answerPosAsk)
 */
export function PosAskView({ word, ask, rate, mode, onDone }: { word: Word; ask: PosAsk; rate: number; mode: InputStyle; onDone: (r: CardResult) => void }) {
  const pos = POS_KO[ask.kind === 'sense' ? ask.pos : ask.word.pos] || '다른 품사'
  return (
    <>
      <div className="px-4 pt-3 pb-2">
        <p className="rounded-lg bg-secondary px-3 py-2 text-meta break-keep text-secondary-foreground">
          {/* 짧게: 글자 150% 에서 띠가 길면 카드의 품사 표가 아래 단추에 가린다. 그래서 품사도 여기서 한 번 말한다 */}
          <b>하나만 더 물어볼게요.</b> {ask.kind === 'sense' && ask.same ? '이번에는 이 단어의 다른 뜻이에요.' : `이번에는 ${pos}로 쓰일 때의 뜻이에요.`} 한 번만 묻고, 모르면 따로 챙겨요.
        </p>
      </div>
      {ask.kind === 'sense' ? (
        <MeaningCard key={ask.key} word={word} sense={ask.sense} rate={rate} mode={mode} onDone={onDone} />
      ) : (
        <MeaningCard key={ask.key} word={ask.word} rate={rate} mode={mode} onDone={onDone} />
      )}
    </>
  )
}

/** 답한 뒤 알림 띠에 띄울 한 줄 */
export function posAskLine(ask: PosAsk, ok: boolean): string {
  if (ask.kind === 'sense') return ok ? '알고 있었네요! 이 뜻은 다시 묻지 않아요' : `「${plainDots(ask.ko)}」 카드를 만들었어요. 내일부터 나와요`
  return ok ? `${POS_KO[ask.word.pos] ?? ''} ${ask.word.lemma}, 아는 단어로 뺐어요. 한 달 뒤에 한 번 더 확인해요`.trim() : '괜찮아요. 차례가 되면 새 단어로 다시 만나요'
}
