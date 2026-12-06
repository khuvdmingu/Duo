# 단어 원본 DB (lexicon) 스키마 v1

우리가 만든 단어 정보의 **유일한 원본**이다. 앱용 파일은 빌드할 때 여기서 만든다.

- 파일: `data/lexicon/words.jsonl` — 단어 하나가 한 줄(JSON), **id 순으로 정렬**, UTF-8, 줄 끝 LF.
  git 에서 바뀐 단어만 줄 단위로 보이고, 파이썬·jq·스프레드시트로 바로 다룰 수 있다.
- 태그 목록: `data/lexicon/tags.json`, 움직임 틀 목록: `data/lexicon/motions.json` (앱도 같은 파일을 읽는다)
- 고치기·가공은 `node scripts/lexicon.mjs <명령>` 으로 한다 (아래). 손으로 고쳐도 되지만 `validate` 를 꼭 돌린다.
- **Oxford 의 수준(CEFR) 분류는 넣지 않는다.** 빌드할 때 공식 PDF 에서 뽑아 합친다 (`scripts/build-words.mjs`).

## 한 줄(단어 하나)의 모양

```json
{
  "id": "abandon#v",
  "lemma": "abandon",
  "pos": ["v"],
  "senses": [{ "ko": "버리다, 떠나다" }, { "ko": "포기하다" }, { "ko": "버림", "pos": "n" }],
  "examples": [{ "en": "They had to [abandon] the car in the snow.", "ko": "그들은 눈 속에 차를 버리고 가야 했다." }],
  "tags": ["daily", "feeling"],
  "scene": { "meaning": "leave behind", "text": "a small car left alone in deep snow …", "by": "opus-5.5", "weak": false, "at": "2026-12-06" },
  "image": { "status": "done", "src": "duo-assets/batch-001/cells/abandon-v.webp", "by": "codex/gpt-6.2-sol", "at": "2026-12-06" },
  "notes": "",
  "by": { "content": "sonnet-5.5", "at": "2026-12-06", "edited": false }
}
```

| 필드 | 필수 | 뜻 |
|---|---|---|
| `id` | ○ | `표제어#주품사` 또는 `표제어#주품사#구분` (같은 철자 다른 뜻: `bank#n#money`). **영구 키 — 바꾸지 않는다.** 학습 기록이 이 id 에 묶인다 |
| `lemma` | ○ | 표제어 (id 의 첫 부분과 같아야 함) |
| `pos` | ○ | 품사 목록, 첫째가 주품사. `n v adj adv prep conj pron det exclam num phr` |
| `senses` | ○ | 뜻 목록, **많이 쓰이는 순**. 첫째가 대표 뜻(뜻 카드 채점 기준). 주품사와 다른 품사의 뜻은 `pos` 를 적는다. 한 뜻 안의 비슷한 말은 `, ` 로 |
| `examples` | ○ | 예문 목록(최대 4개). 첫째를 처음 볼 때 쓰고, 복습마다 다음 예문으로 돌아간다. `en` 은 목표 단어를 `[대괄호]` 로 **한 번** 감싼다(철자 카드가 쓴다). `ko` 는 자연스러운 해석 |
| `tags` | | 주제 태그 1~3개 + 성격 태그. `tags.json` 안의 key 만 |
| `scene` | | 그림 장면 설명. `by` = `sonnet-5.5`·`opus-5.5`·`fable-5.2`·`user`. `weak` = 그림으로 뜻이 잘 안 드러남 |
| `image` | | 그림 상태. `status`: `none`(아직) · `queued`(대기열) · `done` · `redo`(다시 그릴 것) · `skip`(그림 없이) |
| `motion` | | 그림에 얹는 움직임 틀 key (`motions.json`). 뜻을 도울 때만 (예: fluctuate → `wave`) |
| `notes` | | 자유 메모 |
| `by` | ○ | 뜻·예문을 누가 만들었는지(`content`), 언제(`at`), 사람이 고쳤는지(`edited`) |

### 예약 필드 (말해보카 결과창 도구용, 내용을 만들 때 채운다 — 지금은 비어 있음)

