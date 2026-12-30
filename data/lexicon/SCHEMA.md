# 단어 원본 DB (lexicon) 스키마 v2

우리가 만든 단어 정보의 원본이다. 앱용 파일(`src/data/oxford.generated.json`)은 빌드할 때 여기서 만든다.
중심은 `words.jsonl` 이고, 단어에 붙는 자료 일부는 곁 파일에 따로 있다(아래 「곁 파일」).

- 파일: `data/lexicon/words.jsonl` — 단어 하나가 한 줄(JSON), **id 순으로 정렬**, UTF-8, 줄 끝 LF.
  git 에서 바뀐 단어만 줄 단위로 보이고, 파이썬·jq·스프레드시트로 바로 다룰 수 있다.
- 고치기·가공은 `node scripts/lexicon.mjs <명령>` 으로 한다 (아래). 손으로 고쳐도 되지만 `validate` 를 꼭 돌린다.
  `validate` 는 곁 파일까지 본다(가리키는 id·표제어가 원본에 있는지, 줄 형식). 빌드도 같은 검사를 돌리고 문제가 있으면 멈춘다.
- **Oxford 의 수준(CEFR) 분류는 넣지 않는다.** 빌드할 때 공식 PDF 에서 뽑아 합친다 (`scripts/build-words.mjs`).
- 원본에는 5,332줄, 앱 목록(Oxford 3000/5000)에는 5,322개가 있다. 나머지 10줄은 앱에 안 들어간다 — Oxford 목록에선 다른 품사 줄에 합쳐져 있거나(`advocate#v`·`force#v`·`yield#v`, 목록은 `advocate#n` 한 줄에 n·v) 목록에 없는 단어다(`ambiguous`·`rigid`).

