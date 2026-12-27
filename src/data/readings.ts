/*
 * 재미있는 지문: 신기하지만 사실인 이야기를 읽으며 해석하는 과정을 익힌다 (DET 읽기 대비).
 * - en 안의 [단어] 또는 [모양|기본형] 은 누르면 단어장 뜻이 나오는 핵심 단어
 * - chunks: 끊어 읽기 (영어 덩어리, 그 덩어리의 뜻) — 앞에서부터 차례로 이해하는 연습
 * - tip: 구문 한 줄 (DET 지문에 자주 나오는 꼴)
 * - br: 이 문장부터 새 문단
 * - quiz: DET 「Interactive Reading」 형식 — 빈칸 글자 채우기(ctest 문장), 요지 고르기, 제목 고르기
 *   (제목 정답은 위 제목을 그대로 쓰지 않고 바꿔 쓴 말로 — 보고 고르지 않도록)
 * 모두 앱에서 직접 쓴 글이다. 사실은 널리 알려진 연구·기록만 쓰고, 정설이 아닌 건 「~로 보인다」로 적었다.
 */
import { MORE_READINGS_A } from './readings-more-a'
import { MORE_READINGS_B } from './readings-more-b'
import { MORE_READINGS_C } from './readings-more-c'
import { MORE_READINGS_D } from './readings-more-d'
import { MORE_READINGS_E } from './readings-more-e'
import { MORE_READINGS_F } from './readings-more-f'

export interface ReadSentence {
  en: string
  ko: string
  chunks: [string, string][]
  tip?: string
  br?: boolean
}

export interface Choice {
  q: string
  options: string[]
  answer: number
}

export interface Reading {
  id: string
  title: string
  ko: string
  hook: string
  level: 'B2' | 'C1'
  topic: '동물' | '우주' | '역사' | '과학' | '자연'
  /** 밑줄 단어의 이 글 속 뜻 — 기본형: '품사:뜻' */
  gloss: Record<string, string>
  sentences: ReadSentence[]
  quiz: { ctest: number[]; idea: Choice; title: Choice }
}