| 필드 | 뜻 |
|---|---|
| `definition` | 영영 풀이 (대표 뜻 기준 한 줄, 직접 쓴 문장. 사전 문장을 옮기지 않는다) |
| `etymology` | 어원. `{ "type": "morpheme" \| "compound" \| "history" \| "shift", "parts": [{ "text": "re-", "ko": "다시" }], "ko": "한 줄 이야기", "story": "어원 역사 이야기 2~3문장 (import-etym-story)", "sure": true }` — 확실하지 않으면 비운다 (틀린 어원은 학습을 망친다) |
| `family` | 같은 어원 단어 id 목록 (`["dictate#v", "contradict#v"]`) |
| `confusables` | 헷갈리는 단어 id 와 차이 한 줄 (`[{ "id": "affect#v", "ko": "affect 는 영향을 주다(동사), effect 는 결과(명사)" }]`) |

앱 쪽 기록(단어 원본 DB 가 아니라 기기 안 IndexedDB)에는 이런 학습 기록이 있다: 답마다 힌트를 봤는지(`hint`)·복습일을 지나친 재도전인지(`overdue`)·틀렸을 때 내가 쓴 철자(`typed`), 단어마다 「당분간 안 보기」 날짜(`snoozeUntil`), 하루 한 번 남기는 어휘량(`rankHistory`)·숙련도 단계(`stageHistory`) 기록.

**확장 규칙**: 새 필드는 끝에 더하고(없으면 비어 있는 것으로 본다) 기존 필드의 뜻은 바꾸지 않는다. 뜻이 바뀌어야 하면 이 문서의 판 번호를 올리고 `migrate` 단계를 더한다.

## 그림 만들기 단계 (3단계)

1. 소넷이 장면과 태그를 쓰고, 그리기 어려우면 `weak: true`
2. `weak` 인 단어는 Opus 가 장면을 다시 쓴다
3. Opus 도 어렵다고 보면 Fable 이 쓴다. 그래도 안 되면 `image.status = "skip"` (그림 없이 예문만)

## 그림 대량 생산

```bash
CODEX=<codex.exe> node scripts/images/run.mjs --calls 40 --par 3    # 학습 순서대로 24단어씩(2x2 판 6장) 그리기
node scripts/images/run.mjs --dry                                      # 대기열만 보기
```
장면이 준비되고 약하지 않은 목표 단어를 학습 순서대로 그리고, 자르기·확인판(`<assets>/batch-NNN/_확인판.jpg`)·
DB 표시·앱에 넣기·빌드까지 한다. 코덱스 한도에 걸리면 멈추고 못 그린 단어는 `queued` 로 남긴다.
단어 DB 를 고치는 명령과 실행기는 잠금(`words.jsonl.lock`)으로 서로 덮어쓰지 않는다.

## 명령

```bash
node scripts/lexicon.mjs validate              # 형식 점검 (빌드 전에 자동)
node scripts/lexicon.mjs stats                 # 개수·태그·그림 상태
node scripts/lexicon.mjs export-csv out.csv    # 스프레드시트로 (Excel 용 BOM)
node scripts/lexicon.mjs import-csv in.csv     # 고친 CSV 를 되돌려 넣기 (바뀐 칸만, edited 표시)
node scripts/lexicon.mjs import-content x.tsv --by sonnet-5.5        # id|뜻|예문|해석
node scripts/lexicon.mjs import-scenes x.tsv --by opus-5.5           # id|짧은 뜻|장면[|태그,태그|weak|motion]
node scripts/lexicon.mjs import-tags x.tsv                            # id|태그,태그|motion (태그·움직임만)
node scripts/lexicon.mjs import-examples x.tsv --by sonnet-5.5     # id|새 예문 [단어]|해석 (원래 예문은 둘째로)
node scripts/lexicon.mjs add-examples x.tsv --by sonnet-5.5        # id|예문 [단어]|해석 — 뒤에 덧붙이기 (최대 4개, data/inbox/EXAMPLES-MORE-BRIEF.md)
node scripts/lexicon.mjs set-images ../duo-assets/batch-001           # 묶음 폴더의 그림을 done 으로
node scripts/lexicon.mjs publish-images                               # 다 그린 그림을 public/img/words/ 에 (720x540 webp)
node scripts/lexicon.mjs todo scene 450 data/todo/scene              # 장면이 없는 목표 단어를 450개씩 (학습 순서)
node scripts/lexicon.mjs todo opus 160 data/todo/opus                # 소넷이 약하다고 한 단어 → Opus 가 다시
node scripts/lexicon.mjs todo fable 50 data/todo/fable               # Opus 도 약하다고 한 단어 → Fable 이 다시
node scripts/lexicon.mjs todo examples 463 data/todo/examples       # 모든 단어의 대표 뜻·예문·해석 (예문 점검용, data/inbox/EXAMPLES-BRIEF.md)
```