v1 → v2 (2026-12-09): 실제로 쓰고 있던 필드(`synonyms`·`antonyms`·`etymology`·`family`·`image.file`·`by.examplesBy`)와 곁 파일을 문서에 올리고, 「지금은 비어 있음」이던 설명을 고쳤다. 자료의 모양은 바뀌지 않았다(옮길 것 없음).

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
  "image": { "status": "done", "src": "duo-assets/batch-001/cells/abandon-v.webp", "by": "codex/gpt-6.2-sol", "at": "2026-12-06", "file": "img/words/abandon-v.webp" },
  "notes": "",
  "by": { "content": "sonnet-5.5", "at": "2026-12-06", "edited": false, "examplesBy": "sonnet-5.5", "moreExamplesBy": "sonnet-5.5" },
  "synonyms": ["leave", "desert", "give up"],
  "antonyms": ["keep", "continue"]
}
```

| 필드 | 필수 | 뜻 |
|---|---|---|
| `id` | ○ | `표제어#주품사` 또는 `표제어#주품사#구분` (같은 철자 다른 뜻: `bank#n#money`). **영구 키 — 바꾸지 않는다.** 학습 기록이 이 id 에 묶인다 |
| `lemma` | ○ | 표제어 (id 의 첫 부분과 같아야 함) |
| `pos` | ○ | 품사 목록, 첫째가 주품사. `n v adj adv prep conj pron det exclam num phr` |
| `senses` | ○ | 뜻 목록, **많이 쓰이는 순**. 첫째가 대표 뜻(뜻 카드 채점 기준). 주품사와 다른 품사의 뜻은 `pos` 를 적는다. 한 뜻 안의 비슷한 말은 `, ` 로 |
| `senses[].f` | | 그 뜻이 얼마나 자주 쓰이는지 (12/31, 「대표 뜻 먼저」). `1` 자주(대표 뜻만큼 흔함), `2` 가끔, `3` 드묾. 대표 뜻이 아닌 뜻 2,203개에 모두 붙였고(자주 669, 가끔 1,401, 드묾 133), 앱은 나머지 뜻을 물을 때 드문 뜻을 건너뛰고 자주 쓰는 뜻부터 묻는다. 대표 뜻(`senses[0]`)에는 「같은 표제어의 더 쉬운 줄이 따로 있는 줄」 355개에만 붙였다: 그 줄은 빈도를 따로 잴 수 없어서 새 단어 차례를 이 등급으로 어림한다(자주면 수준의 앞 35% 자리, 가끔 65%, 드묾 92%). 기준과 보기 `data/inbox/SENSE-USE-BRIEF.md`, `by.senseUseBy`. 등급이 없는 뜻은 앱이 「가끔」으로 본다 |
| `examples` | ○ | 예문 목록(대표 뜻 예문 최대 4개, 다른 뜻 예문은 따로 세어 뜻마다 2개까지(12/24), 빈 목록도 됨 — 지금 1,760개가 예문 없음). 첫째를 처음 볼 때 쓰고, 복습마다 다음 예문으로 돌아간다. `en` 은 목표 단어를 `[대괄호]` 로 **한 번** 감싼다(철자 카드가 쓴다). `ko` 는 자연스러운 해석. `s` = 몇 번째 뜻의 예문인가(0 = 대표 뜻, 없으면 0, 12/9). 뜻이 둘 넘는 단어는 4,128개 예문에 붙어 있다(`import-example-senses`). 앱은 뜻 카드·빈칸 퀴즈에 대표 뜻 예문만, 다른 뜻 카드에 그 뜻 예문을 쓴다. 12/24 부터 쓰기 단계의 빈칸 문장 카드는 「내도 되는 다른 품사 뜻」의 예문도 돌려 낸다(품사만 바꾼 같은 뜻이거나 안다고 확인된 뜻, `src/srs/pos.ts` fillSenses). 다른 품사 뜻 가운데 예문이 없는 것은 `todo pos-examples` 로 뽑는다 |
| `tags` | | 주제 태그 1~3개 + 성격 태그. `tags.json` 안의 key 만 |
| `scene` | | 그림 장면 설명. `by` = `sonnet-5.5`·`opus-5.5`·`fable-5.2`·`user`. `weak` = 그림으로 뜻이 잘 안 드러남 |
| `image` | | 그림 상태. `status`: `none`(아직) · `queued`(대기열) · `done` · `redo`(다시 그릴 것) · `skip`(그림 없이). `src` = 그린 원본(`work/duo-assets`), `file` = 앱에 넣은 그림(`public/` 아래 경로, `publish-images` 가 채움 — 이 파일이 실제로 있을 때만 앱에 들어간다). `cue` = 그림 단서 등급(12/11): 한글 뜻 없이 그림만 보고 이 단어가 떠오르나 — 2 거의 정해짐 · 1 실마리 · 0 비유일 뿐. 2 만 앱의 「그림으로 묻기」에 쓴다(`import-cue`, 매긴 쪽은 `by.cueBy`) |
| `motion` | | 그림에 얹는 움직임 틀 key (`motions.json`). 뜻을 도울 때만 (예: fluctuate → `wave`) |
| `notes` | | 자유 메모 |
| `by` | ○ | 뜻·예문을 누가 만들었는지(`content`), 언제(`at`), 사람이 고쳤는지(`edited`). `examplesBy` = 대표 뜻에 맞춰 예문을 다시 쓴 쪽(`import-examples`), `moreExamplesBy` = 덧붙인 예문을 쓴 쪽(`add-examples`) |
| `synonyms` | | 유의어 (대표 뜻 기준, 흔한 말 위주). **표제어 글자** 목록(id 아님) — 단어장 밖의 말·구도 된다. 3,277개 단어에 있음 |
| `antonyms` | | 반의어. 꼴은 `synonyms` 와 같다. 1,400개 단어에 있음 |
| `etymology` | | 어원. `{ "type": "morpheme" \| "compound" \| "history" \| "shift", "parts": [{ "text": "re-", "ko": "다시" }], "ko": "한 줄 이야기", "story": "어원 역사 이야기 2~3문장 (import-etym-story)", "sure": true, "by": "…" }` — **`sure: true` 인 것만 앱에 들어간다**(틀린 어원은 학습을 망친다). 615개 단어에 있음 |
| `loan` | | 한국어 외래어 (12/9): `{ "ko": "컨셉", "same": true }` · 한국에선 다른 뜻으로 쓰면 `{ "ko": "버그", "same": false, "note": "프로그램 오류" }` · 그 뜻이 영어 뜻이 아니면(콩글리시) `"ff": true` 를 더함(`loyalty` 「로열티」=저작권 사용료). 목표 수준 2,741개를 확인했고(`by.loanBy`) 469개가 외래어(같은 뜻 352 · 다른 뜻 100 · 콩글리시 17). `import-loans`, 지침 `data/inbox/LOANWORDS-BRIEF.md` |
| `freq` | | 빈도, Zipf 척도(0~8, 보통 1~7). 빌드가 「같은 수준 평균과의 차」(`fz`)로 바꿔 실력 모델 난이도에 쓴다. 12/12 넣음: wordfreq 3.1.1 (https://github.com/rspeer/wordfreq, 자료 CC BY-SA 4.0 — 출처 표기 · 같은 조건 공유), `by.freqBy`. 낱말이 둘 넘는 표제어는 값이 없고, 한 표제어가 여러 수준에 있으면 빌드가 가장 쉬운 줄에만 `fz` 를 준다. 다시 만들기 `scripts/freq-wordfreq.py` → `import-freq` (docs/handoff/screening-freq.md) |
| `lfreq` | | 변화형을 합친 빈도, Zipf 척도 (12/31). 원형과 그 변화형(동사 3인칭, 과거, ing, 명사 복수, 불규칙 표)의 빈도를 더한 값이다. 원형 글자만 세는 `freq` 는 동사를 실제보다 낮게 보기 때문에(devastate 2.62 → 4.11) **새 단어 차례**에는 이 값을 쓴다: 빌드가 수준 안에서 `lfreq`(없으면 `freq`)가 큰 순으로 `rank` 를 매긴다. 실력 모델의 `fz` 는 예전대로 `freq` 로 만든다. `by.lfreqBy`. 알파벳만이 아닌 표제어(make-up, per cent 등 36줄)는 값이 없어 수준 가운데 자리에 온다. 합칠 때 지키는 것: 그 변화형이 다른 표제어이면 합치지 않는다(grind 에 ground 를, build 에 building 을 더하지 않는다), 다른 철자(`spelling-variants.json`, colourful 과 colorful)는 합친다, 고유명사로 훨씬 많이 쓰이는 꼴(unite 의 united)은 뺀다. 다시 만들기 `scripts/lemma-freq.py words.jsonl irregular.json out.tsv spelling-variants.json` → `import-freq --as lfreq`. 빌드는 글자 빈도를 믿을 수 없는 표제어에 빈도 대신 수준의 가운데 자리를 준다: 다른 동사의 불규칙 변화형과 글자가 같은 것(found, shot, bound, wound)과 march(March). 알려진 한계: 규칙 변화형과 글자가 같은 표제어(being#n, making#n, means#n)는 동사로 쓰인 횟수까지 세어 값이 높게 나온다 |
| `family` | | 같은 어원 낱말. **표제어 글자** 목록(id 아님, 예: `["present", "presence"]`) — 단어장에 없는 말도 된다(1,655개 중 438개). 어원이 `sure` 일 때만 앱에 보인다. 593개 단어에 있음 |
| `senseImages` | | 둘째 뜻 그림 (12/12). `{ "1": { "ko": "뉴스 앵커", "meaning": "a news presenter", "text": "장면", "by": "opus-5.5", "at": "…", "status": "done", "src": "duo-assets/sense-001/cells/anchor-n-s1.webp", "drawnBy": "codex/gpt-6.2-sol", "file": "img/words/anchor-n-s1.webp" } }` — 키는 뜻 번호(예문 `s` 와 같음, 1 = 둘째 뜻). `ko` 는 장면을 쓸 때의 그 뜻이라, 뜻을 고치면 빌드가 그 그림을 빼고 `validate` 가 알린다. 장면은 `import-sense-scenes <tsv>`(`id\|뜻 번호\|짧은 영어 뜻\|장면`), 그림은 `run.mjs --senses`. 앱은 `senseImg`(아래)로 받아 「다른 뜻」 카드와 뜻 목록의 작은 그림에 쓴다 |

### 예약 필드 (아직 비어 있음)

| 필드 | 뜻 |
|---|---|
| `definition` | 영영 풀이 (대표 뜻 기준 한 줄, 직접 쓴 문장. 사전 문장을 옮기지 않는다). 지금 0개 |
| `confusables` | 헷갈리는 단어 id 와 차이 한 줄 (`[{ "id": "affect#v", "ko": "affect 는 영향을 주다(동사), effect 는 결과(명사)" }]`). 지금은 쓰지 않고, 앱은 빌드가 철자로 셈한 `conf`(아래)를 쓴다 |

### 빌드가 붙이는 것 (원본에 없음)

`build-words.mjs` 가 원본과 곁 파일·Oxford 목록을 합쳐 앱용 단어(`src/data/types.ts` 의 `Word`)에 붙인다.

| 앱 필드 | 어디서 |
|---|---|
| `level`·`oxList` | Oxford PDF (CEFR 수준, 3000/5000) |
| `conf` | 철자가 비슷한 단어 id 3개까지 (편집 거리 + 유명한 혼동 짝 40쌍, 빌드가 셈) |
| `sem`·`nn` | `clusters.json` (의미 묶음 번호, 뜻이 가까운 단어 id 3개) |
| `quiz` | `quiz-sentences.txt` (빈칸 퀴즈 전용 문장) |
| `synKo`·`antKo` | `syn-gloss-pair.txt` (「말\|표제어\|뜻」, 품사마다 다르면 「표제어#품사」) → 단어장에서 품사가 맞는 뜻의 첫 토막 → `syn-gloss.txt` |
| `irr`·`forms` | `irregular.json` (품사가 맞는 단어에만. `regular` 에 적은 id 는 철자가 같아도 규칙대로) |
| `img` | `image.file` 이 `public/` 아래에 실제로 있을 때 |
| `senseImg` | `senseImages` 중 뜻이 그대로이고 `file` 이 실제로 있는 것 → `{ 뜻 번호: 그림 }` |
| `cue` | `image.cue` (그림이 앱에 들어간 단어만) |

빌드는 `nn`·`conf` 가 앱 목록에 없는 단어를 가리키면 알린다(멈추지는 않음).

## 곁 파일

| 파일 | 꼴 | 뜻 | `validate` 가 보는 것 |
|---|---|---|---|
| `tags.json` | json | 주제 12 + 성격 3 태그 목록 (앱도 읽음) | 단어의 `tags` 가 여기 있는지 |
| `motions.json` | json | 그림에 얹는 움직임 틀 14개 (앱도 읽음) | 단어의 `motion` 이 여기 있는지 |
| `quiz-sentences.txt` | `id\|영어 [단어]\|한글` 한 줄에 하나 | 빈칸 퀴즈 전용 문장 (단어 카드엔 안 보임) | id 가 원본에 있는지, 괄호 하나, 해석 있음 |
| `syn-gloss.txt` | `말\|뜻` | 단어장에 없는 유의어·반의어의 짧은 뜻 | 두 칸 |
| `syn-gloss-pair.txt` | `말\|표제어\|뜻` (반의어면 `↔표제어`) | 그 짝에서만 쓰는 뜻 (choose 옆 pick = 고르다) | 세 칸, 표제어가 원본에 있는지 |
| `irregular.json` | json `{ verbs, plurals, compare }` | 불규칙 변화 (원형 → 변화형) | 칸 수 |
| `clusters.json` | json `{ version, model, k, labels, reps, words: { id: { c, nn } } }` | 의미 묶음 159개 (MiniLM 임베딩 + k-means, `work/duo-assets/clusters` 에서 만듦). 12/9 `scripts/clusters-refresh.mjs` 로 글을 「단어 (품사): 대표 뜻 예문」으로 다시 임베딩해 묶음을 한 걸음 맞추고 가까운 단어를 다시 골랐다(이름은 그대로, 판 2) | id·`nn` 이 원본에 있는지, 묶음 번호에 이름이 있는지 |

곁 파일은 지금 자리에 둔다(옮기지 않음). 새 자료를 붙일 때는 되도록 `words.jsonl` 의 필드로 더한다.

앱 쪽 기록(단어 원본 DB 가 아니라 기기 안 IndexedDB)에는 이런 학습 기록이 있다: 답마다 힌트를 봤는지(`hint`)·복습일을 지나친 재도전인지(`overdue`)·틀렸을 때 내가 쓴 철자(`typed`), 12/9 부터는 답하기 직전 예측 기억률(`r`)·안정도(`s`)·낸 꼴(`fmt`)·보여 준 예문(`ex`, `e2`·`q0`)·판 번호(`sess`)도 남긴다(`LogRow`, 그 전 기록엔 없음). 단어마다 「당분간 안 보기」 날짜(`snoozeUntil`), 하루 한 번 남기는 어휘량(`rankHistory`)·숙련도 단계(`stageHistory`) 기록.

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
node scripts/lexicon.mjs validate              # 형식 점검 + 곁 파일 점검 (빌드 전에 자동)
node scripts/lexicon.mjs stats                 # 개수·태그·그림 상태
node scripts/lexicon.mjs export-csv out.csv    # 스프레드시트로 (Excel 용 BOM)
node scripts/lexicon.mjs import-csv in.csv     # 고친 CSV 를 되돌려 넣기 (바뀐 칸만, edited 표시)
node scripts/lexicon.mjs import-content x.tsv --by sonnet-5.5        # id|뜻|예문|해석
node scripts/lexicon.mjs import-scenes x.tsv --by opus-5.5           # id|짧은 뜻|장면[|태그,태그|weak|motion]
node scripts/lexicon.mjs import-tags x.tsv                            # id|태그,태그|motion (태그·움직임만)
node scripts/lexicon.mjs import-examples x.tsv --by sonnet-5.5     # id|새 예문 [단어]|해석 (원래 예문은 둘째로)
node scripts/lexicon.mjs add-examples x.tsv --by sonnet-5.5        # id|예문 [단어]|해석 — 뒤에 덧붙이기 (최대 4개, data/inbox/EXAMPLES-MORE-BRIEF.md)
                                                                      #   넷째 칸에 뜻 번호를 주면 그 뜻의 예문 (뜻마다 2개까지, 위의 4개와 따로 센다)
node scripts/lexicon.mjs set-images ../duo-assets/batch-001           # 묶음 폴더의 그림을 done 으로
node scripts/lexicon.mjs publish-images                               # 다 그린 그림을 public/img/words/ 에 (720x540 webp)
node scripts/lexicon.mjs import-cue x.txt --by sonnet-5.5            # id|등급(0·1·2) — 그림 단서 등급 (그림으로 묻기)
node scripts/lexicon.mjs todo scene 450 data/todo/scene              # 장면이 없는 목표 단어를 450개씩 (학습 순서)
node scripts/lexicon.mjs todo opus 160 data/todo/opus                # 소넷이 약하다고 한 단어 → Opus 가 다시
node scripts/lexicon.mjs todo fable 50 data/todo/fable               # Opus 도 약하다고 한 단어 → Fable 이 다시
node scripts/lexicon.mjs todo examples 463 data/todo/examples       # 모든 단어의 대표 뜻·예문·해석 (예문 점검용, data/inbox/EXAMPLES-BRIEF.md)
node scripts/lexicon.mjs todo example-senses 460 data/todo/example-senses   # 뜻이 둘 넘고 예문 뜻 번호가 없는 단어 (data/inbox/EXAMPLE-SENSES-BRIEF.md)
node scripts/lexicon.mjs import-example-senses x.tsv --by sonnet-5.5  # id|예문 번호|뜻 번호|예문 첫 15글자
node scripts/lexicon.mjs todo pos-examples 200 data/todo/pos-examples      # 예문이 없는 다른 품사 뜻 (--only diff|same, data/inbox/POS-EXAMPLES-BRIEF.md) → add-examples 로 넣는다
node scripts/lexicon.mjs import-freq x.tsv --source wordfreq-3.1      # id|zipf 또는 lemma|zipf (빈도, 원본 파일은 저장소에 안 넣음)
node scripts/lexicon.mjs import-freq x.tsv --source wordfreq-3.1-forms --as lfreq   # 변화형을 합친 빈도 (scripts/lemma-freq.py 가 만든 id|zipf)
node scripts/lexicon.mjs todo sense-use 520 data/todo/sense-use       # 쓰임 등급이 없는 뜻 (번호, id, 뜻 번호, 수준, 대표 뜻, 물을 뜻 / data/inbox/SENSE-USE-BRIEF.md)
node scripts/lexicon.mjs import-sense-use x.txt --by sonnet-5.6       # id|뜻 번호|등급(1·2·3)|뜻 글 첫머리
node scripts/lexicon.mjs todo loanwords 914 data/todo/loanwords       # 목표 수준 중 외래어를 아직 확인 안 한 단어 (data/inbox/LOANWORDS-BRIEF.md)
node scripts/lexicon.mjs import-loans x.tsv --by sonnet-5.5           # id|- · id|컨셉|same · id|버그|diff|프로그램 오류 · id|로열티|ff|저작권 사용료
node scripts/clusters-refresh.mjs [--dry] [--show]                     # 의미 묶음·가까운 단어를 대표 뜻 예문으로 다시 맞추기 (work/duo-assets 의 MiniLM)
```