/** 처음 쓴 지문 (12/6~12/10) */
const BASE_READINGS: Reading[] = [
  {
    id: 'octopus-hearts',
    title: 'Three Hearts and Blue Blood',
    ko: '심장 셋, 파란 피',
    hook: '문어는 심장이 셋이고 피가 파랗다고요?',
    level: 'B2',
    topic: '동물',
    gloss: {
      pump: 'v:(펌프처럼) 뿜어 보내다',
      oxygen: 'n:산소',
      strangely: 'adv:이상하게도',
      explain: 'v:설명하다',
      prefer: 'v:더 좋아하다',
      unusual: 'adj:특이한, 흔치 않은',
      protein: 'n:단백질',
      survive: 'v:살아남다',
    },
    sentences: [
      {
        en: 'An octopus has three hearts, and each one has its own job.',
        ko: '문어는 심장이 셋이고, 심장마다 맡은 일이 따로 있다.',
        chunks: [
          ['An octopus has three hearts,', '문어는 심장이 셋이다'],
          ['and each one has its own job.', '그리고 저마다 자기 일이 있다'],
        ],
        tip: 'each one: 「하나하나 모두」. 뒤에 단수 동사 has가 온다.',
      },
      {
        en: 'Two of them [pump] blood through the gills, where the animal picks up [oxygen] from the water.',
        ko: '그중 둘은 아가미로 피를 보내고, 문어는 그 아가미에서 물속 산소를 얻는다.',
        chunks: [
          ['Two of them pump blood', '그중 둘은 피를 뿜어 보낸다'],
          ['through the gills,', '아가미를 거쳐'],
          ['where the animal picks up oxygen', '거기서 그 동물은 산소를 얻는다'],
          ['from the water.', '물에서'],
        ],
        tip: '장소 뒤의 , where ~ 는 「그곳에서 ~」라고 앞에서부터 이어 읽는다.',
      },
      {
        en: 'The third heart sends that oxygen-rich blood to the rest of the body.',
        ko: '셋째 심장은 산소가 풍부해진 그 피를 몸의 나머지 부분으로 보낸다.',
        chunks: [
          ['The third heart sends', '셋째 심장은 보낸다'],
          ['that oxygen-rich blood', '산소가 풍부한 그 피를'],
          ['to the rest of the body.', '몸의 나머지로'],
        ],
        tip: '명사-rich: 「~이 풍부한」 (vitamin-rich, protein-rich).',
      },
      {
        en: '[Strangely|strangely], this main heart stops beating while the octopus swims, which may [explain] why these animals [prefer] crawling to swimming.',
        ko: '이상하게도 이 주 심장은 문어가 헤엄치는 동안 뛰기를 멈추는데, 문어가 헤엄보다 기어 다니기를 좋아하는 까닭이 이것일지 모른다.',
        chunks: [
          ['Strangely,', '이상하게도'],
          ['this main heart stops beating', '이 주 심장은 뛰기를 멈춘다'],
          ['while the octopus swims,', '문어가 헤엄치는 동안'],
          ['which may explain', '그리고 이것이 설명해 줄지 모른다'],
          ['why these animals prefer crawling to swimming.', '왜 이 동물이 헤엄보다 기기를 좋아하는지'],
        ],
        tip: ', which는 앞 문장 전체를 받는다 (「그리고 그 사실이」). prefer A to B: B보다 A를 좋아하다.',
      },
      {
        br: true,
        en: 'Their blood is also [unusual]: it is blue rather than red.',
        ko: '피도 특이하다. 빨간색이 아니라 파란색이다.',
        chunks: [
          ['Their blood is also unusual:', '그들의 피도 특이하다'],
          ['it is blue rather than red.', '빨갛기보다는 파랗다'],
        ],
        tip: '콜론(:) 뒤는 앞말을 풀어 주는 설명. A rather than B: B가 아니라 A.',
      },
      {
        en: 'Instead of iron, it uses a copper-based [protein] called hemocyanin to carry oxygen.',
        ko: '철 대신 헤모시아닌이라는 구리 기반 단백질로 산소를 나른다.',
        chunks: [
          ['Instead of iron,', '철 대신'],
          ['it uses a copper-based protein', '그것은 구리 기반 단백질을 쓴다'],
          ['called hemocyanin', '헤모시아닌이라고 불리는'],
          ['to carry oxygen.', '산소를 나르려고'],
        ],
        tip: '명사 + called ~: 「~라고 불리는」 (과거분사가 뒤에서 꾸밈).',
      },
      {
        en: 'Hemocyanin works better than iron-based blood in cold water with little oxygen, which helps octopuses [survive] in the deep sea.',
        ko: '헤모시아닌은 산소가 적은 차가운 물에서 철 기반 피보다 잘 작동해, 문어가 깊은 바다에서 살아남도록 돕는다.',
        chunks: [
          ['Hemocyanin works better', '헤모시아닌은 더 잘 작동한다'],
          ['than iron-based blood', '철 기반 피보다'],
          ['in cold water with little oxygen,', '산소가 적은 차가운 물에서'],
          ['which helps octopuses survive', '그리고 이것이 문어가 살아남도록 돕는다'],
          ['in the deep sea.', '깊은 바다에서'],
        ],
        tip: 'little + 셀 수 없는 명사 = 「거의 없는」 (a little은 「조금 있는」).',
      },
    ],
    quiz: {
      ctest: [1, 2],
      idea: {
        q: 'What is the passage mainly about?',
        options: [
          'How octopuses catch food in deep water',
          'The unusual hearts and blood of octopuses',
          'Why iron is important for all animals',
          'Why octopuses are such fast swimmers',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['The Fastest Swimmer in the Sea', 'An Animal With Extra Hearts and Unusual Blood', 'How Iron Keeps Sea Animals Warm in Deep Water', 'Life in Shallow Water'],
        answer: 1,
      },
    },
  },
  {
    id: 'wombat-cubes',
    title: 'Why Wombats Make Cubes',
    ko: '웜뱃은 왜 네모난 똥을 눌까',
    hook: '정육면체 똥을 누는 동물이 있어요. 비밀은 장에 있었어요.',
    level: 'C1',
    topic: '동물',
    gloss: {
      produce: 'v:만들어 내다, 생산하다',
      assume: 'v:(사실이라고) 짐작하다',
      examine: 'v:자세히 살피다, 조사하다',
      stiff: 'adj:뻣뻣한, 딱딱한',
      flexible: 'adj:유연한, 잘 휘는',
      curiosity: 'n:신기한 것; 호기심',
      mark: 'v:표시하다',
      territory: 'n:영역, 영토',
      award: 'n:상',
    },
    sentences: [
      {
        en: 'Wombats, the stocky marsupials of Australia, are the only animals known to [produce] cube-shaped droppings.',
        ko: '오스트레일리아의 땅딸막한 유대류 웜뱃은 정육면체 모양의 똥을 누는 것으로 알려진 유일한 동물이다.',
        chunks: [
          ['Wombats,', '웜뱃은'],
          ['the stocky marsupials of Australia,', '오스트레일리아의 땅딸막한 유대류인데'],
          ['are the only animals', '유일한 동물이다'],
          ['known to produce cube-shaped droppings.', '정육면체 똥을 누는 것으로 알려진'],
        ],
        tip: '쉼표 사이의 명사는 앞 명사를 다시 설명하는 동격. 건너뛰고 Wombats ... are를 먼저 잡자.',
      },
      {
        en: 'For years, scientists [assumed|assume] the shape must come from the way the waste leaves the body, but the truth turned out to be more surprising.',
        ko: '과학자들은 오랫동안 그 모양이 몸 밖으로 나오는 방식 때문이라고 짐작했지만, 진실은 더 놀라웠다.',
        chunks: [
          ['For years,', '오랫동안'],
          ['scientists assumed', '과학자들은 짐작했다'],
          ['the shape must come from', '그 모양이 ~에서 나오는 게 틀림없다고'],
          ['the way the waste leaves the body,', '배설물이 몸을 떠나는 방식'],
          ['but the truth turned out to be more surprising.', '하지만 진실은 더 놀라운 것으로 드러났다'],
        ],
        tip: 'turn out to be ~: 「(알고 보니) ~로 드러나다」. DET 지문 단골.',
      },
      {
        en: 'In 2018, a team of researchers [examined|examine] wombat intestines and found that the walls stretch unevenly.',
        ko: '2018년 한 연구팀이 웜뱃의 장을 살펴보고, 장벽이 고르지 않게 늘어난다는 사실을 알아냈다.',
        chunks: [
          ['In 2018,', '2018년에'],
          ['a team of researchers examined wombat intestines', '한 연구팀이 웜뱃의 장을 살폈다'],
          ['and found that', '그리고 ~라는 것을 알아냈다'],
          ['the walls stretch unevenly.', '장벽이 고르지 않게 늘어난다'],
        ],
      },
      {
        en: 'Some sections are [stiff] while others are [flexible], and as the waste moves slowly through, these differences press it into flat sides and sharp corners.',
        ko: '어떤 부분은 뻣뻣하고 어떤 부분은 말랑해서, 배설물이 천천히 지나가는 동안 이 차이가 납작한 면과 뾰족한 모서리를 만든다.',
        chunks: [
          ['Some sections are stiff', '어떤 부분은 뻣뻣하다'],
          ['while others are flexible,', '반면 다른 부분은 유연하다'],
          ['and as the waste moves slowly through,', '그리고 배설물이 천천히 지나가는 동안'],
          ['these differences press it', '이 차이가 그것을 눌러'],
          ['into flat sides and sharp corners.', '납작한 면과 뾰족한 모서리로 만든다'],
        ],
        tip: 'Some ~ while others ~: 「어떤 것은 ~, 다른 것은 ~」 대조. 여기서 while은 「동안」이 아니라 「반면」.',
      },
      {
        br: true,
        en: 'The cubes are not just a [curiosity].',
        ko: '이 네모난 똥은 그저 신기한 것만이 아니다.',
        chunks: [['The cubes are not just a curiosity.', '그 정육면체는 그저 신기한 것이 아니다']],
        tip: 'not just ~: 「단지 ~만이 아니다」. 다음 문장에 진짜 하고 싶은 말이 온다는 신호.',
      },
      {
        en: 'Wombats leave them on rocks and logs to [mark] their [territory], and many biologists believe the flat sides stop them from rolling away.',
        ko: '웜뱃은 바위나 통나무 위에 이걸 남겨 영역을 표시하는데, 많은 생물학자는 납작한 면 덕분에 굴러떨어지지 않는다고 본다.',
        chunks: [
          ['Wombats leave them on rocks and logs', '웜뱃은 그것을 바위와 통나무 위에 남긴다'],
          ['to mark their territory,', '자기 영역을 표시하려고'],
          ['and many biologists believe', '그리고 많은 생물학자는 믿는다'],
          ['the flat sides stop them from rolling away.', '납작한 면이 그것이 굴러가지 않게 막는다고'],
        ],
        tip: 'stop A from ~ing: A가 ~하지 못하게 막다 (prevent A from ~ing와 같다).',
      },
      {
        en: 'The research even won an Ig Nobel Prize, an [award] for studies that first make people laugh and then make them think.',
        ko: '이 연구는 이그노벨상까지 받았다. 사람들을 먼저 웃게 하고 그다음 생각하게 만드는 연구에 주는 상이다.',
        chunks: [
          ['The research even won an Ig Nobel Prize,', '그 연구는 이그노벨상까지 받았다'],
          ['an award for studies', '연구에 주는 상인데'],
          ['that first make people laugh', '먼저 사람들을 웃게 하고'],
          ['and then make them think.', '그다음 생각하게 만드는'],
        ],
        tip: 'make + 사람 + 동사원형: 「~하게 만들다」 (make people laugh).',
      },
    ],
    quiz: {
      ctest: [2, 3],
      idea: {
        q: 'What is the passage mainly about?',
        options: [
          'Why wombats are in danger in Australia',
          'How wombats use rocks and logs to build burrows',
          'How and why wombats produce cube-shaped droppings',
          'Why the Ig Nobel Prize is given to funny studies',
        ],
        answer: 2,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['Australia’s Strangest Prize', 'The Secret Behind Square Droppings', 'Animals That Live Underground', 'How Australian Animals Protect Their Territory'],
        answer: 1,
      },
    },
  },
  {
    id: 'venus-day',
    title: 'A Spin Longer Than a Year',
    ko: '1년보다 긴 한 바퀴',
    hook: '금성은 한 바퀴 도는 데 1년보다 오래 걸려요. 해도 서쪽에서 떠요.',
    level: 'B2',
    topic: '우주',
    gloss: {
      spin: 'v:돌다, 회전하다',
      axis: 'n:(회전) 축',
      travel: 'v:이동하다, (궤도를) 돌다',
      opposite: 'adj:반대의',
      direction: 'n:방향',
      combination: 'n:조합, 결합',
      theory: 'n:이론, 학설',
      collision: 'n:충돌',
      original: 'adj:원래의, 처음의',
    },
    sentences: [
      {
        en: 'On Earth, a day is much shorter than a year, but on Venus things work very differently.',
        ko: '지구에서는 하루가 1년보다 훨씬 짧지만, 금성에서는 사정이 아주 다르다.',
        chunks: [
          ['On Earth,', '지구에서는'],
          ['a day is much shorter than a year,', '하루가 1년보다 훨씬 짧다'],
          ['but on Venus things work very differently.', '하지만 금성에서는 아주 다르게 돌아간다'],
        ],
        tip: 'much + 비교급: 「훨씬 ~한」 (very는 비교급 앞에 쓰지 않는다).',
      },
      {
        en: 'Venus [spins|spin] so slowly that one full turn on its [axis] takes about 243 Earth days.',
        ko: '금성은 아주 느리게 자전해서, 축을 중심으로 한 바퀴 도는 데 지구 날짜로 약 243일이 걸린다.',
        chunks: [
          ['Venus spins so slowly', '금성은 너무 느리게 돌아서'],
          ['that one full turn on its axis', '축을 따라 한 바퀴 도는 것이'],
          ['takes about 243 Earth days.', '지구 날로 약 243일 걸린다'],
        ],
        tip: 'so ~ that ...: 「너무 ~해서 …하다」. that 앞에서 끊고 결과를 기다리며 읽는다.',
      },
      {
        en: 'Yet it [travels|travel] around the Sun in only about 225 Earth days.',
        ko: '그런데 해를 한 바퀴 도는 데는 약 225일밖에 걸리지 않는다.',
        chunks: [
          ['Yet', '그런데도'],
          ['it travels around the Sun', '그것은 해 둘레를 돈다'],
          ['in only about 225 Earth days.', '지구 날로 겨우 225일 만에'],
        ],
        tip: '문장 앞 Yet = However. 앞과 반대되는 내용이 온다.',
      },
      {
        en: 'In other words, Venus takes longer to spin once than to circle the Sun.',
        ko: '다시 말해 금성은 해를 한 바퀴 도는 것보다 제자리에서 한 바퀴 도는 데 더 오래 걸린다.',
        chunks: [
          ['In other words,', '다시 말해'],
          ['Venus takes longer to spin once', '금성은 한 번 자전하는 데 더 오래 걸린다'],
          ['than to circle the Sun.', '해를 한 바퀴 도는 것보다'],
        ],
        tip: 'In other words: 앞말을 쉽게 다시 말할 때. 요지 문제의 힌트가 자주 숨어 있다.',
      },
      {
        br: true,
        en: 'To make things even stranger, Venus spins in the [opposite] [direction] to most planets, so the Sun rises in the west and sets in the east.',
        ko: '더 이상한 건, 금성이 대부분의 행성과 반대 방향으로 돈다는 점이다. 그래서 해가 서쪽에서 떠서 동쪽으로 진다.',
        chunks: [
          ['To make things even stranger,', '일을 더욱 이상하게 만드는 건'],
          ['Venus spins in the opposite direction', '금성이 반대 방향으로 돈다'],
          ['to most planets,', '대부분의 행성과'],
          ['so the Sun rises in the west', '그래서 해가 서쪽에서 뜬다'],
          ['and sets in the east.', '그리고 동쪽으로 진다'],
        ],
        tip: 'even + 비교급: 「훨씬 더 ~」. 맨 앞 To ~ 는 「~하자면」 정도로 가볍게.',
      },
      {
        en: 'Because of this odd [combination], the time from one sunrise to the next is about 117 Earth days.',
        ko: '이 특이한 조합 때문에, 해가 한 번 뜨고 다음에 다시 뜨기까지는 지구 날로 약 117일이 걸린다.',
        chunks: [
          ['Because of this odd combination,', '이 특이한 조합 때문에'],
          ['the time from one sunrise to the next', '한 번 해가 뜬 뒤 다음 해돋이까지의 시간은'],
          ['is about 117 Earth days.', '지구 날로 약 117일이다'],
        ],
      },
      {
        en: 'Scientists are still not sure why; one [theory] is that a huge [collision] long ago knocked the planet off its [original] course.',
        ko: '왜 그런지는 아직 확실하지 않다. 오래전 거대한 충돌이 금성을 원래 궤도에서 밀어냈다는 이론이 하나 있다.',
        chunks: [
          ['Scientists are still not sure why;', '과학자들은 아직 왜인지 확실히 모른다'],
          ['one theory is that', '한 이론은 ~라는 것이다'],
          ['a huge collision long ago', '오래전 거대한 충돌이'],
          ['knocked the planet off its original course.', '그 행성을 원래 길에서 밀어냈다'],
        ],
        tip: '세미콜론(;)은 마침표와 쉼표 사이. 두 문장을 이어 「그리고/그래서」 느낌으로 읽는다.',
      },
    ],
    quiz: {
      ctest: [1, 2],
      idea: {
        q: 'What is the passage mainly about?',
        options: [
          'Why Venus is the hottest planet',
          'The unusual way Venus spins and moves',
          'How a huge collision destroyed one side of Venus',
          'Why a year on Venus is longer than a year on Earth',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['The Planet With Two Moons', 'A Planet That Turns Slowly and Backwards', 'The Planet That Crashed Into Another World', 'Earth’s Closest Star'],
        answer: 1,
      },
    },
  },
  {
    id: 'cleopatra-moon',
    title: 'Closer to the Moon Landing',
    ko: '피라미드보다 달 착륙에 가까운 클레오파트라',
    hook: '클레오파트라는 피라미드를 지은 사람들보다 달에 간 우주인과 시대가 더 가까워요.',
    level: 'B2',
    topic: '역사',
    gloss: {
      distant: 'adj:먼, 멀리 떨어진',
      era: 'n:시대',
      astonishing: 'adj:놀라운 (astonishingly: 놀랄 만큼)',
      ruler: 'n:통치자',
      roughly: 'adv:대략',
      ancient: 'adj:고대의, 아주 오래된',
      monument: 'n:기념물, 유적',
      remind: 'v:일깨우다, 생각나게 하다',
      picture: 'v:머릿속에 그리다, 상상하다',
    },
    sentences: [
      {
        en: 'Ancient Egypt often feels like one [distant] [era], but it lasted an [astonishingly|astonishing] long time.',
        ko: '고대 이집트는 흔히 먼 옛날의 한 시대처럼 느껴지지만, 놀라울 만큼 오래 이어졌다.',
        chunks: [
          ['Ancient Egypt often feels like', '고대 이집트는 흔히 ~처럼 느껴진다'],
          ['one distant era,', '하나의 먼 시대'],
          ['but it lasted an astonishingly long time.', '하지만 놀랄 만큼 오래 이어졌다'],
        ],
        tip: 'feel like + 명사: 「~처럼 느껴지다」. 부사 astonishingly가 형용사 long을 꾸민다.',
      },
      {
        en: 'The Great Pyramid of Giza was built around 2560 BC.',
        ko: '기자의 대피라미드는 기원전 2560년 무렵 지어졌다.',
        chunks: [
          ['The Great Pyramid of Giza was built', '기자의 대피라미드는 지어졌다'],
          ['around 2560 BC.', '기원전 2560년 무렵'],
        ],
      },
      {
        en: 'Cleopatra, the last active [ruler] of ancient Egypt, died in 30 BC, [roughly] 2,500 years later.',
        ko: '고대 이집트의 실질적인 마지막 통치자 클레오파트라는 기원전 30년, 그러니까 약 2,500년 뒤에 죽었다.',
        chunks: [
          ['Cleopatra,', '클레오파트라는'],
          ['the last active ruler of ancient Egypt,', '고대 이집트의 실질적인 마지막 통치자인데'],
          ['died in 30 BC,', '기원전 30년에 죽었다'],
          ['roughly 2,500 years later.', '대략 2,500년 뒤에'],
        ],
        tip: 'roughly = about = approximately. 숫자 앞 「대략」 표현은 바꿔 쓰기 문제로 잘 나온다.',
      },
      {
        en: 'The first Moon landing took place in 1969, about 2,000 years after her death.',
        ko: '첫 달 착륙은 1969년, 그녀가 죽고 약 2,000년 뒤에 일어났다.',
        chunks: [
          ['The first Moon landing took place in 1969,', '첫 달 착륙은 1969년에 일어났다'],
          ['about 2,000 years after her death.', '그녀가 죽고 약 2,000년 뒤'],
        ],
        tip: 'take place = happen. 계획된 행사, 사건에 자주 쓴다.',
      },
      {
        br: true,
        en: 'This means Cleopatra lived closer in time to astronauts walking on the Moon than to the builders of the Great Pyramid.',
        ko: '즉 클레오파트라는 대피라미드를 지은 사람들보다 달 위를 걸은 우주인과 시대가 더 가까웠다.',
        chunks: [
          ['This means', '이것은 ~라는 뜻이다'],
          ['Cleopatra lived closer in time', '클레오파트라가 시간상 더 가까이 살았다'],
          ['to astronauts walking on the Moon', '달 위를 걷는 우주인에게'],
          ['than to the builders of the Great Pyramid.', '대피라미드를 지은 사람들보다'],
        ],
        tip: 'closer to A than to B: 비교 대상 A, B 앞에 같은 전치사 to가 짝을 이룬다.',
      },
      {
        en: 'For her, the pyramids were already [ancient] [monuments|monument], older to her than the Roman Colosseum is to us.',
        ko: '그녀에게 피라미드는 이미 오래된 유적이었다. 우리에게 로마 콜로세움이 오래된 것보다 더 오래된.',
        chunks: [
          ['For her,', '그녀에게'],
          ['the pyramids were already ancient monuments,', '피라미드는 이미 고대 유적이었다'],
          ['older to her', '그녀에게 더 오래된'],
          ['than the Roman Colosseum is to us.', '로마 콜로세움이 우리에게 그런 것보다'],
        ],
      },
      {
        en: 'Facts like this [remind] us how hard it is to [picture] the true length of human history.',
        ko: '이런 사실은 인류 역사의 진짜 길이를 머릿속에 그리기가 얼마나 어려운지 일깨워 준다.',
        chunks: [
          ['Facts like this remind us', '이런 사실은 우리에게 일깨운다'],
          ['how hard it is', '얼마나 어려운지'],
          ['to picture the true length of human history.', '인류 역사의 진짜 길이를 떠올리는 것이'],
        ],
        tip: 'picture는 동사로 「머릿속에 그리다」 (imagine). 명사로만 알면 헷갈린다.',
      },
    ],
    quiz: {
      ctest: [2, 3],
      idea: {
        q: 'What is the main point of the passage?',
        options: [
          'Cleopatra was the most powerful ruler in the ancient world.',
          'Ancient Egyptian history covers a surprisingly long period.',
          'The Great Pyramid was built shortly before Cleopatra became ruler.',
          'The Colosseum is older than the pyramids.',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['How the Pyramids Were Built', 'The Last Queen’s Secret Tomb', 'How Long Ancient Egypt Really Lasted', 'The Astronauts Who Studied the Pyramids'],
        answer: 2,
      },
    },
  },
  {
    id: 'crow-faces',
    title: 'Crows Never Forget a Face',
    ko: '까마귀는 얼굴을 잊지 않는다',
    hook: '가면 쓴 사람에게 몇 년이 지나도 까마귀 떼가 소리를 질렀대요.',
    level: 'B2',
    topic: '동물',
    gloss: {
      experiment: 'n:실험',
      release: 'v:놓아주다, 풀어 주다',
      harm: 'v:해치다, 다치게 하다',
      gather: 'v:모이다',
      react: 'v:반응하다',
      suggest: 'v:(연구가) 보여 주다, 시사하다',
      recognize: 'v:알아보다',
      individual: 'adj:개개의, 하나하나의',
      knowledge: 'n:지식, 앎',
    },
    sentences: [
      {
        en: 'In a famous [experiment] in Seattle, researchers wore a scary rubber mask while they caught and [released|release] a few wild crows.',
        ko: '시애틀의 유명한 실험에서 연구자들은 무서운 고무 가면을 쓰고 야생 까마귀 몇 마리를 잡았다가 놓아주었다.',
        chunks: [
          ['In a famous experiment in Seattle,', '시애틀의 한 유명한 실험에서'],
          ['researchers wore a scary rubber mask', '연구자들은 무서운 고무 가면을 썼다'],
          ['while they caught and released', '그들이 잡았다가 놓아주는 동안'],
          ['a few wild crows.', '야생 까마귀 몇 마리를'],
        ],
      },
      {
        en: 'The birds were not [harmed|harm], but they clearly did not enjoy the experience.',
        ko: '새들은 다치지 않았지만, 그 경험을 분명 좋아하지는 않았다.',
        chunks: [
          ['The birds were not harmed,', '새들은 해를 입지 않았다'],
          ['but they clearly did not enjoy the experience.', '하지만 그 경험을 분명 좋아하지 않았다'],
        ],
      },
      {
        en: 'Afterwards, whenever someone walked through the area wearing the same mask, crows [gathered|gather] and screamed at the person.',
        ko: '그 뒤로 누군가 같은 가면을 쓰고 그곳을 지나가면, 까마귀들이 모여들어 그 사람에게 소리를 질렀다.',
        chunks: [
          ['Afterwards,', '그 뒤로'],
          ['whenever someone walked through the area', '누군가 그곳을 지나갈 때마다'],
          ['wearing the same mask,', '같은 가면을 쓰고'],
          ['crows gathered and screamed at the person.', '까마귀들이 모여 그 사람에게 소리 질렀다'],
        ],
        tip: 'whenever = every time. 뒤의 wearing ~ 은 「~을 쓴 채로」 (동시 상황).',
      },
      {
        en: 'Surprisingly, many of the crows that scolded the mask had never been caught themselves.',
        ko: '놀랍게도 가면을 보고 꾸짖은 까마귀 중 상당수는 자기가 잡혀 본 적이 없었다.',
        chunks: [
          ['Surprisingly,', '놀랍게도'],
          ['many of the crows', '까마귀 중 많은 수는'],
          ['that scolded the mask', '그 가면을 꾸짖은'],
          ['had never been caught themselves.', '자신은 한 번도 잡힌 적이 없었다'],
        ],
        tip: '주어가 길 때: many of the crows [that ~] had ... 처럼 that 절을 괄호로 묶고 동사 had를 찾는다.',
      },
      {
        br: true,
        en: 'They seem to have learned who was dangerous by watching other crows [react].',
        ko: '다른 까마귀들이 반응하는 걸 보고 누가 위험한지 배운 것으로 보인다.',
        chunks: [
          ['They seem to have learned', '그들은 배운 것 같다'],
          ['who was dangerous', '누가 위험한지'],
          ['by watching other crows react.', '다른 까마귀가 반응하는 걸 보고'],
        ],
        tip: 'seem to have p.p.: 「(과거에) ~한 것 같다」. watch + 대상 + 동사원형: ~가 …하는 걸 보다.',
      },
      {
        en: 'Years later, the reaction had not faded; in fact, it had spread to even more birds.',
        ko: '몇 년이 지나도 그 반응은 사그라지지 않았다. 오히려 더 많은 새에게 퍼졌다.',
        chunks: [
          ['Years later,', '몇 년 뒤에도'],
          ['the reaction had not faded;', '그 반응은 사그라지지 않았다'],
          ['in fact,', '실은'],
          ['it had spread to even more birds.', '더 많은 새에게 퍼져 있었다'],
        ],
        tip: 'in fact: 앞말보다 한 걸음 더 나아간 사실을 덧붙일 때.',
      },
      {
        en: 'The study [suggests|suggest] that crows can [recognize] [individual] human faces and pass that [knowledge] on.',
        ko: '이 연구는 까마귀가 사람 얼굴을 하나하나 알아보고, 그 지식을 서로에게 전한다는 것을 보여 준다.',
        chunks: [
          ['The study suggests', '그 연구는 보여 준다'],
          ['that crows can recognize individual human faces', '까마귀가 사람 얼굴을 하나하나 알아볼 수 있다는 것을'],
          ['and pass that knowledge on.', '그리고 그 지식을 전한다는 것을'],
        ],
        tip: 'pass A on: A를 (다음으로) 전하다. 목적어가 짧으면 pass it on처럼 사이에 들어간다.',
      },
    ],
    quiz: {
      ctest: [2, 3],
      idea: {
        q: 'What does the study suggest?',
        options: [
          'Crows are afraid of all humans.',
          'Wearing a rubber mask keeps people safe from wild crows.',
          'Crows remember faces and share that information.',
          'Crows attack only the people who have caught them before.',
        ],
        answer: 2,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['Birds That Remember Who Scared Them', 'How to Catch a Wild Crow Without Hurting It', 'The Best Masks for Halloween', 'Why Birds Fly South'],
        answer: 0,
      },
    },
  },
  {
    id: 'sharks-trees',
    title: 'Older Than Trees',
    ko: '나무보다 오래된 상어',
    hook: '지구에 나무가 생기기 전부터 상어는 바다를 헤엄쳤어요.',
    level: 'C1',
    topic: '자연',
    gloss: {
      appear: 'v:나타나다',
      roughly: 'adv:대략',
      fossil: 'n:화석',
      contrast: 'n:대조 (by contrast: 그와 달리)',
      evolve: 'v:진화하다',
      gap: 'n:차이, 틈',
      entire: 'adj:전체의',
      extinction: 'n:멸종',
      flexible: 'adj:유연한',
      varied: 'adj:다양한',
    },
    sentences: [
      {
        en: 'Sharks swam in the oceans long before the first trees [appeared|appear] on land.',
        ko: '상어는 땅에 첫 나무가 나타나기 훨씬 전부터 바다를 헤엄쳤다.',
        chunks: [
          ['Sharks swam in the oceans', '상어는 바다를 헤엄쳤다'],
          ['long before the first trees appeared on land.', '땅에 첫 나무가 나타나기 훨씬 전에'],
        ],
        tip: 'long before ~: 「~보다 훨씬 전에」. long이 시간의 길이를 강조한다.',
      },
      {
        en: 'The earliest shark-like fish date back [roughly] 450 million years, based mainly on [fossil] scales.',
        ko: '가장 이른 상어 비슷한 물고기는 주로 비늘 화석을 근거로 약 4억 5천만 년 전까지 거슬러 올라간다.',
        chunks: [
          ['The earliest shark-like fish', '가장 이른 상어 같은 물고기는'],
          ['date back roughly 450 million years,', '약 4억 5천만 년 전으로 거슬러 올라간다'],
          ['based mainly on fossil scales.', '주로 비늘 화석을 근거로 하면'],
        ],
        tip: 'date back (to) ~: 「~까지 거슬러 올라가다」. based on ~: 「~을 근거로」.',
      },
      {
        en: 'Trees, [by contrast|contrast], [evolved|evolve] around 385 million years ago.',
        ko: '반면 나무는 약 3억 8천5백만 년 전에 진화했다.',
        chunks: [
          ['Trees,', '나무는'],
          ['by contrast,', '그와 달리'],
          ['evolved around 385 million years ago.', '약 3억 8천5백만 년 전에 진화했다'],
        ],
        tip: 'by contrast / in contrast: 대조 신호. 앞 문장과 숫자, 성질을 견주게 된다.',
      },
      {
        en: 'That [gap] of tens of millions of years is far longer than the [entire] time humans have existed.',
        ko: '수천만 년이라는 그 차이는 인류가 존재해 온 시간 전체보다 훨씬 길다.',
        chunks: [
          ['That gap of tens of millions of years', '수천만 년이라는 그 차이는'],
          ['is far longer', '훨씬 더 길다'],
          ['than the entire time humans have existed.', '인류가 존재해 온 시간 전체보다'],
        ],
        tip: 'far + 비교급 = much + 비교급. tens of millions: 수천만.',
      },
      {
        br: true,
        en: 'Since then, sharks have survived several mass [extinctions|extinction], including the one that wiped out the dinosaurs.',
        ko: '그 뒤로 상어는 공룡을 없앤 대멸종을 포함해 여러 번의 대멸종에서 살아남았다.',
        chunks: [
          ['Since then,', '그 뒤로'],
          ['sharks have survived several mass extinctions,', '상어는 여러 번의 대멸종을 견뎌 냈다'],
          ['including the one', '그중에는 ~도 있다'],
          ['that wiped out the dinosaurs.', '공룡을 쓸어 없앤 그것'],
        ],
        tip: 'the one = the mass extinction. 앞 명사를 되풀이하지 않으려고 one을 쓴다.',
      },
      {
        en: 'Their success is often explained by a simple, [flexible] body plan and a [varied] diet.',
        ko: '상어가 이렇게 살아남은 까닭으로는 흔히 단순하고 유연한 몸 구조와 다양한 먹이가 꼽힌다.',
        chunks: [
          ['Their success is often explained', '그들의 성공은 흔히 설명된다'],
          ['by a simple, flexible body plan', '단순하고 유연한 몸 구조로'],
          ['and a varied diet.', '그리고 다양한 먹이로'],
        ],
        tip: 'is explained by ~: 수동태. 「~ 덕분이라고 본다」로 자연스럽게 옮긴다.',
      },
      {
        en: 'So the next time you see a shark, remember that you are looking at one of the planet’s oldest survivors.',
        ko: '그러니 다음에 상어를 보면, 지구에서 가장 오래 살아남은 생물 중 하나를 보고 있다는 걸 떠올려 보자.',
        chunks: [
          ['So the next time you see a shark,', '그러니 다음에 상어를 보면'],
          ['remember that', '~라는 걸 기억하라'],
          ['you are looking at one of the planet’s oldest survivors.', '지구에서 가장 오래된 생존자 중 하나를 보고 있다'],
        ],
        tip: 'the next time + 주어 + 동사: 「다음에 ~할 때」. 접속사처럼 쓴다.',
      },
    ],
    quiz: {
      ctest: [1, 2],
      idea: {
        q: 'What is the main idea of the passage?',
        options: [
          'Sharks have existed for longer than trees.',
          'Sharks first appeared on Earth after the dinosaurs died out.',
          'Sharks caused the dinosaurs to die out.',
          'Fossils of sharks are very rare.',
        ],
        answer: 0,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['The First Forests', 'How Dinosaurs Disappeared', 'Ancient Survivors of the Sea', 'What Sharks Taught Us About Trees'],
        answer: 2,
      },
    },
  },
  {
    id: 'honey-forever',
    title: 'The Food That Never Goes Bad',
    ko: '상하지 않는 음식, 꿀',
    hook: '이집트 무덤에서 나온 수천 년 된 꿀, 아직 먹을 수 있었대요.',
    level: 'B2',
    topic: '과학',
    gloss: {
      extremely: 'adv:극도로, 아주',
      archaeologist: 'n:고고학자',
      tomb: 'n:무덤',
      rot: 'v:썩다',
      contain: 'v:들어 있다, 함유하다',
      bacteria: 'n:세균, 박테리아',
      acidic: 'adj:산성의',
      produce: 'v:만들어 내다',
      seal: 'v:밀봉하다',
    },
    sentences: [
      {
        en: 'Most food goes bad within days or weeks, but honey can last for an [extremely] long time.',
        ko: '대부분의 음식은 며칠이나 몇 주 안에 상하지만, 꿀은 아주 오래 간다.',
        chunks: [
          ['Most food goes bad', '대부분의 음식은 상한다'],
          ['within days or weeks,', '며칠이나 몇 주 안에'],
          ['but honey can last for an extremely long time.', '하지만 꿀은 아주 오래 갈 수 있다'],
        ],
        tip: 'go bad: 「상하다」. 이때 go는 「~하게 되다」 (go wrong, go missing).',
      },
      {
        en: '[Archaeologists|archaeologist] exploring ancient Egyptian [tombs|tomb] have found pots of honey that are thousands of years old.',
        ko: '고대 이집트 무덤을 조사하던 고고학자들은 수천 년 된 꿀단지를 발견했다.',
        chunks: [
          ['Archaeologists exploring ancient Egyptian tombs', '고대 이집트 무덤을 탐사하던 고고학자들은'],
          ['have found pots of honey', '꿀단지를 찾아냈다'],
          ['that are thousands of years old.', '수천 년 된'],
        ],
        tip: '명사 + ~ing (Archaeologists exploring ...): 「~하는/하던 명사」. 동사는 have found.',
      },
      {
        en: 'The honey had not [rotted|rot], and reports suggest it was still safe to eat.',
        ko: '꿀은 썩지 않았고, 여전히 먹어도 안전했다고 전해진다.',
        chunks: [
          ['The honey had not rotted,', '꿀은 썩지 않았다'],
          ['and reports suggest', '그리고 보고에 따르면'],
          ['it was still safe to eat.', '여전히 먹어도 안전했다'],
        ],
        tip: 'reports suggest ~: 확실하지 않을 때 쓰는 조심스러운 표현. 단정하지 않는다는 신호.',
      },
      {
        br: true,
        en: 'The secret lies in its chemistry.',
        ko: '비밀은 꿀의 화학적 성질에 있다.',
        chunks: [['The secret lies in its chemistry.', '비밀은 그 화학 성질에 있다']],
        tip: 'lie in ~: 「~에 있다」 (원인, 핵심이 어디에 있는지). 다음 문장들이 그 설명.',
      },
      {
        en: 'Honey [contains|contain] very little water, so [bacteria] that try to grow in it quickly dry out and die.',
        ko: '꿀에는 물이 아주 적어서, 그 안에서 자라려는 세균은 금세 말라 죽는다.',
        chunks: [
          ['Honey contains very little water,', '꿀에는 물이 아주 적다'],
          ['so bacteria that try to grow in it', '그래서 그 안에서 자라려는 세균은'],
          ['quickly dry out and die.', '금세 말라 죽는다'],
        ],
      },
      {
        en: 'It is also slightly [acidic], and bees add an enzyme that slowly [produces|produce] tiny amounts of hydrogen peroxide, a natural germ killer.',
        ko: '꿀은 약간 산성이기도 하고, 벌이 넣는 효소가 천연 살균제인 과산화수소를 조금씩 만들어 낸다.',
        chunks: [
          ['It is also slightly acidic,', '그것은 약간 산성이기도 하다'],
          ['and bees add an enzyme', '그리고 벌은 효소를 넣는다'],
          ['that slowly produces tiny amounts of hydrogen peroxide,', '과산화수소를 조금씩 만들어 내는'],
          ['a natural germ killer.', '천연 살균제인'],
        ],
        tip: '문장 끝 쉼표 뒤 명사(a natural germ killer)는 바로 앞 명사를 풀이하는 동격.',
      },
      {
        en: 'As long as it is [sealed|seal] and kept dry, a jar of honey may outlast the person who bought it.',
        ko: '뚜껑을 닫고 습기만 막으면, 꿀 한 병이 그걸 산 사람보다 오래 남을지도 모른다.',
        chunks: [
          ['As long as it is sealed and kept dry,', '밀봉하고 마르게 두기만 하면'],
          ['a jar of honey may outlast', '꿀 한 병은 ~보다 오래갈지 모른다'],
          ['the person who bought it.', '그것을 산 사람'],
        ],
        tip: 'as long as ~: 「~하기만 하면」 (조건). out-+동사: ~보다 더 …하다 (outlast, outlive).',
      },
    ],
    quiz: {
      ctest: [4, 5],
      idea: {
        q: 'Why does honey last so long?',
        options: [
          'Because it is stored in cold places',
          'Because of its low water content and natural chemistry',
          'Because bacteria in the honey slowly produce a natural sugar',
          'Because ancient Egyptians added a special chemical to it',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['Why Honey Lasts for Thousands of Years', 'How Bees Helped Build the Egyptian Tombs', 'Treasures of the Pharaohs', 'Why Bacteria Love Sugar'],
        answer: 0,
      },
    },
  },
  {
    id: 'banana-berry',
    title: 'Bananas Are Berries',
    ko: '바나나는 베리, 딸기는 아니다',
    hook: '식물학자 눈에 바나나는 베리인데 딸기는 베리가 아니래요.',
    level: 'B2',
    topic: '과학',
    gloss: {
      strict: 'adj:엄격한',
      definition: 'n:정의',
      develop: 'v:자라다, 발달하다',
      contain: 'v:들어 있다',
      qualify: 'v:자격을 얻다, 해당하다',
      separate: 'adj:따로 된, 별개의',
      laboratory: 'n:실험실',
    },
    sentences: [
      {
        en: 'In everyday language, a berry is any small, sweet fruit, but botanists use a much [stricter|strict] [definition].',
        ko: '일상에서는 작고 달콤한 과일을 다 베리라고 부르지만, 식물학자들은 훨씬 엄격한 정의를 쓴다.',
        chunks: [
          ['In everyday language,', '일상 언어에서'],
          ['a berry is any small, sweet fruit,', '베리는 작고 단 과일이면 다 된다'],
          ['but botanists use a much stricter definition.', '하지만 식물학자는 훨씬 엄격한 정의를 쓴다'],
        ],
      },
      {
        en: 'To them, a true berry [develops|develop] from a single flower with one ovary and usually [contains|contain] several seeds inside.',
        ko: '그들에게 진짜 베리란 씨방이 하나인 꽃 한 송이에서 자라고, 대개 안에 씨가 여러 개 든 열매다.',
        chunks: [
          ['To them,', '그들에게'],
          ['a true berry develops from a single flower', '진짜 베리는 꽃 한 송이에서 자란다'],
          ['with one ovary', '씨방이 하나인'],
          ['and usually contains several seeds inside.', '그리고 대개 안에 씨가 여럿 있다'],
        ],
        tip: 'To them: 「그들 기준으로는」. 관점을 정해 주는 말이라 뒤 내용이 일반 상식과 다를 수 있다.',
      },
      {
        en: 'By this rule, bananas, grapes, tomatoes and even avocados count as berries.',
        ko: '이 기준대로라면 바나나, 포도, 토마토, 심지어 아보카도까지 베리에 들어간다.',
        chunks: [
          ['By this rule,', '이 규칙에 따르면'],
          ['bananas, grapes, tomatoes and even avocados', '바나나, 포도, 토마토, 심지어 아보카도도'],
          ['count as berries.', '베리로 친다'],
        ],
        tip: 'count as ~: 「~로 치다, ~에 들다」. 여기서 count는 「세다」가 아니다.',
      },
      {
        br: true,
        en: 'Strawberries, on the other hand, do not [qualify].',
        ko: '반면 딸기는 베리 자격이 없다.',
        chunks: [
          ['Strawberries,', '딸기는'],
          ['on the other hand,', '반면에'],
          ['do not qualify.', '자격이 안 된다'],
        ],
        tip: 'on the other hand: 대조 신호. 문장 중간에 쉼표로 끼워 넣기도 한다.',
      },
      {
        en: 'The tiny "seeds" on the outside of a strawberry are actually [separate] fruits, each holding its own seed.',
        ko: '딸기 겉에 붙은 작은 「씨」는 사실 하나하나가 씨를 품은 따로 된 열매다.',
        chunks: [
          ['The tiny "seeds"', '그 작은 「씨」들은'],
          ['on the outside of a strawberry', '딸기 겉에 있는'],
          ['are actually separate fruits,', '사실 따로 된 열매다'],
          ['each holding its own seed.', '저마다 자기 씨를 품은'],
        ],
        tip: '따옴표 친 "seeds": 흔히 그렇게 부르지만 사실은 아니라는 표시.',
      },
      {
        en: 'Scientists call the strawberry an accessory fruit, because most of the part we eat grows from the base of the flower rather than the ovary.',
        ko: '과학자들은 딸기를 헛열매라고 부른다. 우리가 먹는 부분 대부분이 씨방이 아니라 꽃받침 쪽 밑동에서 자라기 때문이다.',
        chunks: [
          ['Scientists call the strawberry an accessory fruit,', '과학자들은 딸기를 헛열매라 부른다'],
          ['because most of the part we eat', '왜냐하면 우리가 먹는 부분 대부분이'],
          ['grows from the base of the flower', '꽃의 밑동에서 자라기 때문이다'],
          ['rather than the ovary.', '씨방이 아니라'],
        ],
        tip: 'call A B: A를 B라고 부르다. the part [we eat]: 목적격 관계대명사가 빠진 꼴.',
      },
      {
        en: 'So when it comes to fruit, the names in the supermarket and the names in the [laboratory] often tell very different stories.',
        ko: '그러니 과일에 관해서라면, 마트에서 부르는 이름과 실험실에서 부르는 이름은 꽤 다른 이야기를 하곤 한다.',
        chunks: [
          ['So when it comes to fruit,', '그러니 과일에 관해서라면'],
          ['the names in the supermarket', '마트의 이름과'],
          ['and the names in the laboratory', '실험실의 이름은'],
          ['often tell very different stories.', '꽤 다른 이야기를 하곤 한다'],
        ],
        tip: 'when it comes to ~: 「~에 관해서라면」. to 뒤에는 명사나 ~ing.',
      },
    ],
    quiz: {
      ctest: [1, 2],
      idea: {
        q: 'What is the passage mainly about?',
        options: [
          'How strawberries grow from the base of a flower',
          'The scientific definition of a berry',
          'Why supermarkets sell so many bananas',
          'The health benefits of fruit',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['What Scientists Really Mean by “Berry”', 'A Trip to the Supermarket', 'The Sweetest Fruit in the World', 'Why Strawberries Are the Only Real Berries'],
        answer: 0,
      },
    },
  },
  {
    id: 'tardigrade-space',
    title: 'The Animal That Survived Space',
    ko: '우주에서 살아 돌아온 물곰',
    hook: '1mm도 안 되는 동물이 우주 공간에 열흘 동안 나갔다가 살아 돌아왔어요.',
    level: 'C1',
    topic: '동물',
    gloss: {
      extreme: 'adj:극한의, 극도의',
      resemble: 'v:닮다, 비슷하다',
      recover: 'v:회복하다, 되살아나다',
      resilience: 'n:버티는 힘, 회복력',
      expose: 'v:(위험 등에) 드러내다, 노출시키다',
      vacuum: 'n:진공',
      harsh: 'adj:혹독한, 가혹한',
      radiation: 'n:방사선',
    },
    sentences: [
      {
        en: 'Tardigrades, also known as water bears, are tiny animals less than a millimetre long that live almost everywhere, from mountain moss to the deep sea.',
        ko: '물곰이라고도 부르는 완보동물은 몸길이가 1mm도 안 되는 작은 동물로, 산의 이끼부터 깊은 바다까지 거의 어디에나 산다.',
        chunks: [
          ['Tardigrades,', '완보동물은'],
          ['also known as water bears,', '물곰이라고도 알려진'],
          ['are tiny animals less than a millimetre long', '1mm도 안 되는 작은 동물이다'],
          ['that live almost everywhere,', '거의 어디에나 사는'],
          ['from mountain moss to the deep sea.', '산의 이끼부터 깊은 바다까지'],
        ],
        tip: 'also known as ~: 「~라고도 알려진」. 쉼표 사이에 끼워 넣은 다른 이름.',
      },
      {
        en: 'They are famous for surviving [extreme] conditions that would kill almost any other creature.',
        ko: '이들은 다른 생물이라면 거의 다 죽을 만한 극한 환경에서도 살아남는 것으로 유명하다.',
        chunks: [
          ['They are famous for surviving extreme conditions', '그들은 극한 환경에서 살아남는 것으로 유명하다'],
          ['that would kill almost any other creature.', '다른 생물은 거의 다 죽일 만한'],
        ],
        tip: 'would: 「(실제로 겪는다면) ~할 것이다」. 가정의 느낌을 담는다.',
      },
      {
        en: 'When their surroundings dry out, they pull in their legs, lose almost all the water in their bodies and curl up into a state that [resembles|resemble] death.',
        ko: '주변이 마르면 다리를 집어넣고 몸속 물을 거의 다 내보낸 채 웅크려, 죽은 것과 비슷한 상태가 된다.',
        chunks: [
          ['When their surroundings dry out,', '주변이 마르면'],
          ['they pull in their legs,', '그들은 다리를 집어넣고'],
          ['lose almost all the water in their bodies', '몸속 물을 거의 다 잃고'],
          ['and curl up into a state', '웅크려 어떤 상태가 된다'],
          ['that resembles death.', '죽음을 닮은'],
        ],
        tip: 'A, B and C: 동사 셋(pull, lose, curl)이 같은 주어 they를 나눠 쓴다.',
      },
      {
        en: 'Once water returns, they can [recover] and carry on with their lives, sometimes after many years.',
        ko: '물이 다시 생기면 깨어나 원래대로 살아가는데, 여러 해가 지난 뒤에 깨어나기도 한다.',
        chunks: [
          ['Once water returns,', '일단 물이 돌아오면'],
          ['they can recover', '그들은 회복할 수 있다'],
          ['and carry on with their lives,', '그리고 삶을 이어 간다'],
          ['sometimes after many years.', '때로는 여러 해가 지난 뒤에도'],
        ],
        tip: 'Once + 주어 + 동사: 「일단 ~하면」. 여기서 once는 「한 번」이 아니다.',
      },
      {
        br: true,
        en: 'In 2007, European scientists put this [resilience] to the ultimate test by sending tardigrades into orbit around Earth.',
        ko: '2007년, 유럽 과학자들은 완보동물을 지구 궤도로 보내 이 버티는 힘을 끝까지 시험해 봤다.',
        chunks: [
          ['In 2007,', '2007년에'],
          ['European scientists put this resilience to the ultimate test', '유럽 과학자들은 이 버티는 힘을 최고의 시험대에 올렸다'],
          ['by sending tardigrades', '완보동물을 보내서'],
          ['into orbit around Earth.', '지구 궤도로'],
        ],
        tip: 'put A to the test: A를 시험해 보다. by ~ing: 「~해서, ~함으로써」 (방법).',
      },
      {
        en: 'For ten days, the animals were [exposed|expose] to the [vacuum] of space, and some even faced the Sun’s [harsh] [radiation] with no protection at all.',
        ko: '열흘 동안 이 동물들은 우주의 진공에 그대로 놓였고, 일부는 아무 보호막 없이 혹독한 태양 방사선까지 맞았다.',
        chunks: [
          ['For ten days,', '열흘 동안'],
          ['the animals were exposed to the vacuum of space,', '그 동물들은 우주의 진공에 노출되었다'],
          ['and some even faced the Sun’s harsh radiation', '그리고 일부는 태양의 혹독한 방사선까지 맞았다'],
          ['with no protection at all.', '아무 보호도 없이'],
        ],
        tip: 'be exposed to ~: 「~에 노출되다」. to 뒤에 위험한 대상이 온다.',
      },
      {
        en: 'Back on Earth, many of them woke up once they were given water, and some went on to lay eggs that hatched normally.',
        ko: '지구로 돌아와 물을 주자 상당수가 깨어났고, 그중 일부는 나중에 알까지 낳았는데 그 알도 제대로 부화했다.',
        chunks: [
          ['Back on Earth,', '지구로 돌아와서'],
          ['many of them woke up', '그중 많은 수가 깨어났다'],
          ['once they were given water,', '물을 받자'],
          ['and some went on to lay eggs', '그리고 일부는 이어서 알을 낳았다'],
          ['that hatched normally.', '정상적으로 부화한'],
        ],
        tip: 'go on to + 동사원형: 「(그다음에) 이어서 ~하다」.',
      },
    ],
    quiz: {
      ctest: [1, 2],
      idea: {
        q: 'What is the passage mainly about?',
        options: [
          'How tardigrades find food in the deep sea',
          'The extreme survival abilities of tardigrades',
          'Why European scientists send small animals into orbit',
          'How tardigrades move from the mountains down to the deep sea',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['Tiny Survivors of the Harshest Places', 'The Biggest Animals on Earth', 'A Short History of Space Travel', 'The First Animals Ever Born in Outer Space'],
        answer: 0,
      },
    },
  },
  {
    id: 'dolphin-sleep',
    title: 'Sleeping With Half a Brain',
    ko: '뇌 절반만 자는 돌고래',
    hook: '돌고래는 잘 때도 뇌 한쪽은 깨어 있어요. 숨을 쉬어야 하거든요.',
    level: 'B2',
    topic: '동물',
    gloss: {
      automatically: 'adv:저절로, 자동으로',
      conscious: 'adj:의식적인, 일부러 하는',
      drown: 'v:물에 빠져 죽다',
      remarkable: 'adj:놀라운, 주목할 만한',
      alert: 'adj:정신이 깨어 있는, 경계하는',
      predator: 'n:포식자',
      switch: 'v:바꾸다, 맞바꾸다',
    },
    sentences: [
      {
        en: 'Humans breathe [automatically], even in deep sleep, but dolphins have to make a [conscious] decision to take every breath.',
        ko: '사람은 깊이 잠들어도 저절로 숨을 쉬지만, 돌고래는 숨 한 번 쉴 때마다 스스로 마음먹어야 한다.',
        chunks: [
          ['Humans breathe automatically,', '사람은 저절로 숨 쉰다'],
          ['even in deep sleep,', '깊은 잠 속에서도'],
          ['but dolphins have to make a conscious decision', '하지만 돌고래는 의식적으로 결정해야 한다'],
          ['to take every breath.', '숨을 쉴 때마다'],
        ],
        tip: 'make a decision = decide. 앞의 형용사(conscious)가 어떤 결정인지 알려 준다.',
      },
      {
        en: 'This creates a serious problem: if a dolphin fell completely asleep, it could stop breathing and [drown].',
        ko: '이 때문에 심각한 문제가 생긴다. 돌고래가 완전히 잠들어 버리면 숨을 멈춰 물에 빠져 죽을 수도 있다.',
        chunks: [
          ['This creates a serious problem:', '이것이 심각한 문제를 만든다'],
          ['if a dolphin fell completely asleep,', '만약 돌고래가 완전히 잠든다면'],
          ['it could stop breathing', '숨 쉬기를 멈출 수 있다'],
          ['and drown.', '그리고 물에 빠져 죽을 수 있다'],
        ],
        tip: 'if + 과거형, could ~: 지금, 앞으로의 일을 가정하는 꼴. 과거 이야기가 아니다.',
      },
      {
        en: 'Their solution is [remarkable]: they rest only one half of the brain at a time.',
        ko: '이들의 해결책은 놀랍다. 한 번에 뇌의 절반만 쉬게 하는 것이다.',
        chunks: [
          ['Their solution is remarkable:', '그들의 해결책은 놀랍다'],
          ['they rest only one half of the brain', '뇌의 절반만 쉬게 한다'],
          ['at a time.', '한 번에'],
        ],
        tip: 'at a time: 「한 번에」. one at a time은 「하나씩」.',
      },
      {
        en: 'While one side sleeps, the other stays [alert] enough to control breathing and watch out for [predators|predator].',
        ko: '한쪽이 자는 동안 다른 쪽은 깨어 있어서, 숨을 조절하고 포식자가 오는지 살필 수 있다.',
        chunks: [
          ['While one side sleeps,', '한쪽이 자는 동안'],
          ['the other stays alert enough', '다른 쪽은 충분히 깨어 있다'],
          ['to control breathing', '숨을 조절할 만큼'],
          ['and watch out for predators.', '그리고 포식자를 경계할 만큼'],
        ],
        tip: '형용사 + enough to ~: 「~할 만큼 ...한」. enough는 형용사 뒤에 온다.',
      },
      {
        br: true,
        en: 'You can even see this in their eyes, because the eye linked to the waking half often stays open.',
        ko: '눈을 보면 이걸 알 수도 있다. 깨어 있는 쪽 뇌와 이어진 눈은 뜨고 있을 때가 많기 때문이다.',
        chunks: [
          ['You can even see this in their eyes,', '그들의 눈에서 이것을 볼 수도 있다'],
          ['because the eye linked to the waking half', '깨어 있는 절반과 이어진 눈이'],
          ['often stays open.', '자주 뜬 채로 있기 때문이다'],
        ],
        tip: 'the eye linked to ~: 과거분사 linked가 뒤에서 꾸민다 (「~에 연결된 눈」).',
      },
      {
        en: 'After a while, the two halves [switch] roles, so that each side gets the rest it needs.',
        ko: '얼마쯤 지나면 양쪽이 역할을 바꿔서, 저마다 필요한 만큼 쉰다.',
        chunks: [
          ['After a while,', '얼마 후'],
          ['the two halves switch roles,', '두 절반이 역할을 바꾼다'],
          ['so that each side gets', '그래서 각 쪽이 얻는다'],
          ['the rest it needs.', '필요한 휴식을'],
        ],
        tip: 'so that + 주어 + 동사: 「그래서 ~하도록」 (목적, 결과).',
      },
      {
        en: 'Some birds use a similar trick, keeping one eye open when they sleep at the edge of a group.',
        ko: '어떤 새들도 비슷한 요령을 쓴다. 무리 가장자리에서 잘 때는 한쪽 눈을 뜬 채로 잔다.',
        chunks: [
          ['Some birds use a similar trick,', '어떤 새들도 비슷한 요령을 쓴다'],
          ['keeping one eye open', '한쪽 눈을 뜬 채로'],
          ['when they sleep at the edge of a group.', '무리 가장자리에서 잘 때'],
        ],
        tip: 'keep + 목적어 + 형용사: 「~을 ...한 상태로 두다」 (keep one eye open).',
      },
    ],
    quiz: {
      ctest: [2, 3],
      idea: {
        q: 'What is the passage mainly about?',
        options: [
          'How dolphins and birds protect each other from predators',
          'Why dolphins are smarter than birds',
          'How dolphins sleep without stopping their breathing',
          'Why dolphins need more sleep than humans do',
        ],
        answer: 2,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['Dolphins in Danger', 'Half Asleep, Half Awake', 'The Fastest Animal in the Ocean', 'How Birds Find Their Way Home'],
        answer: 1,
      },
    },
  },
  {
    id: 'mars-sunset',
    title: 'Blue Sunsets on the Red Planet',
    ko: '붉은 행성의 파란 노을',
    hook: '화성은 낮 하늘이 불그스름하고, 해 질 녘엔 파랗게 물들어요.',
    level: 'B2',
    topic: '우주',
    gloss: {
      reverse: 'n:반대, 거꾸로인 것',
      atmosphere: 'n:대기',
      scatter: 'v:흩뿌리다, 흩어지게 하다',
      particle: 'n:(아주 작은) 알갱이, 입자',
      surround: 'v:둘러싸다',
      capture: 'v:(사진, 영상에) 담다, 포착하다',
    },
    sentences: [
      {
        en: 'On Earth, the sky is blue during the day and often turns orange and red as the Sun goes down.',
        ko: '지구에서는 낮 하늘이 파랗고, 해가 질 무렵이면 주황빛과 붉은빛으로 물들 때가 많다.',
        chunks: [
          ['On Earth,', '지구에서는'],
          ['the sky is blue during the day', '낮에 하늘이 파랗다'],
          ['and often turns orange and red', '그리고 자주 주황과 빨강으로 바뀐다'],
          ['as the Sun goes down.', '해가 지면서'],
        ],
        tip: 'turn + 색/형용사: 「~로 변하다」 (turn red, turn cold).',
      },
      {
        en: 'On Mars, the colours are almost the [reverse]: the daytime sky looks dusty and reddish, while the sky around the setting Sun glows blue.',
        ko: '화성에서는 색이 거의 거꾸로다. 낮 하늘은 먼지가 낀 듯 불그스름하고, 지는 해 주변 하늘은 파랗게 빛난다.',
        chunks: [
          ['On Mars,', '화성에서는'],
          ['the colours are almost the reverse:', '색이 거의 반대다'],
          ['the daytime sky looks dusty and reddish,', '낮 하늘은 먼지 낀 듯 불그스름해 보인다'],
          ['while the sky around the setting Sun', '반면 지는 해 주변의 하늘은'],
          ['glows blue.', '파랗게 빛난다'],
        ],
        tip: 'the setting Sun: 현재분사 setting이 「지고 있는」으로 명사를 꾸민다.',
      },
      {
        en: 'The difference comes from what is floating in the air.',
        ko: '이 차이는 공기 중에 무엇이 떠 있느냐에서 나온다.',
        chunks: [
          ['The difference comes from', '그 차이는 ~에서 나온다'],
          ['what is floating in the air.', '공기 중에 떠 있는 것'],
        ],
        tip: 'what + 동사: 「~하는 것」. what 덩어리 전체가 from의 목적어.',
      },
      {
        en: 'Earth’s sky is coloured mainly by gas molecules in the [atmosphere], which [scatter] blue light in every direction.',
        ko: '지구 하늘의 색은 주로 대기 속 기체 분자가 만드는데, 이 분자들이 파란빛을 사방으로 흩뜨린다.',
        chunks: [
          ['Earth’s sky is coloured mainly', '지구의 하늘은 주로 색이 입혀진다'],
          ['by gas molecules in the atmosphere,', '대기 속 기체 분자에 의해'],
          ['which scatter blue light', '그리고 그것들은 파란빛을 흩뜨린다'],
          ['in every direction.', '모든 방향으로'],
        ],
        tip: ', which가 바로 앞 명사(molecules)를 받는다. 복수라 동사도 scatter.',
      },
      {
        br: true,
        en: 'Mars has a much thinner atmosphere, but it is full of fine dust, and these [particles|particle] send blue light forward, keeping it close to the direction of the Sun.',
        ko: '화성은 대기가 훨씬 옅지만 고운 먼지로 가득한데, 이 먼지 알갱이가 파란빛을 앞쪽으로 보내 해가 있는 방향 가까이에 모아 둔다.',
        chunks: [
          ['Mars has a much thinner atmosphere,', '화성은 대기가 훨씬 옅다'],
          ['but it is full of fine dust,', '하지만 고운 먼지로 가득하다'],
          ['and these particles send blue light forward,', '그리고 이 입자들은 파란빛을 앞으로 보낸다'],
          ['keeping it close to the direction of the Sun.', '그 빛을 해의 방향 가까이에 둔 채로'],
        ],
        tip: '분사구문 keeping ~: 앞 동작의 결과를 덧붙인다 (「그래서 ~하게 된다」). fine dust: 여기서 fine은 「고운」.',
      },
      {
        en: 'As a result, when the Sun sits near the horizon, a cold blue glow [surrounds|surround] it.',
        ko: '그래서 해가 지평선 가까이 걸리면, 차가운 파란빛이 해를 감싼다.',
        chunks: [
          ['As a result,', '그 결과'],
          ['when the Sun sits near the horizon,', '해가 지평선 가까이 있을 때'],
          ['a cold blue glow surrounds it.', '차가운 파란빛이 그것을 둘러싼다'],
        ],
      },
      {
        en: 'NASA’s Curiosity rover [captured|capture] this view in 2015, showing people a sunset that no human has yet watched in person.',
        ko: 'NASA의 탐사차 큐리오시티가 2015년 이 장면을 찍어, 아직 아무도 직접 본 적 없는 노을을 사람들에게 보여 주었다.',
        chunks: [
          ['NASA’s Curiosity rover captured this view', 'NASA의 큐리오시티 탐사차가 이 장면을 담았다'],
          ['in 2015,', '2015년에'],
          ['showing people a sunset', '사람들에게 노을을 보여 주면서'],
          ['that no human has yet watched in person.', '아직 어떤 사람도 직접 본 적 없는'],
        ],
        tip: 'in person: 「직접, 몸소」. no + 명사 + has yet p.p.: 「아직 아무 ~도 ...하지 않았다」.',
      },
    ],
    quiz: {
      ctest: [1, 2],
      idea: {
        q: 'What is the passage mainly about?',
        options: [
          'Why Mars is called the Red Planet',
          'How the Curiosity rover was built',
          'Why sunsets on Mars look blue',
          'How dust storms form on Mars',
        ],
        answer: 2,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['A Sky Painted Backwards', 'Life on the Red Planet', 'The Hottest Planet in Space', 'Why Earth Has Seasons'],
        answer: 0,
      },
    },
  },
  {
    id: 'space-taller',
    title: 'Taller in Space',
    ko: '우주에 가면 키가 큰다',
    hook: '우주인은 우주에 오래 있으면 키가 몇 cm 커요. 오래가진 않지만요.',
    level: 'B2',
    topic: '우주',
    gloss: {
      gravity: 'n:중력',
      squeeze: 'v:꽉 누르다, 짜다',
      pressure: 'n:압력',
      mission: 'n:임무',
      temporary: 'adj:일시적인, 잠깐의',
      suffer: 'v:(병, 고통을) 겪다',
    },
    sentences: [
      {
        en: 'You are probably a little taller in the morning than you are at night.',
        ko: '여러분은 아마 밤보다 아침에 키가 조금 더 클 것이다.',
        chunks: [
          ['You are probably a little taller', '여러분은 아마 조금 더 크다'],
          ['in the morning', '아침에'],
          ['than you are at night.', '밤에보다'],
        ],
        tip: 'a little + 비교급: 「조금 더 ~한」 (much + 비교급은 「훨씬」).',
      },
      {
        en: 'During the day, [gravity] slowly [squeezes|squeeze] the soft discs between the bones of your spine, and you lose around a centimetre of height.',
        ko: '낮 동안 중력이 등뼈 마디 사이의 말랑한 원반(디스크)을 천천히 눌러, 키가 1cm쯤 줄어든다.',
        chunks: [
          ['During the day,', '낮 동안'],
          ['gravity slowly squeezes the soft discs', '중력이 말랑한 디스크를 천천히 누른다'],
          ['between the bones of your spine,', '등뼈 마디 사이의'],
          ['and you lose around a centimetre of height.', '그래서 키가 1cm쯤 줄어든다'],
        ],
        tip: 'around + 숫자: 「약, ~쯤」 (about과 같다).',
      },
      {
        en: 'Lying down at night takes the [pressure] off, so you wake up at your full height again.',
        ko: '밤에 누우면 그 압력이 사라져서, 아침에는 다시 원래 키로 깬다.',
        chunks: [
          ['Lying down at night', '밤에 눕는 것이'],
          ['takes the pressure off,', '압력을 덜어 준다'],
          ['so you wake up', '그래서 깨어난다'],
          ['at your full height again.', '다시 온전한 키로'],
        ],
        tip: '~ing로 시작하는 주어: Lying down at night 이 한 덩어리 주어 (「밤에 눕는 것」).',
      },
      {
        br: true,
        en: 'In space, there is almost nothing pushing the spine down.',
        ko: '우주에서는 등뼈를 아래로 누르는 힘이 거의 없다.',
        chunks: [
          ['In space,', '우주에서는'],
          ['there is almost nothing', '거의 아무것도 없다'],
          ['pushing the spine down.', '등뼈를 아래로 누르는'],
        ],
      },
      {
        en: 'As a result, astronauts can grow up to 3 percent taller during long [missions|mission], which means several centimetres.',
        ko: '그래서 우주인은 오래 머무는 임무 동안 키가 최대 3%까지 커질 수 있는데, 몇 cm나 되는 셈이다.',
        chunks: [
          ['As a result,', '그 결과'],
          ['astronauts can grow up to 3 percent taller', '우주인은 최대 3%까지 더 커질 수 있다'],
          ['during long missions,', '긴 임무 동안'],
          ['which means several centimetres.', '이는 몇 cm에 해당한다'],
        ],
        tip: 'up to + 숫자: 「최대 ~까지」.',
      },
      {
        en: 'When the American astronaut Scott Kelly returned from almost a year on the International Space Station, he was about five centimetres taller.',
        ko: '미국 우주인 스콧 켈리는 국제우주정거장에서 1년 가까이 지내고 돌아왔을 때 키가 5cm쯤 커져 있었다.',
        chunks: [
          ['When the American astronaut Scott Kelly returned', '미국 우주인 스콧 켈리가 돌아왔을 때'],
          ['from almost a year on the International Space Station,', '국제우주정거장에서 거의 1년을 보내고'],
          ['he was about five centimetres taller.', '그는 5cm쯤 더 커져 있었다'],
        ],
      },
      {
        en: 'The change is only [temporary], however: within days of landing, gravity pulls the body back to its normal size, and many astronauts [suffer] from back pain both in orbit and after they come home.',
        ko: '하지만 이 변화는 잠깐뿐이다. 착륙하고 며칠이면 중력이 몸을 원래 크기로 되돌려 놓고, 궤도에 있을 때나 돌아온 뒤에나 허리 통증을 겪는 우주인이 많다.',
        chunks: [
          ['The change is only temporary, however:', '하지만 이 변화는 잠깐뿐이다'],
          ['within days of landing,', '착륙 후 며칠 안에'],
          ['gravity pulls the body back to its normal size,', '중력이 몸을 원래 크기로 되돌린다'],
          ['and many astronauts suffer from back pain', '그리고 많은 우주인이 허리 통증을 겪는다'],
          ['both in orbit and after they come home.', '궤도에서도, 돌아온 뒤에도'],
        ],
        tip: 'however가 문장 중간에 쉼표로 끼면 「하지만」. both A and B: A와 B 둘 다.',
      },
    ],
    quiz: {
      ctest: [1, 2],
      idea: {
        q: 'What is the passage mainly about?',
        options: [
          'How astronauts train before a mission',
          'Why the human body changes height on Earth and in space',
          'How sleeping longer helps people become permanently taller',
          'Why bones break easily after a long stay in space',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['Life Aboard a Space Station', 'Exercises for a Healthy Back', 'How Gravity Shapes Our Height', 'The Tallest Astronaut in History'],
        answer: 2,
      },
    },
  },
  {
    id: 'baby-bones',
    title: 'Born With Extra Bones',
    ko: '아기는 뼈가 더 많다',
    hook: '어른 뼈는 206개인데, 갓난아기는 300개쯤이에요. 남는 뼈는 어디로 갈까요?',
    level: 'B2',
    topic: '과학',
    gloss: {
      skeleton: 'n:뼈대, 골격',
      gap: 'n:틈, 사이',
      gradually: 'adv:서서히, 차츰',
      process: 'n:과정',
      fuse: 'v:(하나로) 합쳐지다',
    },
    sentences: [
      {
        en: 'An adult human [skeleton] has 206 bones, but a newborn baby has around 300.',
        ko: '어른의 뼈대는 뼈가 206개지만, 갓 태어난 아기는 300개쯤 된다.',
        chunks: [
          ['An adult human skeleton has 206 bones,', '어른의 뼈대에는 뼈가 206개 있다'],
          ['but a newborn baby has around 300.', '하지만 갓난아기는 300개쯤 있다'],
        ],
      },
      {
        en: 'Babies do not lose the extra bones as they grow; instead, many small bones slowly join together to form larger ones.',
        ko: '아기가 자라면서 남는 뼈를 잃어버리는 게 아니다. 작은 뼈 여러 개가 천천히 서로 붙어 큰 뼈가 된다.',
        chunks: [
          ['Babies do not lose the extra bones', '아기는 남는 뼈를 잃지 않는다'],
          ['as they grow;', '자라면서'],
          ['instead,', '그 대신'],
          ['many small bones slowly join together', '작은 뼈 여럿이 천천히 하나로 붙는다'],
          ['to form larger ones.', '더 큰 뼈를 이루며'],
        ],
        tip: '세미콜론(;) + instead: 「~가 아니라, 대신 ~」. ones는 앞의 bones를 받는다.',
      },
      {
        en: 'A good example is the skull, which at birth is made of several plates with soft [gaps|gap] between them.',
        ko: '좋은 예가 머리뼈다. 태어날 때 머리뼈는 여러 조각으로 되어 있고, 그 사이에 말랑한 틈이 있다.',
        chunks: [
          ['A good example is the skull,', '좋은 예가 머리뼈다'],
          ['which at birth is made of several plates', '그것은 태어날 때 여러 판으로 되어 있다'],
          ['with soft gaps between them.', '그 사이에 말랑한 틈이 있는'],
        ],
        tip: 'be made of ~: 「~로 이루어져 있다」.',
      },
      {
        en: 'These gaps let the head change shape slightly during birth, and they [gradually] close by the time a child is about two years old.',
        ko: '이 틈 덕분에 아기 머리는 태어날 때 모양이 살짝 바뀔 수 있고, 틈은 두 살쯤까지 서서히 닫힌다.',
        chunks: [
          ['These gaps let the head change shape slightly', '이 틈은 머리가 모양을 살짝 바꾸게 해 준다'],
          ['during birth,', '태어나는 동안'],
          ['and they gradually close', '그리고 서서히 닫힌다'],
          ['by the time a child is about two years old.', '아이가 두 살쯤 될 때까지'],
        ],
        tip: 'let + 목적어 + 동사원형: 「~이 ...하게 두다」. by the time ~: 「~할 무렵에는 (이미)」.',
      },
      {
        br: true,
        en: 'The same [process] happens at the base of the spine, where five separate bones slowly [fuse] into a single bone called the sacrum.',
        ko: '같은 일이 등뼈 아래쪽에서도 일어난다. 그곳에서는 따로 있던 뼈 다섯 개가 천천히 붙어 엉치뼈라는 뼈 하나가 된다.',
        chunks: [
          ['The same process happens', '같은 과정이 일어난다'],
          ['at the base of the spine,', '등뼈 아래쪽에서'],
          ['where five separate bones slowly fuse', '거기서 따로 된 뼈 다섯이 천천히 합쳐진다'],
          ['into a single bone called the sacrum.', '엉치뼈라는 하나의 뼈로'],
        ],
        tip: 'fuse into ~: 「합쳐져 ~가 되다」. 명사 + called ~: 「~라고 불리는」.',
      },
      {
        en: 'Some of this joining is not finished until a person is in their twenties.',
        ko: '이렇게 뼈가 붙는 일 가운데 일부는 20대가 되어야 끝난다.',
        chunks: [
          ['Some of this joining', '이 붙는 과정의 일부는'],
          ['is not finished', '끝나지 않는다'],
          ['until a person is in their twenties.', '사람이 20대가 될 때까지'],
        ],
        tip: 'not ~ until ...: 「...가 되어서야 비로소 ~하다」. in their twenties: 20대에.',
      },
      {
        en: 'So even after we stop growing taller, our skeletons keep quietly changing.',
        ko: '그러니 키가 다 큰 뒤에도 우리 뼈대는 조용히 계속 바뀌고 있는 셈이다.',
        chunks: [
          ['So even after we stop growing taller,', '그러니 키가 더 자라지 않게 된 뒤에도'],
          ['our skeletons keep quietly changing.', '우리 뼈대는 조용히 계속 변한다'],
        ],
        tip: 'stop ~ing: ~하기를 멈추다. keep ~ing: 계속 ~하다.',
      },
    ],
    quiz: {
      ctest: [1, 2],
      idea: {
        q: 'What is the passage mainly about?',
        options: [
          'How babies lose their extra bones in the first two years',
          'How the number of bones changes as we grow',
          'Why adults lose bones when they get old',
          'How doctors treat broken bones',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['From Three Hundred to Two Hundred and Six', 'How a Newborn Baby Loses a Hundred Bones', 'Why Bones Break Easily', 'The Longest Bone in the Body'],
        answer: 0,
      },
    },
  },
  {
    id: 'lightning-heat',
    title: 'Hotter Than the Sun',
    ko: '태양보다 뜨거운 번개',
    hook: '번개 한 줄기는 태양 표면보다 다섯 배쯤 뜨거워요.',
    level: 'B2',
    topic: '자연',
    gloss: {
      roughly: 'adv:대략, 얼추',
      fraction: 'n:아주 작은 부분, 일부',
      expand: 'v:부풀다, 팽창하다',
      estimate: 'v:어림잡다, 추정하다',
      strike: 'v:(번개가) 치다, 때리다',
    },
    sentences: [
      {
        en: 'A single bolt of lightning can heat the air around it to about 30,000 degrees Celsius.',
        ko: '번개 한 줄기는 주변 공기를 섭씨 3만 도쯤까지 달굴 수 있다.',
        chunks: [
          ['A single bolt of lightning', '번개 한 줄기는'],
          ['can heat the air around it', '주변 공기를 데울 수 있다'],
          ['to about 30,000 degrees Celsius.', '섭씨 약 3만 도까지'],
        ],
        tip: 'heat A to B: A를 B(온도)까지 데우다. to 뒤에 다다르는 지점이 온다.',
      },
      {
        en: 'That is [roughly] five times hotter than the surface of the Sun, which is around 5,500 degrees.',
        ko: '태양 표면이 5,500도 안팎이니, 대략 다섯 배 뜨거운 셈이다.',
        chunks: [
          ['That is roughly five times hotter', '그것은 대략 다섯 배 더 뜨겁다'],
          ['than the surface of the Sun,', '태양 표면보다'],
          ['which is around 5,500 degrees.', '그곳은 약 5,500도다'],
        ],
        tip: '숫자 + times + 비교급: 「~배 더 ...한」.',
      },
      {
        en: 'Because the heating happens in a tiny [fraction] of a second, the air has no time to move gently out of the way.',
        ko: '공기가 1초도 안 되는 아주 짧은 순간에 달궈지기 때문에, 살살 비켜날 틈이 없다.',
        chunks: [
          ['Because the heating happens', '데워지는 일이 일어나기 때문에'],
          ['in a tiny fraction of a second,', '1초의 아주 작은 일부 동안'],
          ['the air has no time', '공기는 시간이 없다'],
          ['to move gently out of the way.', '살살 비켜날'],
        ],
        tip: 'a fraction of a second: 「1초도 안 되는 아주 짧은 순간」. have no time to ~: ~할 틈이 없다.',
      },
      {
        en: 'Instead, it [expands|expand] with great force, creating a shock wave that we hear as thunder.',
        ko: '대신 공기가 세차게 부풀면서 충격파가 생기고, 우리는 그것을 천둥소리로 듣는다.',
        chunks: [
          ['Instead,', '그 대신'],
          ['it expands with great force,', '그것은 큰 힘으로 팽창한다'],
          ['creating a shock wave', '충격파를 만들면서'],
          ['that we hear as thunder.', '우리가 천둥으로 듣는'],
        ],
        tip: 'hear A as B: A를 B로 듣다. 분사구문 creating ~: 「그러면서 ~을 만든다」.',
      },
      {
        br: true,
        en: 'Light travels much faster than sound, so we always see the flash before we hear the thunder.',
        ko: '빛은 소리보다 훨씬 빠르니, 우리는 늘 번쩍이는 빛을 먼저 보고 천둥은 나중에 듣는다.',
        chunks: [
          ['Light travels much faster than sound,', '빛은 소리보다 훨씬 빨리 이동한다'],
          ['so we always see the flash', '그래서 우리는 늘 번쩍임을 본다'],
          ['before we hear the thunder.', '천둥을 듣기 전에'],
        ],
      },
      {
        en: 'This means you can [estimate] how far away a storm is by counting the seconds between the two.',
        ko: '그래서 둘 사이의 초를 세면 폭풍이 얼마나 멀리 있는지 어림할 수 있다.',
        chunks: [
          ['This means', '이것은 ~라는 뜻이다'],
          ['you can estimate', '어림잡을 수 있다'],
          ['how far away a storm is', '폭풍이 얼마나 멀리 있는지'],
          ['by counting the seconds between the two.', '둘 사이의 초를 세어서'],
        ],
        tip: 'how far away + 주어 + 동사: 문장 속 의문문은 「주어 + 동사」 순서 (how far away is a storm이 아니다).',
      },
      {
        en: 'Sound covers about one kilometre every three seconds, so a gap of nine seconds means the lightning [struck|strike] around three kilometres away.',
        ko: '소리는 3초에 1km쯤 가니까, 9초 차이가 나면 번개가 3km쯤 떨어진 곳에 쳤다는 뜻이다.',
        chunks: [
          ['Sound covers about one kilometre', '소리는 약 1km를 간다'],
          ['every three seconds,', '3초마다'],
          ['so a gap of nine seconds means', '그러니 9초의 간격은 ~라는 뜻이다'],
          ['the lightning struck around three kilometres away.', '번개가 3km쯤 떨어진 곳에 쳤다'],
        ],
        tip: 'cover + 거리: 「(거리를) 가다」. every + 숫자 + 단위: 「~마다」.',
      },
    ],
    quiz: {
      ctest: [2, 3],
      idea: {
        q: 'What is the passage mainly about?',
        options: [
          'How to stay safe during a thunderstorm',
          'How hot lightning is and how it creates thunder',
          'Why the Sun is hotter than any other star',
          'How scientists measure the temperature of distant storms',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['A Flash Fiercer Than Our Star', 'How to Build a Lightning Rod', 'The Coldest Place on Earth', 'Why Rain Falls in Summer'],
        answer: 0,
      },
    },
  },
  {
    id: 'viking-horns',
    title: 'Vikings Without Horns',
    ko: '뿔 없는 바이킹',
    hook: '바이킹 하면 뿔 달린 투구가 떠오르죠? 그 모습은 오페라 의상에서 나왔어요.',
    level: 'B2',
    topic: '역사',
    gloss: {
      warrior: 'n:전사',
      evidence: 'n:증거',
      survive: 'v:(오늘날까지) 남아 있다',
      blame: 'n:책임, 탓',
      romantic: 'adj:낭만적인',
      production: 'n:(연극, 오페라) 공연, 작품',
      costume: 'n:(무대) 의상',
    },
    sentences: [
      {
        en: 'In films and cartoons, Viking [warriors|warrior] almost always wear helmets with large horns.',
        ko: '영화나 만화 속 바이킹 전사는 거의 언제나 커다란 뿔이 달린 투구를 쓰고 있다.',
        chunks: [
          ['In films and cartoons,', '영화와 만화에서'],
          ['Viking warriors almost always wear helmets', '바이킹 전사들은 거의 언제나 투구를 쓴다'],
          ['with large horns.', '큰 뿔이 달린'],
        ],
      },
      {
        en: 'Historians, however, have found no [evidence] that real Vikings ever wore them into battle.',
        ko: '그런데 역사학자들은 진짜 바이킹이 그런 투구를 쓰고 싸웠다는 증거를 하나도 찾지 못했다.',
        chunks: [
          ['Historians, however,', '하지만 역사학자들은'],
          ['have found no evidence', '어떤 증거도 찾지 못했다'],
          ['that real Vikings ever wore them into battle.', '진짜 바이킹이 그걸 쓰고 전투에 나갔다는'],
        ],
        tip: 'evidence that + 문장: 「~라는 증거」. that 절이 evidence의 내용을 풀어 준다.',
      },
      {
        en: 'Very few Viking-age helmets have [survived|survive], and the best-known one, found in Norway in 1943, is a simple rounded cap with no horns at all.',
        ko: '바이킹 시대 투구는 남아 있는 것이 아주 적은데, 그중 가장 유명한 것은 1943년 노르웨이에서 나온 것으로 뿔이라곤 없는 둥글고 단순한 모자 모양이다.',
        chunks: [
          ['Very few Viking-age helmets have survived,', '바이킹 시대 투구는 남은 게 아주 적다'],
          ['and the best-known one,', '그리고 가장 잘 알려진 것은'],
          ['found in Norway in 1943,', '1943년 노르웨이에서 발견된'],
          ['is a simple rounded cap', '단순하고 둥근 모자다'],
          ['with no horns at all.', '뿔이 전혀 없는'],
        ],
        tip: 'the best-known one: one은 앞의 helmet을 받는다. 쉼표 사이 found ~ 는 「~에서 발견된」.',
      },
      {
        en: 'Horns would also have been a problem in a fight, since an enemy’s weapon could easily catch on them.',
        ko: '게다가 싸움에서는 뿔이 오히려 걸림돌이었을 것이다. 적의 무기가 뿔에 쉽게 걸릴 수 있으니까.',
        chunks: [
          ['Horns would also have been a problem', '뿔은 또한 문제가 되었을 것이다'],
          ['in a fight,', '싸움에서'],
          ['since an enemy’s weapon', '왜냐하면 적의 무기가'],
          ['could easily catch on them.', '그것에 쉽게 걸릴 수 있었으니까'],
        ],
        tip: 'would have p.p.: 「(그랬다면) ~했을 것이다」. 여기서 since는 「~ 때문에」.',
      },
      {
        br: true,
        en: 'So where did the famous image come from?',
        ko: '그렇다면 그 유명한 모습은 어디서 나왔을까?',
        chunks: [['So where did the famous image come from?', '그럼 그 유명한 이미지는 어디서 왔을까']],
      },
      {
        en: 'Much of the [blame] goes to the 19th century, when artists began to picture Northern Europe’s past in a [romantic], dramatic way.',
        ko: '책임은 대부분 19세기에 있다. 그때 예술가들은 북유럽의 옛날을 낭만적이고 극적으로 그리기 시작했다.',
        chunks: [
          ['Much of the blame goes to the 19th century,', '탓의 대부분은 19세기에 돌아간다'],
          ['when artists began to picture', '그때 예술가들은 그리기 시작했다'],
          ['Northern Europe’s past', '북유럽의 과거를'],
          ['in a romantic, dramatic way.', '낭만적이고 극적인 방식으로'],
        ],
        tip: '시대 뒤의 , when ~: 「그때 ~」. picture는 여기서 동사 「머릿속에 그리다」.',
      },
      {
        en: 'For an 1876 [production] of Richard Wagner’s operas, a [costume] designer gave some characters horned helmets, and the look proved so popular that it never went away.',
        ko: '1876년 리하르트 바그너의 오페라 공연에서 한 의상 디자이너가 몇몇 등장인물에게 뿔 달린 투구를 씌웠는데, 이 모습이 큰 인기를 끌어 지금까지 이어지고 있다.',
        chunks: [
          ['For an 1876 production of Richard Wagner’s operas,', '1876년 리하르트 바그너 오페라 공연을 위해'],
          ['a costume designer gave some characters horned helmets,', '한 의상 디자이너가 몇몇 등장인물에게 뿔 달린 투구를 주었다'],
          ['and the look proved so popular', '그리고 그 모습은 너무 인기를 끌어서'],
          ['that it never went away.', '결코 사라지지 않았다'],
        ],
        tip: 'so + 형용사 + that ~: 「너무 ...해서 ~하다」. prove + 형용사: 「~로 드러나다」.',
      },
    ],
    quiz: {
      ctest: [1, 2],
      idea: {
        q: 'What is the passage mainly about?',
        options: [
          'How Vikings built their ships',
          'Why the image of horned Viking helmets is a myth',
          'How a costume designer found a real Viking helmet in Norway',
          'Why Vikings wore different helmets in battle and at home',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['A Costume That Rewrote History', 'The Greatest Viking Battles', 'The Horned Helmet Found in Norway', 'Music of Northern Europe'],
        answer: 0,
      },
    },
  },
  {
    id: 'emu-war',
    title: 'The Great Emu War',
    ko: '에뮤와의 전쟁',
    hook: '1932년 호주 군대가 기관총을 들고 새와 싸웠어요. 그리고 졌어요.',
    level: 'C1',
    topic: '역사',
    gloss: {
      crop: 'n:농작물',
      former: 'adj:예전의, 전직',
      operation: 'n:작전',
      withdraw: 'v:물러나다, 철수하다',
    },
    sentences: [
      {
        en: 'In 1932, farmers in Western Australia faced an unusual enemy: around 20,000 emus.',
        ko: '1932년 서오스트레일리아의 농부들은 뜻밖의 적과 맞닥뜨렸다. 바로 에뮤 2만 마리쯤이었다.',
        chunks: [
          ['In 1932,', '1932년에'],
          ['farmers in Western Australia faced an unusual enemy:', '서오스트레일리아의 농부들은 특이한 적을 마주했다'],
          ['around 20,000 emus.', '약 2만 마리의 에뮤'],
        ],
        tip: '콜론(:) 뒤에서 앞말(an unusual enemy)의 정체를 밝힌다.',
      },
      {
        en: 'After their breeding season, the large flightless birds had moved into farming areas, where they were eating and trampling the wheat [crops|crop].',
        ko: '번식기가 끝나자 날지 못하는 이 큰 새들이 농경지로 몰려와 밀밭을 먹어 치우고 짓밟고 있었다.',
        chunks: [
          ['After their breeding season,', '번식기가 끝난 뒤'],
          ['the large flightless birds had moved into farming areas,', '날지 못하는 그 큰 새들이 농경지로 옮겨 와 있었다'],
          ['where they were eating and trampling', '그곳에서 먹어 치우고 짓밟고 있었다'],
          ['the wheat crops.', '밀 농작물을'],
        ],
        tip: 'had p.p.: 이야기 속 시점(1932년)보다 먼저 일어난 일 (과거완료).',
      },
      {
        en: 'The farmers, many of whom were [former] soldiers, asked the government for help, and the army sent a small team armed with two machine guns.',
        ko: '농부들 가운데 상당수는 군인 출신이었는데, 이들이 정부에 도움을 청하자 군은 기관총 두 정을 갖춘 작은 부대를 보냈다.',
        chunks: [
          ['The farmers,', '농부들은'],
          ['many of whom were former soldiers,', '그중 많은 이가 전직 군인이었는데'],
          ['asked the government for help,', '정부에 도움을 청했다'],
          ['and the army sent a small team', '그리고 군은 작은 부대를 보냈다'],
          ['armed with two machine guns.', '기관총 두 정으로 무장한'],
        ],
        tip: 'many of whom: 「그들 중 많은 이가」. 사람을 받는 whom이 of 뒤에 온다.',
      },
      {
        br: true,
        en: 'The [operation] did not go as planned.',
        ko: '작전은 계획대로 되지 않았다.',
        chunks: [['The operation did not go as planned.', '그 작전은 계획대로 되지 않았다']],
        tip: 'as planned: 「계획대로」 (as expected: 예상대로).',
      },
      {
        en: 'Whenever the soldiers came near, the emus split into small groups and ran off at up to 50 kilometres an hour, which made them extremely hard to hit.',
        ko: '군인들이 다가갈 때마다 에뮤들은 작은 무리로 흩어져 시속 50km까지 내달렸고, 그래서 맞히기가 몹시 어려웠다.',
        chunks: [
          ['Whenever the soldiers came near,', '군인들이 가까이 올 때마다'],
          ['the emus split into small groups', '에뮤는 작은 무리로 갈라졌다'],
          ['and ran off at up to 50 kilometres an hour,', '그리고 시속 50km까지 달아났다'],
          ['which made them extremely hard to hit.', '그래서 맞히기가 몹시 어려웠다'],
        ],
        tip: 'make + 목적어 + 형용사: 「~을 ...하게 만들다」. hard to hit: 「맞히기 어려운」.',
      },
      {
        en: 'According to the officer in charge, nearly 10,000 bullets were fired, yet fewer than 1,000 birds were killed.',
        ko: '지휘관의 보고로는 총알을 1만 발 가까이 쐈는데도 쓰러진 새는 1,000마리도 안 됐다.',
        chunks: [
          ['According to the officer in charge,', '책임 장교의 말에 따르면'],
          ['nearly 10,000 bullets were fired,', '총알 1만 발 가까이를 쐈다'],
          ['yet fewer than 1,000 birds were killed.', '그런데도 죽은 새는 1,000마리가 안 됐다'],
        ],
        tip: 'yet이 두 문장을 이으면 「그런데도」 (but보다 놀라움이 크다). in charge: 「책임을 맡은」.',
      },
      {
        en: 'The army eventually [withdrew|withdraw], and newspapers had great fun with the story, joking that the emus had won the war.',
        ko: '군은 결국 물러났고, 신문들은 에뮤가 전쟁에서 이겼다며 이 일을 두고 신나게 놀려 댔다.',
        chunks: [
          ['The army eventually withdrew,', '군은 결국 철수했다'],
          ['and newspapers had great fun with the story,', '그리고 신문들은 그 이야기로 한껏 즐겼다'],
          ['joking that the emus had won the war.', '에뮤가 전쟁에서 이겼다고 농담하며'],
        ],
        tip: 'eventually: 「결국, 마침내」. 「사실은」이라는 뜻이 아니다 (actually와 헷갈리지 말 것).',
      },
    ],
    quiz: {
      ctest: [1, 2],
      idea: {
        q: 'What is the passage mainly about?',
        options: [
          'How farmers and soldiers saved the wheat from thousands of emus',
          'A failed military campaign against emus in 1932',
          'Why farmers in Australia grow wheat',
          'How machine guns changed modern war',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['When Birds Beat an Army', 'Farming in the Australian Desert', 'The Fastest Bird Alive', 'Heroes of the First World War'],
        answer: 0,
      },
    },
  },
  {
    id: 'ok-origin',
    title: 'How OK Became OK',
    ko: '농담에서 시작한 OK',
    hook: '세계에서 가장 많이 쓰는 말 OK, 사실 일부러 철자를 틀린 장난이었어요.',
    level: 'C1',
    topic: '역사',
    gloss: {
      fashion: 'n:유행',
      abbreviation: 'n:줄임말, 약어',
      deliberate: 'adj:일부러 한, 고의의',
      fade: 'v:(서서히) 사라지다, 희미해지다',
      supporter: 'n:지지자',
      campaign: 'n:선거 운동',
      conquer: 'v:정복하다',
    },
    sentences: [
      {
        en: '"OK" may be the most widely used word on the planet, yet it began life as a silly joke.',
        ko: 'OK는 지구에서 가장 널리 쓰이는 말일지도 모르지만, 시작은 실없는 농담이었다.',
        chunks: [
          ['"OK" may be the most widely used word', 'OK는 가장 널리 쓰이는 말일지도 모른다'],
          ['on the planet,', '지구에서'],
          ['yet it began life as a silly joke.', '그런데 시작은 실없는 농담이었다'],
        ],
        tip: 'begin life as ~: 「처음엔 ~로 출발하다」. 사물에도 쓴다.',
      },
      {
        en: 'In the late 1830s, newspaper writers in Boston had a [fashion] for funny [abbreviations|abbreviation] based on [deliberate] misspellings.',
        ko: '1830년대 후반, 보스턴의 신문 기자들 사이에서는 일부러 철자를 틀리게 쓴 우스꽝스러운 줄임말이 유행했다.',
        chunks: [
          ['In the late 1830s,', '1830년대 후반에'],
          ['newspaper writers in Boston had a fashion', '보스턴의 신문 기자들에게 유행이 있었다'],
          ['for funny abbreviations', '우스운 줄임말의'],
          ['based on deliberate misspellings.', '일부러 틀린 철자에 바탕을 둔'],
        ],
        tip: 'based on ~: 「~에 바탕을 둔」. 과거분사구가 뒤에서 명사를 꾸민다.',
      },
      {
        en: 'For example, "O.W." stood for "oll wright", meaning "all right", and "O.K." stood for "oll korrect", meaning "all correct".',
        ko: '예를 들어 「O.W.」는 all right를 일부러 틀리게 쓴 oll wright의 줄임이었고, 「O.K.」는 all correct를 비튼 oll korrect의 줄임이었다.',
        chunks: [
          ['For example,', '예를 들어'],
          ['"O.W." stood for "oll wright",', 'O.W.는 oll wright를 나타냈다'],
          ['meaning "all right",', 'all right라는 뜻으로'],
          ['and "O.K." stood for "oll korrect",', '그리고 O.K.는 oll korrect를 나타냈다'],
          ['meaning "all correct".', 'all correct라는 뜻으로'],
        ],
        tip: 'stand for ~: 「(줄임말이) ~을 나타내다」. 과거형은 stood.',
      },
      {
        en: 'The term first appeared in a Boston newspaper in 1839.',
        ko: '이 말은 1839년 보스턴의 한 신문에 처음 실렸다.',
        chunks: [
          ['The term first appeared', '그 말은 처음 나타났다'],
          ['in a Boston newspaper in 1839.', '1839년 보스턴의 한 신문에'],
        ],
      },
      {
        br: true,
        en: 'Most of these jokes soon [faded|fade] away, but "OK" got lucky.',
        ko: '이런 농담은 대부분 금세 잊혔지만, OK는 운이 좋았다.',
        chunks: [
          ['Most of these jokes soon faded away,', '이 농담들 대부분은 곧 사라졌다'],
          ['but "OK" got lucky.', '하지만 OK는 운이 좋았다'],
        ],
        tip: 'fade away: 「서서히 사라지다」. get lucky: 「운이 따르다」.',
      },
      {
        en: 'In 1840, President Martin Van Buren ran for re-election, and his [supporters|supporter] formed "O.K. Clubs", borrowing his nickname "Old Kinderhook", which came from his home town.',
        ko: '1840년 마틴 밴 뷰런 대통령이 재선에 나서자, 지지자들은 그의 고향 이름에서 딴 별명 「올드 킨더후크」를 빌려 「O.K. 클럽」을 만들었다.',
        chunks: [
          ['In 1840,', '1840년에'],
          ['President Martin Van Buren ran for re-election,', '마틴 밴 뷰런 대통령이 재선에 나섰다'],
          ['and his supporters formed "O.K. Clubs",', '그리고 그의 지지자들은 O.K. 클럽을 만들었다'],
          ['borrowing his nickname "Old Kinderhook",', '그의 별명 올드 킨더후크를 빌려서'],
          ['which came from his home town.', '그 별명은 그의 고향에서 왔다'],
        ],
        tip: 'run for ~: 「(선거에) 나서다, 출마하다」.',
      },
      {
        en: 'The [campaign] spread the two letters across the country, and although Van Buren lost, his nickname went on to [conquer] the world.',
        ko: '선거 운동 덕에 이 두 글자는 전국으로 퍼졌고, 밴 뷰런은 졌지만 그의 별명은 결국 온 세상을 차지했다.',
        chunks: [
          ['The campaign spread the two letters', '그 선거 운동은 두 글자를 퍼뜨렸다'],
          ['across the country,', '전국에'],
          ['and although Van Buren lost,', '그리고 밴 뷰런은 졌지만'],
          ['his nickname went on to conquer the world.', '그의 별명은 이어서 세상을 정복했다'],
        ],
        tip: 'although + 문장: 「~이지만」. 뒤 문장이 진짜 하고 싶은 말이다.',
      },
    ],
    quiz: {
      ctest: [0, 1],
      idea: {
        q: 'What is the passage mainly about?',
        options: [
          'Why Americans like short words',
          'How a joke abbreviation became a global word',
          'The life of President Martin Van Buren',
          'How a newspaper helped Van Buren win the election of 1840',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['How a Boston Joke Became a Global Word', 'Spelling Rules Everyone Should Know', 'Elections in Early America', 'The First Newspaper in Boston'],
        answer: 0,
      },
    },
  },
  {
    id: 'nice-silly',
    title: 'When Nice Meant Foolish',
    ko: 'nice가 「바보 같은」이던 시절',
    hook: '옛날 영국에서 누굴 nice 하다고 하면 칭찬이 아니라 흉이었어요.',
    level: 'C1',
    topic: '역사',
    gloss: {
      offend: 'v:기분을 상하게 하다',
      ignorant: 'adj:무지한, 잘 모르는',
      shift: 'v:바뀌다, 옮겨 가다',
      precise: 'adj:정확한, 꼼꼼한',
      ancestor: 'n:(말의) 조상, 원형',
      innocent: 'adj:순진한, 죄 없는',
      reminder: 'n:일깨워 주는 것',
    },
    sentences: [
      {
        en: 'If you had called someone "nice" in the 14th century, they might well have been [offended|offend].',
        ko: '14세기에 누군가를 nice 하다고 했다면, 그 사람은 기분이 상했을 가능성이 크다.',
        chunks: [
          ['If you had called someone "nice"', '누군가를 nice라고 불렀다면'],
          ['in the 14th century,', '14세기에'],
          ['they might well have been offended.', '그 사람은 기분이 상했을 수도 있다'],
        ],
        tip: 'If + had p.p., might have p.p.: 과거 사실과 반대로 가정하는 꼴. might well: 「~할 가능성이 꽤 크다」.',
      },
      {
        en: 'Back then, the word meant "foolish" or "[ignorant]", and it came from a Latin word meaning "not knowing".',
        ko: '그때 이 말은 「어리석은」이나 「무지한」이라는 뜻이었고, 「모른다」는 뜻의 라틴어에서 왔다.',
        chunks: [
          ['Back then,', '그 당시'],
          ['the word meant "foolish" or "ignorant",', '그 말은 「어리석은」이나 「무지한」을 뜻했다'],
          ['and it came from a Latin word', '그리고 라틴어 단어에서 왔다'],
          ['meaning "not knowing".', '「알지 못함」이라는 뜻의'],
        ],
        tip: '명사 + meaning ~: 「~라는 뜻의」. 현재분사가 뒤에서 꾸민다.',
      },
      {
        en: 'Over the following centuries, its meaning [shifted|shift] again and again, to "shy", then "fussy", then "[precise]".',
        ko: '그 뒤 몇백 년 동안 뜻이 거듭 바뀌어, 「수줍은」에서 「까다로운」으로, 다시 「정확한」으로 옮겨 갔다.',
        chunks: [
          ['Over the following centuries,', '그 뒤 몇 세기에 걸쳐'],
          ['its meaning shifted again and again,', '그 뜻은 거듭 바뀌었다'],
          ['to "shy", then "fussy", then "precise".', '「수줍은」으로, 다음엔 「까다로운」, 그다음엔 「정확한」으로'],
        ],
        tip: 'again and again: 「거듭, 자꾸」. then을 이어 쓰면 차례대로 일어난 변화.',
      },
      {
        en: 'Only in the 18th century did it start to mean "pleasant", the sense we use today.',
        ko: '18세기가 되어서야 오늘날 쓰는 뜻인 「기분 좋은」이 되었다.',
        chunks: [
          ['Only in the 18th century', '18세기에 와서야'],
          ['did it start to mean "pleasant",', '그것은 「기분 좋은」을 뜻하기 시작했다'],
          ['the sense we use today.', '오늘날 우리가 쓰는 뜻'],
        ],
        tip: 'Only + 때 표현이 문장 앞에 오면 주어와 조동사 자리가 바뀐다 (did it start). 「~에야 비로소」.',
      },
      {
        br: true,
        en: 'The word "silly" travelled in the opposite direction.',
        ko: 'silly라는 말은 정반대 길을 걸었다.',
        chunks: [
          ['The word "silly"', 'silly라는 단어는'],
          ['travelled in the opposite direction.', '반대 방향으로 갔다'],
        ],
      },
      {
        en: 'Its Old English [ancestor] meant "happy" or "blessed", but over time it came to mean "[innocent]", then "weak", and finally "foolish".',
        ko: '옛 영어에서 이 말의 조상은 「행복한」, 「복 받은」이라는 뜻이었는데, 시간이 흐르며 「순진한」, 「약한」을 거쳐 끝내 「어리석은」이 되었다.',
        chunks: [
          ['Its Old English ancestor', '그것의 고대 영어 조상은'],
          ['meant "happy" or "blessed",', '「행복한」이나 「복 받은」을 뜻했다'],
          ['but over time it came to mean "innocent",', '하지만 시간이 지나며 「순진한」을 뜻하게 되었다'],
          ['then "weak", and finally "foolish".', '그다음 「약한」, 마지막엔 「어리석은」을'],
        ],
        tip: 'come to + 동사원형: 「(서서히) ~하게 되다」.',
      },
      {
        en: 'Linguists call this kind of change semantic shift, and it is a useful [reminder] that a dictionary is never truly finished.',
        ko: '언어학자들은 이런 변화를 「의미 변화」라고 부르는데, 사전은 결코 완성되지 않는다는 걸 일깨워 준다.',
        chunks: [
          ['Linguists call this kind of change semantic shift,', '언어학자는 이런 변화를 의미 변화라 부른다'],
          ['and it is a useful reminder', '그리고 그것은 쓸모 있는 일깨움이다'],
          ['that a dictionary is never truly finished.', '사전은 결코 완성되지 않는다는'],
        ],
        tip: 'a reminder that + 문장: 「~라는 걸 일깨워 주는 것」.',
      },
    ],
    quiz: {
      ctest: [1, 2],
      idea: {
        q: 'What is the passage mainly about?',
        options: [
          'How to use "nice" correctly in English',
          'How the meanings of English words can change over time',
          'Why English borrowed so many of its polite words from Latin',
          'How dictionaries decide which words are correct',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['Words That Changed Sides', 'Speaking Latin Today', 'The World’s Oldest Dictionary', 'Polite Words for Every Situation'],
        answer: 0,
      },
    },
  },
  {
    id: 'microwave-candy',
    title: 'A Melted Snack That Changed Kitchens',
    ko: '녹은 초코바가 낳은 전자레인지',
    hook: '전자레인지는 주머니 속에서 녹아 버린 초코바에서 시작됐어요.',
    level: 'B2',
    topic: '과학',
    gloss: {
      equipment: 'n:장비',
      melt: 'v:녹다',
      curious: 'adj:궁금한, 호기심 많은',
      invisible: 'adj:눈에 보이지 않는',
      device: 'n:장치',
      patent: 'v:특허를 내다',
      ordinary: 'adj:평범한, 보통의',
    },
    sentences: [
      {
        en: 'In 1945, an American engineer named Percy Spencer was working on radar [equipment] when he noticed something strange.',
        ko: '1945년, 퍼시 스펜서라는 미국 기술자가 레이더 장비를 다루다가 이상한 걸 알아챘다.',
        chunks: [
          ['In 1945,', '1945년에'],
          ['an American engineer named Percy Spencer', '퍼시 스펜서라는 미국 기술자가'],
          ['was working on radar equipment', '레이더 장비로 작업하고 있었다'],
          ['when he noticed something strange.', '그때 이상한 것을 알아챘다'],
        ],
        tip: 'was ~ing when ...: 「~하고 있는데 그때 ...했다」. when 뒤가 갑자기 일어난 일.',
      },
      {
        en: 'A candy bar in his pocket had [melted|melt], even though the room was not hot.',
        ko: '방이 덥지도 않은데 주머니 속 초코바가 녹아 있었다.',
        chunks: [
          ['A candy bar in his pocket had melted,', '주머니 속 초코바가 녹아 있었다'],
          ['even though the room was not hot.', '방이 덥지 않았는데도'],
        ],
        tip: 'even though: 「~인데도」. 예상과 다른 일을 이을 때.',
      },
      {
        en: '[Curious|curious], he placed some corn kernels near the machine, and they soon began to pop.',
        ko: '궁금해진 그가 옥수수 알갱이를 기계 옆에 두자, 곧 알갱이가 톡톡 터지기 시작했다.',
        chunks: [
          ['Curious,', '궁금해서'],
          ['he placed some corn kernels near the machine,', '그는 옥수수 알갱이를 기계 근처에 두었다'],
          ['and they soon began to pop.', '그러자 곧 터지기 시작했다'],
        ],
        tip: '문장 앞 형용사 + 쉼표 (Curious,): 주어의 상태를 짧게 알려 준다 (「궁금해진 그는」).',
      },
      {
        en: 'Spencer realised that [invisible] microwaves given off by the [device] were heating the food.',
        ko: '스펜서는 그 장치에서 나오는 눈에 보이지 않는 마이크로파가 음식을 데우고 있다는 걸 깨달았다.',
        chunks: [
          ['Spencer realised', '스펜서는 깨달았다'],
          ['that invisible microwaves', '눈에 보이지 않는 마이크로파가'],
          ['given off by the device', '그 장치가 내뿜는'],
          ['were heating the food.', '음식을 데우고 있었다는 것을'],
        ],
        tip: 'give off: 「(빛, 열, 냄새를) 내뿜다」. given off by ~: 「~가 내뿜는」.',
      },
      {
        br: true,
        en: 'His company [patented|patent] the idea, and in 1947 it sold the first microwave oven.',
        ko: '그의 회사는 이 아이디어로 특허를 냈고, 1947년에 첫 전자레인지를 팔았다.',
        chunks: [
          ['His company patented the idea,', '그의 회사는 그 아이디어로 특허를 냈다'],
          ['and in 1947', '그리고 1947년에'],
          ['it sold the first microwave oven.', '첫 전자레인지를 팔았다'],
        ],
      },
      {
        en: 'It stood nearly two metres tall, weighed about 340 kilograms and cost around 5,000 dollars, so it was used mainly in restaurants and on ships.',
        ko: '이 첫 제품은 높이가 2m 가까이 되고 무게는 340kg쯤에 값은 5,000달러 안팎이어서, 주로 식당과 배에서 썼다.',
        chunks: [
          ['It stood nearly two metres tall,', '그것은 높이가 거의 2m였다'],
          ['weighed about 340 kilograms', '무게는 약 340kg이었다'],
          ['and cost around 5,000 dollars,', '그리고 값은 약 5,000달러였다'],
          ['so it was used mainly', '그래서 주로 쓰였다'],
          ['in restaurants and on ships.', '식당과 배에서'],
        ],
        tip: 'stand + 높이 + tall: 「높이가 ~이다」. 여기서 stand는 「서다」보다 「(크기가) ~이다」.',
      },
      {
        en: 'It took about twenty more years for smaller, cheaper models to reach [ordinary] kitchens.',
        ko: '더 작고 싼 제품이 보통 가정의 부엌까지 들어오기까지는 20년쯤 더 걸렸다.',
        chunks: [
          ['It took about twenty more years', '20년쯤 더 걸렸다'],
          ['for smaller, cheaper models', '더 작고 싼 모델이'],
          ['to reach ordinary kitchens.', '보통 부엌에 닿기까지'],
        ],
        tip: 'It takes + 시간 + for A to ~: 「A가 ~하는 데 (시간이) 걸리다」.',
      },
    ],
    quiz: {
      ctest: [1, 2],
      idea: {
        q: 'What is the passage mainly about?',
        options: [
          'How radar equipment was used to cook food during the war',
          'How a melted snack led to the microwave oven',
          'Why popcorn pops when it is heated',
          'Why restaurants refused to buy the first microwave ovens',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['The Accidental Birth of a Kitchen Machine', 'How Popcorn Became a Favorite Snack on Ships', 'Radar and the Second World War', 'Cooking Without Fire'],
        answer: 0,
      },
    },
  },
  {
    id: 'bubble-wrap',
    title: 'The Wallpaper Nobody Wanted',
    ko: '아무도 찾지 않은 벽지, 뽁뽁이',
    hook: '뽁뽁이는 원래 벽지로 만든 거였대요. 아무도 안 샀지만요.',
    level: 'B2',
    topic: '과학',
    gloss: {
      seal: 'v:봉하다, 꼭 붙이다',
      trap: 'v:가두다',
      commercial: 'adj:상업적인, 장사의',
      market: 'v:(상품을) 내놓아 팔다',
      breakthrough: 'n:돌파구, 큰 발전',
      launch: 'v:(제품을) 내놓다, 출시하다',
      absorb: 'v:흡수하다',
      delicate: 'adj:깨지기 쉬운, 섬세한',
    },
    sentences: [
      {
        en: 'In 1957, two engineers in New Jersey [sealed|seal] two plastic shower curtains together, [trapping|trap] air bubbles between them.',
        ko: '1957년 미국 뉴저지의 두 기술자가 비닐 샤워 커튼 두 장을 붙여 그 사이에 공기 방울을 가뒀다.',
        chunks: [
          ['In 1957,', '1957년에'],
          ['two engineers in New Jersey', '뉴저지의 두 기술자가'],
          ['sealed two plastic shower curtains together,', '플라스틱 샤워 커튼 두 장을 붙여 봉했다'],
          ['trapping air bubbles between them.', '그 사이에 공기 방울을 가두면서'],
        ],
        tip: '분사구문 trapping ~: 앞 동작의 결과를 덧붙인다 (「그래서 ~을 가두게 되었다」).',
      },
      {
        en: 'They hoped to sell the result as a new kind of textured wallpaper.',
        ko: '이들은 이걸 새로운 입체 벽지로 팔 생각이었다.',
        chunks: [
          ['They hoped to sell the result', '그들은 그 결과물을 팔기를 바랐다'],
          ['as a new kind of textured wallpaper.', '새로운 종류의 오돌토돌한 벽지로'],
        ],
        tip: 'sell A as B: A를 B로 (내세워) 팔다.',
      },
      {
        en: 'Unfortunately, few people wanted bubbly plastic on their walls, and the product was a [commercial] failure.',
        ko: '안타깝게도 벽에 오돌토돌한 비닐을 붙이고 싶어 하는 사람은 거의 없었고, 제품은 팔리지 않았다.',
        chunks: [
          ['Unfortunately,', '안타깝게도'],
          ['few people wanted bubbly plastic on their walls,', '벽에 뽁뽁이 비닐을 원하는 사람은 거의 없었다'],
          ['and the product was a commercial failure.', '그리고 그 제품은 상업적으로 실패했다'],
        ],
        tip: 'few + 복수 명사: 「거의 없는」. a few와 뜻이 반대다.',
      },
      {
        en: 'They then tried to [market] it as insulation for greenhouses, but that idea did not take off either.',
        ko: '그다음엔 온실 단열재로 팔아 보려 했지만, 그 생각도 잘 풀리지 않았다.',
        chunks: [
          ['They then tried to market it', '그들은 그다음 그것을 팔아 보려 했다'],
          ['as insulation for greenhouses,', '온실 단열재로'],
          ['but that idea did not take off either.', '하지만 그 생각도 뜨지 못했다'],
        ],
        tip: 'take off: 여기서는 「(일이) 잘되기 시작하다, 뜨다」. 부정문 끝 either: 「~도 (역시)」.',
      },
      {
        br: true,
        en: 'The [breakthrough] came when IBM [launched|launch] a new computer and needed a safe way to ship it.',
        ko: '돌파구는 IBM이 새 컴퓨터를 내놓고 그것을 안전하게 실어 보낼 방법을 찾을 때 찾아왔다.',
        chunks: [
          ['The breakthrough came', '돌파구가 찾아왔다'],
          ['when IBM launched a new computer', 'IBM이 새 컴퓨터를 출시했을 때'],
          ['and needed a safe way to ship it.', '그리고 그것을 안전하게 보낼 방법이 필요했을 때'],
        ],
      },
      {
        en: 'The bubbles could [absorb] shocks and protect [delicate] machines during transport, and IBM became one of the product’s first big customers.',
        ko: '공기 방울은 충격을 흡수해 운송 중인 예민한 기계를 지켜 줄 수 있었고, IBM은 이 제품의 첫 큰 고객 가운데 하나가 되었다.',
        chunks: [
          ['The bubbles could absorb shocks', '공기 방울은 충격을 흡수할 수 있었다'],
          ['and protect delicate machines', '그리고 섬세한 기계를 보호할 수 있었다'],
          ['during transport,', '운송 중에'],
          ['and IBM became one of the product’s first big customers.', '그리고 IBM은 그 제품의 첫 큰 고객 중 하나가 되었다'],
        ],
        tip: 'one of the + 복수 명사: 「~ 가운데 하나」. 뒤에 꼭 복수(customers).',
      },
      {
        en: 'Today the material is used all over the world, and for many people, popping the bubbles is almost as satisfying as opening the package itself.',
        ko: '오늘날 뽁뽁이는 전 세계에서 쓰이고, 많은 사람에게는 방울을 터뜨리는 재미가 택배 상자를 여는 재미만큼이나 쏠쏠하다.',
        chunks: [
          ['Today the material is used all over the world,', '오늘날 그 소재는 온 세상에서 쓰인다'],
          ['and for many people,', '그리고 많은 사람에게'],
          ['popping the bubbles is almost as satisfying', '방울 터뜨리기가 거의 그만큼 만족스럽다'],
          ['as opening the package itself.', '상자를 여는 것 자체만큼'],
        ],
        tip: 'as + 형용사 + as: 「~만큼 ...한」. 주어 popping the bubbles는 「방울 터뜨리기」.',
      },
    ],
    quiz: {
      ctest: [2, 3],
      idea: {
        q: 'What is the passage mainly about?',
        options: [
          'How a new kind of wallpaper became popular in the 1950s',
          'How bubble wrap found its real use after early failures',
          'Why IBM built its first computer',
          'How greenhouse owners discovered a cheap way to ship plants',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['From Failed Wallpaper to Packing Hero', 'How IBM Invented a New Kind of Plastic', 'Decorating Your Home in the 1950s', 'Why Plastic Is Bad for the Planet'],
        answer: 0,
      },
    },
  },
]

/** 12/11 밤에 더한 지문 (readings-more-*.ts, 발음은 x·xm 묶음) */
const WRITTEN: Reading[] = [...BASE_READINGS, ...MORE_READINGS_A, ...MORE_READINGS_B, ...MORE_READINGS_C, ...MORE_READINGS_D, ...MORE_READINGS_E, ...MORE_READINGS_F]

/**
 * 보기 순서를 글마다 섞는다 (12/27). 적어 둔 순서로는 요지의 절반이 둘째, 제목의 셋 가운데 둘이 첫째가 정답이고 넷째는 거의 없었다.
 * 글 id 로 정해서 같은 글은 늘 같은 순서다 (하던 판을 이어 풀 때 고른 자리가 바뀌지 않게)
 */
function mixed(c: Choice, key: string): Choice {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619)
  const order = c.options.map((_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822519) ^ i
    const j = (h >>> 8) % (i + 1)
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return { ...c, options: order.map((i) => c.options[i]), answer: order.indexOf(c.answer) }
}

export const READINGS: Reading[] = WRITTEN.map((r) => ({
  ...r,
  quiz: { ...r.quiz, idea: mixed(r.quiz.idea, `${r.id}:idea`), title: mixed(r.quiz.title, `${r.id}:title`) },
}))

/** [모양|기본형] 표시를 걷어 낸 평문 */
export const plainText = (en: string) => en.replace(/\[([^\]|]+)(\|[^\]]+)?\]/g, '$1')
