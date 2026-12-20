# K1·K2·K5 묶음 패치 (`K125.diff`)

대상 브랜치는 `duet-review-1220` (HEAD `aac56a399`)입니다. 적용은 `git apply -p1 K125.diff`로 하면 되고, `git apply --check`는 통과했습니다.

## 무엇을 바꿨나

정답으로 받아 주는 다른 철자를 한 곳(`src/lib/wordForms.ts`의 `acceptAlts`)에서 정하도록 모았습니다. 받아 주는 철자는 아래 두 가지뿐입니다.

1. 같은 칸에 `a/b`로 함께 적힌 불규칙형 (burned/burnt, dreamed/dreamt). 다른 칸에 있는 꼴(began 자리에 begun, good 자리에 better)은 받지 않습니다.
2. `spelling-variants.json`에서 사람이 확인한 영·미 철자 짝을, 목표와 같은 꼴 종류로 맞춘 것 (flavours ↔ flavors, realized ↔ realised).

`misspell.ts`의 `spellingVariants`는 고치지 않았고, 이제는 틀린 보기를 거르는 데에만 쓰입니다. 채점 코드는 이 함수를 더 이상 부르지 않습니다.

| 파일 | 바뀐 내용 |
|---|---|
| `src/lib/wordForms.ts` | `acceptAlts(w, target)`와 `variantPairs(words)`를 추가했습니다. `variantPairs`는 모든 단어에 `acceptAlts`를 돌려 양쪽 방향의 짝 표를 만듭니다. |
| `src/features/compose/tokens.ts` | `Lexicon.alt`를 추가했고, `buildLexicon`에서 `variantPairs`로 채웁니다. |
| `src/features/compose/grade.ts` | `sameTok(a, b, alt?)`가 `spellingVariants` 대신 `alt`를 봅니다. `subCost`와 `align`이 `alt`를 넘겨받고, `gradeToks`·`gradeWrite`·`gradeFix`·`gradeType`(L4 쓰기 칸)이 `lex.alt`를 씁니다. |
| `src/features/compose/practice.ts` | `makeFixItem`의 `align` 호출에 `lex.alt`를 넘겨서, 문항을 만들 때와 채점할 때 같은 기준을 쓰게 했습니다. |
| `src/features/study/Cards.tsx` | 빈칸 카드는 `acceptAlts(word, t.target)`, 듣기 카드는 `acceptAlts(word, word.lemma)`를 넘깁니다. 이전에는 `word.forms`를 통째로 넘겼습니다. |
| `src/srs/grading.ts` | `acceptTyped` 주석만 고쳤습니다. 띄어쓰기·하이픈을 지우는 12/10 Q3 동작은 그대로입니다. |
| 시험 3개 | `wordForms.test.ts`, `grading.test.ts`, `compose/grade.test.ts`에 K1·K2·K5 시험을 넣었습니다. |

## 왜 이렇게 했나

- K1: 문장 만들기는 「틀린 보기 거르기」용으로 넉넉하게 만든 `spellingVariants`를 정답 판정에 쓰고 있었습니다. 그래서 for ↔ four, sense ↔ sence, falling ↔ faling 같은 실제 오답까지 맞음으로 기록했습니다.
- K2: `Word.forms`에는 불규칙 변화형이 모두 들어 있어서, 빈칸이 요구하는 꼴과 관계없이 같은 단어의 다른 꼴을 맞음으로 받았습니다.
- K5: `Word.forms`에는 표제어의 다른 철자(flavor)만 있고 변화형(flavors)은 없어서, 변화형 빈칸에서는 맞는 미국식 철자를 틀림으로 처리했습니다.

세 문제는 원인이 같기 때문에(「받아 줄 철자 목록」이 꼴 자리를 모름) 한 함수로 묶어서 해결했습니다.

## 일부러 뺀 것

- `be`의 `was/were`는 둘 다 되는 꼴이 아니라 주어에 따라 갈리는 꼴이므로 받지 않습니다. 이 짝을 넣으면 문장 만들기에서 수 일치 틀림을 놓칩니다.
- 표제어 자리에서는 불규칙형을 받지 않습니다. 예를 들어 fish 자리에서 fishes를, spit 자리에서 spat을 받지 않습니다. 짝 표는 양쪽 방향으로 보기 때문에, `variantPairs`도 표제어와 같은 불규칙형(fishes → fish)은 거꾸로 잇지 않습니다.

