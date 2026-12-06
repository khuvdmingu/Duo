/*
 * 시작용 단어 (122개). 앱을 바로 써 볼 수 있게 넣은 임시 목록이다.
 * - 수준(A2~C1)은 Oxford 5000 기준 추정값이다. 공식 목록을 넣으면 덮어쓴다.
 * - 형식: 표제어|품사|수준|뜻|예문|예문 해석
 *   뜻: 많이 쓰이는 순서로 ; 로 나눈다. 첫 뜻이 대표 뜻이고 예문도 대표 뜻으로 쓴다.
 *       품사가 다른 뜻은 앞에 n: v: adj: adv: 를 붙인다.
 *   예문: 목표 단어를 [대괄호]로 표시
 */
export const SEED_VERSION = 2

export const SEED = `
accept|v|A2|받아들이다; 인정하다|She decided to [accept] the job offer.|그녀는 그 일자리 제안을 받아들이기로 했다.
borrow|v|A2|빌리다|Can I [borrow] your pen for a minute?|펜 잠깐 빌려도 될까요?
choose|v|A2|고르다, 선택하다|You can [choose] any seat you like.|원하는 자리 아무 데나 고르면 된다.
describe|v|A2|묘사하다, 설명하다|Can you [describe] the man you saw?|본 남자를 묘사해 줄 수 있어요?
improve|v|A2|나아지다, 개선하다|Her English has [improved] a lot this year.|그녀의 영어는 올해 많이 늘었다.
prefer|v|A2|더 좋아하다|I [prefer] tea to coffee.|나는 커피보다 차가 더 좋다.
protect|v|A2|보호하다, 지키다|Sunscreen helps [protect] your skin.|선크림은 피부를 보호하는 데 도움이 된다.
receive|v|A2|받다|Did you [receive] my email?|내 이메일 받았어요?
suggest|v|A2|제안하다; 암시하다|I [suggest] we leave early.|일찍 출발하는 게 좋겠어요.
careful|adj|A2|조심하는, 신중한|Be [careful] when you cross the road.|길 건널 때 조심해.
achieve|v|B1|이루다, 달성하다|She worked hard to [achieve] her goals.|그녀는 목표를 이루려고 열심히 노력했다.
afford|v|B1|(돈·시간의) 여유가 있다|We can't [afford] a new car this year.|올해는 새 차를 살 여유가 없다.
attempt|n|B1|시도; v:시도하다|He passed the test on his first [attempt].|그는 첫 시도에 시험에 붙었다.
aware|adj|B1|알고 있는, 의식하는|Are you [aware] of the risks?|위험을 알고 있나요?
brief|adj|B1|짧은, 간단한|She gave a [brief] summary of the report.|그녀는 보고서를 짧게 요약해 주었다.
claim|v|B1|주장하다; (권리를) 요구하다; n:주장|He [claims] that he saw a ghost.|그는 유령을 봤다고 주장한다.
confident|adj|B1|자신 있는; 확신하는|I feel [confident] about the interview.|면접에 자신이 있다.
convince|v|B1|납득시키다; 설득하다|She [convinced] me that she was right.|그녀는 자기가 옳다고 나를 납득시켰다.
decrease|v|B1|줄다, 줄이다; n:감소|The number of students has [decreased].|학생 수가 줄었다.
deserve|v|B1|~을 받을 만하다|You [deserve] a break after all that work.|그렇게 일했으니 쉴 자격이 있다.
encourage|v|B1|격려하다; 장려하다|My parents always [encouraged] me to try new things.|부모님은 늘 새로운 걸 해 보라고 격려해 주셨다.
estimate|v|B1|추정하다, 어림잡다; n:추정치|They [estimate] the trip will take three hours.|그들은 여행이 세 시간 걸릴 거라고 어림잡는다.
force|v|B1|억지로 ~하게 하다; n:힘; n:군대|The rain [forced] us to cancel the game.|비 때문에 우리는 경기를 취소할 수밖에 없었다.
generous|adj|B1|너그러운, 후한|It was [generous] of you to help.|도와주다니 정말 너그러우시네요.
ignore|v|B1|무시하다|He [ignored] my advice.|그는 내 충고를 무시했다.
involve|v|B1|수반하다, 포함하다; 참여시키다|The job [involves] a lot of travel.|그 일은 출장이 많다.
mention|v|B1|언급하다, 말하다|She didn't [mention] the meeting.|그녀는 회의 얘기를 하지 않았다.
previous|adj|B1|이전의|I met him at a [previous] job.|그를 예전 직장에서 만났다.
rely|v|B1|의지하다, 믿다|You can [rely] on me.|나를 믿어도 돼.
survive|v|B1|살아남다; 견뎌 내다|Only two people [survived] the crash.|그 사고에서 두 명만 살아남았다.
abandon|v|B2|버리다, 떠나다; 포기하다|They had to [abandon] the car in the snow.|그들은 눈 속에 차를 버리고 가야 했다.
accurate|adj|B2|정확한|The report gives an [accurate] picture of the problem.|그 보고서는 문제를 정확하게 보여 준다.
adapt|v|B2|적응하다; 맞추다; 각색하다|Animals [adapt] to cold weather in many ways.|동물은 여러 방식으로 추운 날씨에 적응한다.
adequate|adj|B2|충분한, 적절한|The room has [adequate] space for ten people.|그 방은 열 명이 쓰기에 충분히 넓다.
adjust|v|B2|조정하다, 맞추다; 적응하다|You can [adjust] the height of the chair.|의자 높이를 조정할 수 있다.
adopt|v|B2|채택하다; 입양하다|The school [adopted] a new grading system.|학교는 새 채점 방식을 채택했다.
alter|v|B2|바꾸다, 변경하다|We had to [alter] our plans because of the weather.|날씨 때문에 계획을 바꿔야 했다.
anticipate|v|B2|예상하다; 기대하다|We don't [anticipate] any problems.|아무 문제도 없을 것으로 예상한다.
apparent|adj|B2|분명한; 겉보기의|For no [apparent] reason, he started laughing.|뚜렷한 이유도 없이 그가 웃기 시작했다.
assess|v|B2|평가하다|Teachers [assess] students' progress every term.|교사들은 학기마다 학생들의 발전을 평가한다.
assume|v|B2|추정하다, 가정하다; (책임을) 맡다|I [assume] you have already eaten.|이미 먹었을 거라고 생각해.
capable|adj|B2|~할 수 있는; 유능한|She is [capable] of running the whole project.|그녀는 프로젝트 전체를 이끌 능력이 있다.
clarify|v|B2|명확하게 하다|Could you [clarify] what you mean?|무슨 뜻인지 분명히 말해 줄래요?
collapse|v|B2|무너지다, 붕괴하다; 쓰러지다|The old bridge [collapsed] last night.|오래된 다리가 어젯밤 무너졌다.
confront|v|B2|맞서다, 직면하다|We must [confront] the problem directly.|우리는 그 문제에 정면으로 맞서야 한다.
consistent|adj|B2|일관된, 한결같은; (~와) 일치하는|Her work has been [consistent] all year.|그녀의 일은 일 년 내내 한결같았다.
controversial|adj|B2|논란이 많은|The new law is highly [controversial].|새 법은 논란이 매우 많다.
convey|v|B2|전달하다; 운반하다|Words cannot [convey] how grateful I am.|얼마나 감사한지 말로 다 전할 수 없다.
crucial|adj|B2|매우 중요한, 결정적인|Sleep is [crucial] for memory.|잠은 기억에 아주 중요하다.
decline|v|B2|줄어들다, 감소하다; 거절하다; n:감소|Sales have [declined] by ten percent.|매출이 10퍼센트 줄었다.
distinct|adj|B2|뚜렷이 다른, 별개의; 뚜렷한|There are two [distinct] groups of birds here.|여기에는 뚜렷이 다른 두 무리의 새가 있다.
diverse|adj|B2|다양한|The city has a [diverse] population.|그 도시는 인구 구성이 다양하다.
dominate|v|B2|지배하다; 우세하다|One company [dominates] the market.|한 회사가 시장을 지배한다.
eliminate|v|B2|없애다, 제거하다; 탈락시키다|The new system will [eliminate] paperwork.|새 시스템은 서류 작업을 없앨 것이다.
emerge|v|B2|나타나다; 드러나다, 알려지다|New problems [emerged] during the test.|시험 중에 새로운 문제가 나타났다.
enhance|v|B2|높이다, 향상시키다|Good lighting can [enhance] a room.|좋은 조명은 방을 돋보이게 한다.
ensure|v|B2|반드시 ~하게 하다, 보장하다|Please [ensure] that the door is locked.|문이 꼭 잠겨 있도록 해 주세요.
evaluate|v|B2|평가하다|We need to [evaluate] the results carefully.|결과를 신중하게 평가해야 한다.
exaggerate|v|B2|과장하다|Don't [exaggerate] — it wasn't that bad.|과장하지 마. 그렇게 나쁘진 않았어.
exceed|v|B2|넘다, 초과하다|The cost must not [exceed] 100 dollars.|비용이 100달러를 넘으면 안 된다.
fundamental|adj|B2|근본적인, 기본적인|There is a [fundamental] difference between them.|둘 사이에는 근본적인 차이가 있다.
generate|v|B2|만들어 내다; (전기·열을) 발생시키다|The project will [generate] new jobs.|그 사업은 새 일자리를 만들어 낼 것이다.
illustrate|v|B2|(예를 들어) 보여 주다, 설명하다; 삽화를 넣다|This example [illustrates] the problem well.|이 예가 문제를 잘 보여 준다.
impose|v|B2|부과하다; 강요하다|The city [imposed] a new tax on plastic bags.|시는 비닐봉지에 새 세금을 부과했다.
inevitable|adj|B2|피할 수 없는, 필연적인|Change is [inevitable].|변화는 피할 수 없다.
interpret|v|B2|해석하다; 통역하다|How do you [interpret] these results?|이 결과를 어떻게 해석하나요?
neglect|v|B2|소홀히 하다, 방치하다|He [neglected] his health for years.|그는 몇 년 동안 건강을 돌보지 않았다.
obtain|v|B2|얻다, 획득하다|You need to [obtain] permission first.|먼저 허가를 받아야 한다.
perceive|v|B2|인식하다, 여기다; 감지하다|Many people [perceive] him as shy.|많은 사람이 그를 수줍은 사람으로 여긴다.
precise|adj|B2|정확한, 정밀한|Can you give me the [precise] time?|정확한 시간을 알려 줄 수 있어요?
pursue|v|B2|추구하다, 계속하다; 뒤쫓다|She wants to [pursue] a career in law.|그녀는 법조계에서 일하고 싶어 한다.
reluctant|adj|B2|꺼리는, 마지못한|He was [reluctant] to talk about it.|그는 그 얘기를 하기 꺼렸다.
retain|v|B2|유지하다, 보유하다; 기억하다|The town has [retained] its old charm.|그 마을은 옛 매력을 그대로 간직하고 있다.
substantial|adj|B2|상당한; 튼튼한|They made a [substantial] profit last year.|그들은 작년에 상당한 이익을 냈다.
subtle|adj|B2|미묘한; 교묘한|There is a [subtle] difference in meaning.|뜻에 미묘한 차이가 있다.
sufficient|adj|B2|충분한|We don't have [sufficient] time to finish.|끝낼 시간이 충분하지 않다.
vulnerable|adj|B2|취약한, 연약한|Children are especially [vulnerable] to the heat.|아이들은 특히 더위에 약하다.
acknowledge|v|C1|인정하다; (받았음을) 알리다|He [acknowledged] that he had made a mistake.|그는 자기가 실수했다고 인정했다.
advocate|v|C1|옹호하다, 지지하다; n:옹호자|She [advocates] free education for all.|그녀는 모두를 위한 무상 교육을 지지한다.
allocate|v|C1|할당하다, 배분하다|The school [allocated] more money to science.|학교는 과학에 예산을 더 배정했다.
ambiguous|adj|C1|모호한, 애매한|The question was [ambiguous], so many students got it wrong.|문제가 애매해서 많은 학생이 틀렸다.
arbitrary|adj|C1|임의의, 제멋대로인|The rules seem completely [arbitrary].|그 규칙들은 완전히 제멋대로인 것 같다.
attain|v|C1|이루다, 달성하다; (나이·수준에) 이르다|Few students [attain] such high scores.|그렇게 높은 점수를 받는 학생은 드물다.
coherent|adj|C1|일관성 있는, 논리적인|Write a clear and [coherent] answer.|분명하고 논리적인 답을 쓰세요.
coincide|v|C1|동시에 일어나다; 일치하다|My birthday [coincides] with the holiday.|내 생일이 휴일과 겹친다.
compensate|v|C1|보상하다; (부족을) 메우다|The company will [compensate] you for the damage.|회사가 피해를 보상해 줄 것이다.
comprise|v|C1|~으로 이루어지다, 구성되다|The team [comprises] five members.|그 팀은 다섯 명으로 이루어져 있다.
contemplate|v|C1|심사숙고하다, 고려하다; 응시하다|She is [contemplating] a move to Canada.|그녀는 캐나다로 이사하는 것을 고민하고 있다.
depict|v|C1|묘사하다, 그리다|The painting [depicts] a busy market.|그 그림은 북적이는 시장을 그리고 있다.
derive|v|C1|끌어내다, 얻다; 유래하다|She [derives] great pleasure from reading.|그녀는 독서에서 큰 즐거움을 얻는다.
deteriorate|v|C1|악화되다|His health [deteriorated] quickly.|그의 건강이 빠르게 나빠졌다.
diminish|v|C1|줄어들다, 약해지다; 깎아내리다|The pain will [diminish] over time.|시간이 지나면 통증이 줄어들 것이다.
elaborate|v|C1|자세히 설명하다; adj:정교한|Could you [elaborate] on that point?|그 부분을 좀 더 자세히 설명해 줄래요?
explicit|adj|C1|명백한, 분명한; (내용이) 노골적인|The instructions were very [explicit].|안내는 아주 분명했다.
exploit|v|C1|이용하다, 활용하다; 착취하다|We should [exploit] this opportunity.|우리는 이 기회를 잘 활용해야 한다.
facilitate|v|C1|쉽게 하다, 촉진하다|The new software [facilitates] communication.|새 소프트웨어는 소통을 쉽게 해 준다.
feasible|adj|C1|실현 가능한|Is it [feasible] to finish by Friday?|금요일까지 끝내는 게 가능할까?
fluctuate|v|C1|오르내리다, 변동하다|Prices [fluctuate] from week to week.|가격이 주마다 오르내린다.
hence|adv|C1|그러므로, 따라서|The road was closed, [hence] the delay.|길이 막혀 있었고, 그래서 늦었다.
implement|v|C1|시행하다, 실행하다; n:도구|The school will [implement] the new rules next year.|학교는 내년에 새 규칙을 시행한다.
incentive|n|C1|동기, 장려책|Lower prices are an [incentive] to buy now.|가격이 내려서 지금 살 이유가 생겼다.
incorporate|v|C1|포함하다, 통합하다|We [incorporated] your ideas into the plan.|당신의 아이디어를 계획에 반영했다.
inherent|adj|C1|내재된, 고유한|There are risks [inherent] in any new business.|모든 새 사업에는 위험이 따르기 마련이다.
initiate|v|C1|시작하다, 착수하다|The government [initiated] a new program.|정부가 새 프로그램을 시작했다.
intervene|v|C1|개입하다; 끼어들다|The teacher had to [intervene] in the argument.|선생님이 말다툼에 끼어들어야 했다.
persist|v|C1|계속되다, 지속되다; 고집하다|If the pain [persists], see a doctor.|통증이 계속되면 병원에 가세요.
predominantly|adv|C1|대부분, 주로|The audience was [predominantly] young.|관객은 대부분 젊은 사람이었다.
preliminary|adj|C1|예비의, 사전의|These are only [preliminary] results.|이건 예비 결과일 뿐이다.
presume|v|C1|추정하다, 여기다|I [presume] you know the rules.|규칙은 알고 있을 거라 생각해요.
prevail|v|C1|우세하다, 이기다; 널리 퍼져 있다|In the end, common sense [prevailed].|결국 상식이 이겼다.
prohibit|v|C1|금지하다|Smoking is [prohibited] in the building.|건물 안에서는 흡연이 금지되어 있다.
prominent|adj|C1|중요한, 저명한; 눈에 잘 띄는|She is a [prominent] scientist.|그녀는 저명한 과학자다.
reinforce|v|C1|강화하다; 보강하다|Practice [reinforces] what you learn.|연습은 배운 것을 굳혀 준다.
rigid|adj|C1|엄격한, 융통성 없는; 뻣뻣한|The school has very [rigid] rules.|그 학교는 규칙이 아주 엄격하다.
scope|n|C1|범위; 여지|That question is beyond the [scope] of this course.|그 질문은 이 강의의 범위를 벗어난다.
scrutiny|n|C1|정밀 조사; 감시|The plan came under close [scrutiny].|그 계획은 꼼꼼한 검토를 받았다.
thereby|adv|C1|그렇게 함으로써|He saved money, [thereby] reducing his stress.|그는 돈을 모았고, 덕분에 스트레스가 줄었다.
undergo|v|C1|겪다, 받다|The building is [undergoing] repairs.|그 건물은 수리 중이다.
undermine|v|C1|약화시키다, 훼손하다|Lack of sleep can [undermine] your health.|잠이 부족하면 건강이 나빠질 수 있다.
underlying|adj|C1|근본적인, 밑에 깔린|We need to find the [underlying] cause.|근본 원인을 찾아야 한다.
viable|adj|C1|실행 가능한; (생물이) 생존 가능한|Solar power is a [viable] option.|태양광은 현실적인 선택지다.
yield|v|C1|(결과를) 내다, 산출하다; 굴복하다, 양보하다; n:수확량|The study [yielded] interesting results.|그 연구는 흥미로운 결과를 냈다.
`
