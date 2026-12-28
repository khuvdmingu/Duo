import { labOn } from '@/fun/lab'
import { useEffect, useState } from 'react'
import type { Screen } from '@/features/home/Home'
import { getSettings } from '@/srs/session'
import { useBackGuard } from '@/lib/backKey'
import { useScrollMemory } from '@/lib/scrollMemory'
import { RadioHomeCard } from '@/features/radio/RadioHomeCard'
import { SoundHomeCard } from '@/features/sound/SoundHomeCard'
import { HubGroup, HubRow, HubScreen } from './Hub'
import { loadHubInfo, type HubInfo } from './hubData'
import { TourCoach } from '@/features/tour/TourCoach'

/*
 * 「연습」·「듣기」·「기록」 탭 (12/19). 예전엔 홈 아래로 길게 이어지던 입구들을 갈래별로 모았다.
 * 탭 첫 화면에서 뒤로 키 = 오늘 탭으로.
 */
// 한 탭 안에서 같은 그림을 두 번 쓰지 않는다 (12/28: 오답노트와 지문이 같은 책, 문장 만들기와 단어 추가가 같은 종이라 줄이 안 갈렸다). 기능 안내(tourScripts)와 같은 그림으로
type Go = (s: Screen) => void

const RIDDLE_SUB = { new: '단서를 보고 오늘의 단어 맞히기', open: '맞히던 단어가 기다려요', solved: '오늘 단어를 맞혔어요', missed: '내일 새 단어가 나와요' }

let lastHub: HubInfo | null = null

function useHub(key: string, onHome: () => void) {
  // 지난 값으로 먼저 그린다 (12/28: 탭을 누를 때마다 줄이 늦게 끼어들어 누르려던 자리가 밀렸다)
  const [d, setD] = useState<HubInfo | null>(lastHub)
  useEffect(() => {
    void getSettings().then(loadHubInfo).then((x) => setD((lastHub = x)))
  }, [])
  useBackGuard(onHome)
  useScrollMemory(key, !!d)
  return d
}

export function PracticeHub({ go, onQuick, onHome }: { go: Go; onQuick: () => void; onHome: () => void }) {
  const d = useHub('practice', onHome)
  return (
    <HubScreen title="연습" sub="골라서 더 하는 연습" onSettings={() => go('settings')}>
      <HubGroup title="짧게 더 하기">
        <HubRow emoji="high-voltage" title="1분 퀴즈" sub="복습 10장만 짧게" onClick={onQuick} />
        {(d ? d.riddle : labOn('riddle')) && <HubRow emoji="🔍" title="하루 한 단어" sub={d?.riddle ? RIDDLE_SUB[d.riddle] : ' '} onClick={() => go('riddle')} />}
        <HubRow
          emoji="📕"
          title="오답노트"
          coach="tour-mistakes"
          sub={!d ? ' ' : d.wrong7 ? `최근 7일 틀린 단어 ${d.wrong7}개${d.hot30 ? `, 3번 이상 ${d.hot30}개` : ''}` : d.hot30 ? `한 달 동안 3번 이상 틀린 단어 ${d.hot30}개` : '틀린 단어가 여기 모여요'}
          onClick={() => go('mistakes')}
        />
      </HubGroup>
      <HubGroup title="단어 구별">
        <HubRow emoji="eyes" title="헷갈리는 철자" sub="비슷한 철자 구분하기" onClick={() => go('confuse')} />
        <HubRow emoji="brain" title="비슷한 뜻" sub="가까운 뜻 구분하기" onClick={() => go('confuse-meaning')} />
      </HubGroup>
      <HubGroup title="문장">
        <HubRow coach="tour-compose" emoji="memo" title={d ? `문장 만들기, 약 ${d.compose.min}분` : '문장 만들기'} sub={d?.compose.today ? `오늘 ${d.compose.today}판 했어요` : '한글 뜻을 보고 영어 문장 만들기'} onClick={() => go('compose')} />
        <HubRow emoji="light-bulb" title="해석 연습" sub="문장 뜻 떠올리기" onClick={() => go('translate')} />
        <HubRow emoji="open-book" title="재미있는 지문" sub={d ? `${d.reading.read}/${d.reading.total} 읽음, ${d.reading.next.hook}` : ' '} onClick={() => go('reading')} />
        {d?.s.speakTrain && <HubRow emoji="🗣️" title="사진 보고 말하기" sub="답 틀 네 문장을 듣고 따라 말하기" onClick={() => go('speak')} />}
      </HubGroup>
      <HubGroup title="단어 고르기">
        <HubRow emoji="check-mark-button" title="아는 단어 거르기" sub={d ? (d.unscreened ? `남은 ${d.unscreened.toLocaleString()}개` : '다 걸렀어요') : ' '} onClick={() => go('screening')} />
        <HubRow emoji="📏" title="어휘량 재기" sub={d?.s.myGrade ? `내 수준 ${d.s.myGrade}` : d?.lastPlacement ? `${d.lastPlacement.startLevel}부터` : '몇 단어쯤 아는지 재 봐요'} onClick={() => go('placement')} />
        <HubRow emoji="➕" title="단어 추가" sub={d?.mine ? `내 단어 ${d.mine}개` : '모르는 단어 담기'} onClick={() => go('add')} />
      </HubGroup>
      <TourCoach id="tour-practice" when={!!d} />
    </HubScreen>
  )
}