## 위험과 남은 한계

1. `formKinds`에 있는 K8 결함을 그대로 물려받습니다. enrol·fulfil은 `formKinds`가 enroled·fulfiled 같은 없는 꼴을 만들기 때문에, enrolled 자리에서 enroled를, fulfilled 자리에서 fulfiled를 받습니다 (4개 모양). K8을 고치면 이 문제도 같이 사라집니다. organiseder, colorfuler처럼 짝 표에 들어간 없는 꼴도 있지만, 없는 꼴끼리만 이어지므로 채점에는 영향이 없습니다.
2. 과거와 과거분사가 겹치는 a/b 칸(got/gotten, proved/proven, strived/strove/striven, sewed/sewn)은 빈칸만 보고는 어느 자리인지 알 수 없습니다. 그래서 got 자리에서 gotten을 받는 식의 허용이 남아 있습니다. 이전보다 넓어진 것은 아니고, 이전에는 이보다 더 많은 꼴을 받았습니다.
3. older/elder, farther/further는 불규칙 자료에 a/b로 적혀 있으므로 계속 받습니다.
4. 불규칙형 칸 바깥의 철자는 덜 받게 되었습니다. 단어 자료 빈칸 14,554개 가운데 429개에서 다른 꼴을 더 이상 받지 않습니다 (의도한 변화입니다). 변화형 빈칸 12개에서는 표제어 철자(centred 자리의 center 등)를 받지 않게 되었는데, 이것도 꼴이 다르므로 맞는 처리입니다.
5. `buildLexicon`이 조금 느려졌습니다. node로 재 보니 `variantPairs`에 30~55ms가 들었고, 만든 사전은 `lexCache`에 담기므로 판을 시작할 때 한 번만 듭니다.
6. 사용자가 직접 넣은 단어는 `forms`가 없으므로 이전과 동작이 같습니다.

## 확인한 방법

- `git apply --check -p1`는 통과했습니다.
- `tsc --ignoreConfig --noEmit ... --noResolve`로 바뀐 파일 9개를 검사했고 TS1xxx 오류는 없습니다. `@/` 경로를 이어 준 strict 검사에서도 바뀐 파일에서 새로 생긴 오류는 없습니다 (전체 오류 108개는 node_modules가 없어서 생긴 것이며, 패치 전과 개수가 같습니다).
- 함수를 `/tmp/k125/{before,after}`로 옮겨 `node --experimental-strip-types`로 돌렸습니다. 단어 자료는 `/tmp/k/load.ts`(build-words와 같은 규칙)로 읽었습니다.
- vitest 대역(`/tmp/k125/shim/vitest.ts`)으로 시험 3개 파일을 돌렸습니다: grading 24/24, wordForms 8/9, compose grade 24/25 통과. 실패한 2개는 대역 때문에 생긴 것으로, 패치 전에도 똑같이 실패합니다 (지문 값은 생성된 `oxford.generated.json`에 맞춘 값이고, `classifySpelling`은 대역으로 바꿨기 때문입니다).
- 단어 자료 예문 3,639개를 원문 그대로 직접 쓰기(`gradeWrite`)로 채점하면 패치 전후 모두 전부 ok입니다. 틀린 곳 고치기 문항 1,164개는 패치 전후로 결과가 똑같고, 정답·오답 채점 불일치는 0개입니다.

## 실제 기기·vitest에서 볼 것

1. `npm test`: 새 시험(K1·K2·K5)과 기존 `grade.test`·`practice.test`·`wordForms.test` 지문.
2. 빈칸 카드: begin 「began」 빈칸에 gun(=begun)을 쓰면 틀림, flavours 빈칸에 ors(=flavors)를 쓰면 맞음, colour 빈칸에 r(=color)을 쓰면 맞음.
3. 듣기 카드: begin을 듣고 began을 쓰면 틀림.
4. 문장 만들기 직접 쓰기: 「I bought a gift four my sister」를 쓰면 ok가 아니어야 하고, 「color」·「flavors」로 쓴 문장은 ok여야 합니다.
5. 띄어쓰기·하이픈(icecream, wifi)은 그대로 맞아야 합니다 (Q3 동작. K7은 이 패치에 넣지 않았습니다).
