# 어원 쓰기 지침 (단어 원본 DB `etymology`·`family`)

DET 를 준비하는 한국인 학습자가 단어를 **논리적으로 이해**하도록, 단어를 쪼개 뜻이 어떻게 생겼는지 한 줄로 보여 준다. 틀린 어원은 학습을 망치므로 **확실한 것만** 쓴다.

## 입력

`data/todo/etym/part-0N.tsv` — 한 줄에 `id<TAB>품사<TAB>수준<TAB>대표 뜻`.

## 출력

`data/inbox/etym/etym-0N.tsv` — 입력 한 줄마다 한 줄, 칸은 `|` 로 나눈다 (탭 금지). 칸 6개:

```
id|type|parts|ko|family|sure
```

| 칸 | 뜻 |
|---|---|
| id | 입력 그대로 (바꾸지 않는다) |
| type | `morpheme`(접두사·어근·접미사로 쪼개짐) · `compound`(두 영어 단어가 합쳐짐) · `history`(역사·문화 이야기) · `shift`(뜻이 바뀐 이야기) · `none`(쓸 만한 어원 없음) |
| parts | 조각과 뜻을 `조각=뜻` 으로, 여러 개는 ` + ` 로. 예: `con-=함께 + solid=단단한 + -ate=~하게 하다`. 한글 뜻은 짧게(1~4어절). `history`·`shift`·`none` 이면 비운다 |
| ko | 한 줄 이야기(25~60자 한국어): 조각이 어떻게 지금 뜻이 됐는지. 예: `여럿을 함께 단단하게 만든다 → 통합하다`. `none` 이면 비운다 |
| family | 같은 어근을 쓰는 **흔한** 영어 단어 2~4개, 쉼표로 (예: `solid,solidarity,consolidation`). 없으면 비운다 |
| sure | `1` = 사전 어원(라틴어·그리스어·고대 영어 등)과 일치한다고 확신 · `0` = 그럴듯하지만 확신 없음 |

## 규칙

1. **지어내지 않는다.** 확신이 없으면 `sure` 를 0 으로 두거나 `type` 을 `none` 으로. 민간 어원(그럴듯한 말장난)은 쓰지 않는다. 예: `posh = port out starboard home` 은 틀린 민간 어원이다.
2. 조각은 **학습자가 다른 단어에서 다시 만날 조각**을 고른다(re-, con-, pre-, -tion, spect, port, struct …). 너무 잘게 쪼개지 않는다.
3. 조각 뜻은 **지금 단어 뜻으로 이어지게** 쓴다. 고대 뜻만 쓰고 끝내지 말고 `ko` 에서 다리를 놓는다.
4. 단순한 단어(cat, run)나 고유어처럼 쪼갤 것이 없으면 `none`. 억지로 채우지 않는다.
5. 대표 뜻(입력 4번째 칸)의 품사·뜻에 맞춘다. 같은 철자 다른 뜻이면 그 뜻의 어원.
6. 한국어는 해요체가 아니라 짧은 설명체(「~하다」, 「~한 것」).

## 예

```
consolidate#v|morpheme|con-=함께 + solid=단단한 + -ate=~하게 하다|여럿을 함께 단단하게 만든다 → 통합하다·굳히다|solid,solidarity,consolidation|1
comprehensive#adj|morpheme|com-=모두 + prehend=붙잡다 + -sive=~하는|모두를 붙잡아 담는 → 포괄적인|comprehend,apprehend,prehensile|1
breakfast#n|compound|break=깨다 + fast=단식|밤새 굶은 것(단식)을 깨는 식사 → 아침밥|fast,breakdown|1
salary#n|history||로마 병사가 받던 소금(sal) 값에서 → 급여|salt,saline|1
nice#adj|shift||원래 '어리석은'(라틴어 nescius 모르는)이었다가 '섬세한' → '좋은'으로 바뀜||1
regulation#n|morpheme|reg=다스리다·곧은 + -ul=작은 + -ation=~함|다스리는 규칙을 정한 것 → 규정, 규제|regular,regime,regulate|1
```

## 점검 (스크립트로)

- 입력 id 가 모두 정확히 한 번, 입력에 없는 id 없음
- 한 줄 `|` 5개, 탭 없음
- type 이 다섯 값 중 하나, sure 가 0 또는 1
- type 이 morpheme·compound 면 parts 가 비어 있지 않음
