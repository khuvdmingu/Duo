/**
 * 「헷갈리는 철자」에서 영어 문장만 봐서는 품사가 같은 다른 보기도 어울리는 단어 (12/27).
 * 예: The health ___ announced new rules for hospitals. → minister 도 ministry 도 말이 된다.
 * 이 단어의 문제는 고르기 전에 해석을 같이 보여 준다 (features/study/ConfuseScreen.tsx 의 hint).
 *
 * 품사가 같은 보기가 있는 문제 594개를 모두 읽어 고른 것이다 (단어마다 문제로 나가는 예문은 하나: 빈칸 단어가 기본형인 첫 문장).
 * 그 예문을 한쪽만 맞게 바꾸면 여기서 빼도 된다. 품사가 다른 보기는 문장 자리로 갈리니 보지 않았다.
 */
export const BOTH_FIT: ReadonlySet<string> = new Set([
  // 둘 다 자연스럽게 읽히는 것
  'competitor#n', // competition: Our biggest ___ has just launched a cheaper phone.
  'conclude#v', // concede: The authors ___ that more research is needed.
  'concede#v', // conclude: The coach had to ___ that the other team played better.
  'minister#n', // ministry: The health ___ announced new rules for hospitals.
  'ministry#n', // minister: The ___ of education announced changes to the national exam.
  'amusing#adj', // amazing: He told an ___ story about his first day at work.
  'defender#n', // defence: The ___ stopped the striker from scoring.
  'administrator#n', // administration: The school ___ sent an email about the new schedule.
  'adoption#n', // addition: The ___ of the new software saved the team many hours.
  'compile#v', // combine: The assistant will ___ the survey results into a single report by Friday.
  'indicator#n', // indication: Rising prices are an important ___ of how the economy is doing.
  'prosecutor#n', // prosecution: The ___ asked the witness several questions about that night.
  // 한쪽이 더 낫지만 다른 쪽도 틀렸다고 하기 어려운 것
  'product#n', // project: The company's new ___ is a phone that folds like paper.
  'historical#adj', // historic: The museum keeps many ___ documents from the early 1800s.
  'adopt#v', // adapt: Several hospitals have begun to ___ the new safety guidelines.
  'dismiss#v', // discuss: Don't ___ her suggestion before you hear the details.
  'facility#n', // faculty: The university has an excellent sports ___.
  'analyst#n', // analysis: A financial ___ explained the changes in the market.
  'excessive#adj', // extensive: ___ screen time can harm your eyes.
  'exclusive#adj', // explosive: The magazine published an ___ interview with the famous singer.
  'explosive#adj', // expensive: Workers must handle ___ chemicals with great care in the laboratory.
  'generic#adj', // general: Using a ___ cover letter will not impress most employers.
  // 아래 둘은 해석이 둘 다 「끼어들다」라 해석을 봐도 잘 갈리지 않는다. 해석을 고치면 미리 만든 한국어 음성 두 개가 폰 음성으로 바뀌니, 음성을 다시 만들 때 같이 고친다
  'interfere#v', // intervene: Please do not ___ in other people's private conversations.
  'intervene#v', // interfere: The teacher had to ___ in the argument.
  'specimen#n', // species: The biology student examined a plant ___ under the microscope.
  'shout#v', // shoot: Don't ___ at the dog; he is just happy to see you.
  'track#n', // truck: We followed a muddy ___ through the forest and found a lost shoe.
  'country#n', // county: Which ___ would you like to visit first if you won a free ticket?
  'county#n', // country: The nearest hospital is in the next ___.
  'exploit#v', // explore: We should ___ this opportunity.
  'extensive#adj', // expensive: The report is based on ___ research.
  'indication#n', // indicator: There is no ___ that prices will fall soon.
  'loyal#adj', // local: The restaurant has many ___ customers who visit weekly.
  'bench#n', // beach: We sat on a ___ by the lake and shared lunch.
  'reverse#v', // release: The court decided to ___ the earlier decision.
  'quietly#adv', // quickly: The cat walked ___ across the keyboard and sent my boss an email.
  'quickly#adv', // quietly: She ___ hid the cake when she heard her brother's steps.
])

/** 품사가 다른 보기인데도 문장에 어울리는 단어 (12/28) */
export const ODD_FIT: ReadonlySet<string> = new Set([
  'reading#n', // relaxing: ___ in a hammock is my idea of a perfect afternoon.
])