export function HearHub({ go, onHome }: { go: Go; onHome: () => void }) {
  useBackGuard(onHome)
  useScrollMemory('hear', true)
  return (
    <HubScreen title="듣기" sub="귀로 하는 공부" onSettings={() => go('settings')}>
      <HubGroup title="틀어 두기">
        <HubRow coach="tour-listen" emoji="headphone" title="듣기 모드" sub="단어, 뜻, 예문을 읽어 줘요. 화면을 꺼도 들려요" onClick={() => go('listen')} />
        <div data-coach="tour-radio" className="flex flex-col">
          <RadioHomeCard variant="entry" onOpen={() => go('radio')} />
        </div>
      </HubGroup>
      <HubGroup title="귀 훈련">
        <div data-coach="tour-sound" className="flex flex-col">
          <SoundHomeCard onOpen={() => go('sound')} />
        </div>
      </HubGroup>
      <TourCoach id="tour-hear" when />
    </HubScreen>
  )
}

export function RecordsHub({ go, onHome }: { go: Go; onHome: () => void }) {
  const d = useHub('records', onHome)
  return (
    <HubScreen title="기록" sub="지금까지 한 것" onSettings={() => go('settings')}>
      <HubGroup title="내 실력">
        <HubRow coach="tour-stats" emoji="chart-increasing" title="학습 통계" sub="날마다 푼 카드, 정답률, 어휘력 예상" onClick={() => go('stats')} />
        <HubRow coach="tour-rank" emoji="1st-place-medal" title="내 어휘 위치" sub="등급과 DET 응시자 중 상위 몇 %" onClick={() => go('rank')} />
      </HubGroup>
      <HubGroup title="단어">
        <HubRow emoji="card-index-dividers" title="단어장" sub={d?.mine ? `내가 넣은 단어 ${d.mine}개 포함` : '모든 단어 찾아보기, 고치기'} onClick={() => go('words')} />
        <HubRow emoji="🙋" title="고른 단어" sub={d ? `알아요 ${d.picked.known}, 외울게요 ${d.picked.learn}` : ' '} onClick={() => go('decisions')} />
        {d?.dex && <HubRow emoji="gem-stone" title="단어 카드 도감" sub={d.dex.faded ? `빛이 바랜 카드 ${d.dex.faded}장, 닦아 줄까요?` : `모은 카드 ${d.dex.total}장`} onClick={() => go('dex')} />}
      </HubGroup>
      <TourCoach id="tour-records" when={!!d} />
    </HubScreen>
  )
}
