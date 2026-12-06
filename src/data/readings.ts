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

export const READINGS: Reading[] = [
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
        tip: 'each one: 「하나하나 모두」. 뒤에 단수 동사 has 가 온다.',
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
        tip: ', which 는 앞 문장 전체를 받는다 (「그리고 그 사실이」). prefer A to B: B보다 A를 좋아하다.',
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
        tip: 'little + 셀 수 없는 명사 = 「거의 없는」 (a little 은 「조금 있는」).',
      },
    ],
    quiz: {
      ctest: [1, 2],
      idea: {
        q: 'What is the passage mainly about?',
        options: [
          'How octopuses hunt in the deep sea',
          'The unusual hearts and blood of octopuses',
          'Why iron is important for all animals',
          'How fast octopuses can swim',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['The Fastest Swimmer in the Sea', 'An Animal With Extra Hearts and Unusual Blood', 'Iron and the Human Body', 'Life in Shallow Water'],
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
        tip: '쉼표 사이의 명사는 앞 명사를 다시 설명하는 동격. 건너뛰고 Wombats ... are 를 먼저 잡자.',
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
        tip: 'Some ~ while others ~: 「어떤 것은 ~, 다른 것은 ~」 대조. 여기서 while 은 「동안」이 아니라 「반면」.',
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
        tip: 'stop A from ~ing: A가 ~하지 못하게 막다 (prevent A from ~ing 와 같다).',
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
          'How wombats dig their burrows',
          'How and why wombats produce cube-shaped droppings',
          'The history of the Ig Nobel Prize',
        ],
        answer: 2,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['Australia’s Strangest Prize', 'The Secret Behind Square Droppings', 'Animals That Live Underground', 'How to Mark a Territory'],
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
        tip: 'much + 비교급: 「훨씬 ~한」 (very 는 비교급 앞에 쓰지 않는다).',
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
          'How scientists first reached Venus',
          'Why Earth has seasons',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['The Planet With Two Moons', 'A Planet That Turns Slowly and Backwards', 'Sunrise Over the Ocean', 'Earth’s Closest Star'],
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
        tip: 'feel like + 명사: 「~처럼 느껴지다」. 부사 astonishingly 가 형용사 long 을 꾸민다.',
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
        tip: 'take place = happen. 계획된 행사·사건에 자주 쓴다.',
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
        tip: 'closer to A than to B: 비교 대상 A, B 앞에 같은 전치사 to 가 짝을 이룬다.',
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
        tip: 'picture 는 동사로 「머릿속에 그리다」 (imagine). 명사로만 알면 헷갈린다.',
      },
    ],
    quiz: {
      ctest: [2, 3],
      idea: {
        q: 'What is the main point of the passage?',
        options: [
          'Cleopatra helped build the Great Pyramid.',
          'Ancient Egyptian history covers a surprisingly long period.',
          'The Moon landing was inspired by Egypt.',
          'The Colosseum is older than the pyramids.',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['How the Pyramids Were Built', 'The Last Queen’s Secret Tomb', 'How Long Ancient Egypt Really Lasted', 'Rome Versus Egypt'],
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
        tip: '주어가 길 때: many of the crows [that ~] had ... 처럼 that 절을 괄호로 묶고 동사 had 를 찾는다.',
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
        tip: 'pass A on: A를 (다음으로) 전하다. 목적어가 짧으면 pass it on 처럼 사이에 들어간다.',
      },
    ],
    quiz: {
      ctest: [2, 3],
      idea: {
        q: 'What does the study suggest?',
        options: [
          'Crows are afraid of all humans.',
          'Rubber masks protect people from birds.',
          'Crows remember faces and share that information.',
          'Crows forget danger after a few weeks.',
        ],
        answer: 2,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['Birds That Remember Who Scared Them', 'How to Catch a Wild Bird', 'The Best Masks for Halloween', 'Why Birds Fly South'],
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
        tip: 'long before ~: 「~보다 훨씬 전에」. long 이 시간의 길이를 강조한다.',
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
        tip: 'by contrast / in contrast: 대조 신호. 앞 문장과 숫자·성질을 견주게 된다.',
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
        tip: 'the one = the mass extinction. 앞 명사를 되풀이하지 않으려고 one 을 쓴다.',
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
          'Trees helped sharks survive extinctions.',
          'Sharks caused the dinosaurs to die out.',
          'Fossils of sharks are very rare.',
        ],
        answer: 0,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['The First Forests', 'How Dinosaurs Disappeared', 'Ancient Survivors of the Sea', 'What Sharks Eat'],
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
        tip: 'go bad: 「상하다」. 이때 go 는 「~하게 되다」 (go wrong, go missing).',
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
        tip: 'lie in ~: 「~에 있다」 (원인·핵심이 어디에 있는지). 다음 문장들이 그 설명.',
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
          'Because bees protect it from people',
          'Because it was made in ancient Egypt',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['Why Honey Lasts for Thousands of Years', 'How Bees Make Wax', 'Treasures of the Pharaohs', 'Why Bacteria Love Sugar'],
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
        tip: 'count as ~: 「~로 치다, ~에 들다」. 여기서 count 는 「세다」가 아니다.',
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
          'How to grow strawberries at home',
          'The scientific definition of a berry',
          'Why supermarkets sell so many bananas',
          'The health benefits of fruit',
        ],
        answer: 1,
      },
      title: {
        q: 'Select the best title for the passage.',
        options: ['What Scientists Really Mean by “Berry”', 'A Trip to the Supermarket', 'The Sweetest Fruit in the World', 'How Flowers Attract Bees'],
        answer: 0,
      },
    },
  },
]

/** [모양|기본형] 표시를 걷어 낸 평문 */
export const plainText = (en: string) => en.replace(/\[([^\]|]+)(\|[^\]]+)?\]/g, '$1')
