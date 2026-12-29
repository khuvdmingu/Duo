/**
 * 소리가 같은 단어 묶음 (12/27).
 * 듣고 쓰기 카드는 소리만 들려준다. 그래서 wait 를 듣고 weight 라고 쓴 답을 틀렸다고 할 수 없다.
 * 여기에 있는 단어는 그 카드에 뜻을 같이 보여 줘서 답이 하나가 되게 한다.
 *
 * - 미국 발음 기준이다. 아주 비슷해서 단어 하나만 듣고는 가르기 어려운 것(affect/effect, latter/ladder, vary/very)도 넣었다.
 * - 배우는 사람이 떠올릴 만한 짝만 넣었다. bus/buss, clime/climb 처럼 상대가 드문 말이면 뺐다.
 * - 활용형은 흔한 것만(past/passed, new/knew).
 */
const GROUPS = `
ad add|aid aide|air heir|aisle isle|aloud allowed|altar alter|ant aunt|ascent assent|assistance assistants|attendance attendants|aural oral
bail bale|band banned|bare bear|base bass|be bee|beat beet|berry bury|berth birth|billed build|bin been|bite byte|blew blue|bloc block|board bored
boar bore|boarder border|bolder boulder|born borne|brake break|bread bred|but butt|buy by bye|canvas canvass|capital capitol|carat carrot|cash cache
cast caste|ceiling sealing|cell sell|censor sensor|cent scent sent|cents sense|cereal serial|chance chants|chord cord|cite sight site|clause claws
close clothes|coarse course|colonel kernel|complement compliment|core corps|council counsel|councillor counsellor|creak creek|crews cruise|cue queue
currant current|cymbal symbol|dam damn|dear deer|descent dissent|desert dessert|dew do due|die dye|discreet discrete|draft draught|dual duel|earn urn|eight ate
ensure insure|eye i|faint feint|fair fare|feat feet|fir fur|flair flare|flea flee|flew flu|flour flower|for four|foreword forward|forth fourth|foul fowl
gait gate|gene jean|gilt guilt|gorilla guerrilla|grate great|groan grown|guessed guest|hair hare|hall haul|hay hey|heal heel|hear here|heard herd
heroin heroine|hi high|higher hire|him hymn|hoarse horse|hole whole|holy wholly|hostel hostile|hour our|hours ours|idle idol|allusion illusion|in inn|key quay
knead need|knew new|knight night|knot not|know no|knows nose|lain lane|ladder latter|leader liter|leak leek|leased least|lessen lesson|loan lone
made maid|mail male|main mane|maize maze|manner manor|marshal martial|meat meet|medal metal meddle|might mite|miner minor|missed mist|moose mousse
morning mourning|muscle mussel|naval navel|none nun|oar or ore|oh owe|one won|packed pact|pail pale|pain pane|pair pear|passed past|patience patients
pause paws|peace piece|peak peek|pedal petal|peer pier|phase faze|plain plane|pole poll|poor pour pore|practice practise|pray prey|presence presents
prince prints|principal principle|profit prophet|rain reign rein|raise rays|rap wrap|real reel|residence residents|rider writer|right write rite
ring wring|road rode|role roll|root route|rose rows|sail sale|scene seen|sea see|seam seem|seas seize|sew so sow|shear sheer|side sighed|sink sync
soar sore|soared sword|sole soul|some sum|son sun|stair stare|stake steak|stationary stationery|steal steel|storey story|straight strait|suite sweet
tacks tax|tail tale|taught taut|tea tee|team teem|tear tier|their there|threw through|throne thrown|tide tied|to too two|toe tow|troop troupe
vain vein|vary very|veil vale|verses versus|waist waste|wait weight|waive wave|war wore|warn worn|way weigh|weak week|wear where|weather whether
which witch|whine wine|who's whose|wood would|yolk yoke|you're your|accept except|affect effect|instance instants|bidder bitter|tidal title
`

export const HOMOPHONES: readonly (readonly string[])[] = GROUPS.split(/[|\n]/)
  .map((g) => g.trim())
  .filter(Boolean)
  .map((g) => g.split(' '))

const GROUP_OF: ReadonlyMap<string, readonly string[]> = new Map(HOMOPHONES.flatMap((g) => g.map((w) => [w, g] as const)))

/** 소리도 뜻도 같아 뜻을 보여 줘도 가를 수 없는 짝: 듣고 쓰기에서는 둘 다 받는다 (12/28) */
const TWINS = [['license', 'licence'], ['program', 'programme'], ['ton', 'tonne']]
export const soundTwins = (lemma: string): string[] => TWINS.find((g) => g.includes(lemma.toLowerCase()))?.filter((x) => x !== lemma.toLowerCase()) ?? []

/** 품사에 따라 소리가 달라, 위 묶음에 글자가 있어도 그 품사로는 소리가 같지 않은 카드 (12/29). desert(사막)와 dessert, tear(찢다)와 tier */
const OTHER_SOUND = new Set(['desert#n', 'tear#v', 'close#adj', 'close#adv'])

/** 소리만 듣고는 다른 단어와 가를 수 없는 단어인지. 카드 번호를 알면 품사까지 본다 */
export const hasHomophone = (lemma: string, id = '') => !OTHER_SOUND.has(id) && GROUP_OF.has(lemma.toLowerCase())

/** 두 단어의 소리가 같은지 (같은 단어면 false) */
export const sameSound = (a: string, b: string, id = '') => !OTHER_SOUND.has(id) && a.toLowerCase() !== b.toLowerCase() && !!GROUP_OF.get(a.toLowerCase())?.includes(b.toLowerCase())
