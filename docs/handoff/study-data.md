# 외우기 자료 (feat/study-data, 12/11 밤) — 통합 세션 인계

12/11 새벽 사용자: 「예문이나 더 쉽게 외울 방식·정보, 데이터 축적이 필요하면 새벽(8시)까지 루프 돌아서 만들어 줘. 흥미 있게. 발음 AI 로 녹음 파일까지, 통합 세션에게 합치라고 해 줘.」

워크트리 `work/Duo-study-data`, 브랜치 `feat/study-data` (main 0ecf926e 에서). **main 합치기·APK·changelog 는 통합 세션 몫.**

## 1. 무엇이 들어 있나

| 자료 | 어디 | 양 (마지막 커밋 기준은 9장) |
|---|---|---|
| 기억 고리 `hook` — 단어 모양(소리·철자) → 대표 뜻 한 줄. 종류 sound(키워드법)·part(아는 조각)·scene(철자 조각이 든 장면)·pair(아는 말과 짝·헷갈리는 짝)·ko(외래어) | `words.jsonl` 의 `hook` | **3,346개** / B1·B2·C1 3,549단어 (94%) — part 1,038 · ko 1,225 · pair 701 · sound 231 · scene 151, 억지면 비움 |
| 자주 붙는 말 `collocations` — `[단어]` 덩어리 2~3개 + 짧은 뜻. 한국어와 다르게 말하는 짝(동사 고르기·전치사·heavy rain)을 먼저 | `words.jsonl` 의 `collocations` | **10,326개** (단어당 2~3개) |
| 영영 풀이 `definition` — 대표 뜻을 쉬운 영어 한 줄 (DET 는 영어로만 묻는다) | `words.jsonl` 의 `definition` (앱 필드는 `def`) | **3,549개** |
| A1·A2 예문 — 예문이 하나도 없던 1,760개에 2개씩(재미있는 장면으로) | `words.jsonl` 의 `examples` (add-examples) | 3,520개 |
| 재미있는 지문 **20편 더 (20 → 40편)** | `src/data/readings-more-a~d.ts`, `readings.ts` 가 합침 | A 해달·북극제비갈매기·아홀로틀·꿀벌 춤·숲 균류망 / B 해왕성·달·페니실린·벨크로·나폴레옹 / C 흔한 오해(만리장성·금붕어 3초·타조·번개 두 번·아인슈타인 수학) / D 코끼리 발·화성 시간·유리개구리·목성 대적점·마리아나 해구 |
| 발음 녹음 (Kokoro-82M, 여자 af_heart → `x`, 남자 am_michael → `xm`) | `public/audio/x`·`xm` + `index.json` | 9장 |

원본 TSV 는 `data/inbox/study/*.tsv`(M·C·D 줄)·`data/inbox/exnew/*.tsv` 에 커밋해 두었다 — 합칠 때 다시 넣는 데 쓴다(2장).
지침서: `data/inbox/STUDY-BRIEF.md`(고리·연어·풀이), `data/inbox/EXAMPLES-NEW-BRIEF.md`(A1·A2 예문).

## 2. 합치는 법 (words.jsonl 충돌)

`words.jsonl` 은 한 단어 한 줄이라, main 에서 같은 단어 줄이 바뀌었으면 충돌한다. 손으로 풀지 말고:

```bash
git checkout main -- data/lexicon/words.jsonl          # main 쪽을 그대로 두고
node scripts/lexicon.mjs import-study data/inbox/study/*.tsv --by sonnet-5.5
node scripts/lexicon.mjs add-examples data/inbox/exnew/*.tsv --by sonnet-5.5   # 같은 문장은 건너뜀, 단어당 최대 4개
node scripts/lexicon.mjs validate
```

(이 브랜치의 lexicon.mjs·lexicon-lib.mjs 가 있어야 import-study 가 있다.)

## 3. 앱 쪽 바뀐 곳

- `scripts/build-words.mjs`: `hook`·`collocations`·`def` 를 앱 단어에 넘김
- `src/data/types.ts`: `Word.hook`·`Word.collocations`({en,ko}[], 원래 비어 있던 string[] 자리)·`Word.def`. 사용자가 직접 쓰는 `mnemonic` 과는 따로 (그건 내 진도)
- `src/data/load.ts`: OxWord·extraOf·CONTENT_KEYS 에 세 칸, **LOADER_REV r5 → r6** (한 번 다시 넣기)
- `src/features/study/WordDetail.tsx`: 뜻 아래 「영어로 풀면」(🔊), 「🧠 ○○로 외우기」(sound 면 「소리 놀이예요, 어원은 아니에요」), 예문 아래 「자주 붙는 말」(줄 누르면 발음). WordDetail 을 쓰는 곳(카드 뒷면·단어장·고른 단어·오답 노트) 모두에 보인다
- 발음 묶음 `x`·`xm`: `src/speech/natural.ts`(Kind·순서 w→s→x), `src/native/audioPack.ts`(PACK_KINDS·이름 「연어·풀이 (여자/남자)」), `android/.../AudioPackPlugin.java`(KINDS), `.github/workflows/pages.yml`(zip), `scripts/audio-pack-manifest.mjs`(묶음별 판), `scripts/audio-index.mjs`
  - 왜 따로: s·sm 에 더하면 영어 묶음 판이 바뀌어 폰이 260MB 를 다시 받는다. x·xm 은 k 처럼 묶음마다 판을 센다
  - **Java 를 고쳤으니 APK 전에 feat/android-* 로 한 번 컴파일 확인** (android.yml 은 feat/android-* 와 main 만 돈다)

## 4. 발음 다시 만들기·이어 만들기

```bash
cd work/duo-assets/tts
DUO_DIR=<Duo 폴더> SHARD=0/4 node gen.mjs extra                          # 여자 → out/x (몫 0~3 을 같이 돌리면 4배)
DUO_DIR=<Duo 폴더> SHARD=0/4 VOICE=am_michael SUF=m node gen.mjs extra    # 남자 → out/xm
node scripts/audio-index.mjs ../duo-assets/tts                             # (Duo 에서) out/x·xm 새 파일을 public/audio 로 복사 + index.json
```
`extra` 는 지문(readings*.ts) → 연어 → 영영 풀이 → 예문 차례로, **s 묶음에 이미 있는 글은 건너뛴다**. 이미 만든 파일도 건너뛴다.
밤새 돌린 루프: `work/duo-assets/tts-1211/loop2.sh` (몫 0~3, 여자를 다 만들면 남자). CPU 16스레드가 100% 라 4갈래가 한계(합쳐 분당 약 60~70개).

## 5. 화면 확인 (모듈 세션에선 못 함 — 통합 세션 5179 에서)

1. 단어 카드 뒷면(학습 → 뜻 확인 뒤): 「영어로 풀면」·「🧠 ~로 외우기」·「자주 붙는 말」 순서와 간격, 긴 고리 줄바꿈, 다크 테마 색
2. 「자주 붙는 말」 줄을 누르면 발음이 나오는지 (x 에 있으면 Kokoro, 없으면 폰 음성)
3. 단어장 상세(WordsScreen)에서도 같은 세 칸
4. 재미있는 지문 30편 — 새 10편 중 하나를 끝까지(끊어 읽기·tip·빈칸 글자·요지·제목), 문장 🔊
5. A1·A2 단어(예: summer, behind) 카드에 예문이 나오는지, 빈칸 퀴즈에 쓰이는지
6. 설정 → 발음 음성 받기: 「연어·풀이 (여자)」 묶음이 「나머지 받기」로 따로 뜨는지 (영어 묶음 다시 받기가 안 뜨는지)

## 6. changelog 한 항목 (제안)

```ts
{
  id: '2026-12-11c',
  date: '12월 11일',
  title: '외우는 고리 · 자주 붙는 말 · 영어 풀이',
  items: [
    '단어 카드 뒷면에 「외우는 고리」가 생겼어요. 소리·조각·짝·외래어로 단어 모양에서 뜻이 바로 떠오르게 한 줄로 이어 줘요. 소리 연상은 놀이라 어원은 아니라고 적어 뒀어요.',
    '「자주 붙는 말」도 2~3개씩 붙였어요. make a decision 처럼 덩어리째 외우면 말하기·쓰기에서 바로 꺼내 쓸 수 있어요. 누르면 발음을 들려줘요.',
    '「영어로 풀면」: 뜻을 쉬운 영어 한 줄로도 보여 줘요. DET 는 영어로만 물으니까요.',
    '쉬운 단어(A1·A2) 1,760개에도 예문이 두 개씩 생겼어요.',
    '재미있는 지문이 10편 늘었어요 (해달은 손잡고 자요, 해왕성은 계산으로 먼저 찾았어요 …).',
    '새 문장 발음은 「연어·풀이」 묶음으로 따로 받아요. 이미 받은 영어 묶음은 다시 받지 않아도 돼요.',
  ],
},
```

## 7. 품질 메모

- 고리는 Sonnet 이 썼다. 중간에 두 규칙을 더했다: scene 엔 단어의 철자·소리 조각이 꼭 들어갈 것(뜻만 그린 장면은 고리가 아님), sound 의 「」 안은 진짜 한국어 말일 것(뜻 없는 음절 금지). 1~3번 묶음 일부는 규칙 전에 써서 고친 뒤에도 약한 줄이 남았을 수 있다 → 8장의 점검.
- ko(외래어) 종류가 묶음에 따라 30~40% 로 많다. 외래어 칸이 있는 단어는 자연스럽지만, 없는 단어에 억지로 붙인 건 약할 수 있다.
- part 는 실제 조각만 쓰라고 했지만 어원 칸과 겹치는 것이 일부 있다(measurement 등) — 해는 없다.
- 영영 풀이는 표제어와 같은 뿌리를 쓰지 않게 했다.
- 문법 거리(관사·전치사·동사 고르기)가 큰 곳을 연어에서 먼저 골랐다 — 사용자의 문법 거리 메모와 이어진다.

## 8. 남은 것 / 다음 후보

- 남자 목소리(xm): 12/11 저녁 feat/study-audio-2 에서 만드는 중 — 다 되면 같은 가지에 한 번 더 커밋하고 다시 합치기를 부탁한다(그때는 xm 묶음만 판이 바뀐다). 없는 글은 앱이 여자 목소리로 읽는다.
- ~~A1·A2 새 예문 한국어 해석 음성(k)~~ → 12/11 저녁 끝(10장).
- 고리 점검: sound 고리만 모아 한 번 더 거르기(9장에 결과).

## 9. 밤새 진행 기록

(아래에 시각별로 적는다)
- 03:20 화면 확인(모듈 쪽, 배포용 빌드 + 작은 서버 5193 — launch.json `duo-study-data`): 단어장 → adapt 상세에서 「영어로 풀면」·「🧠 짝으로 외우기」·「자주 붙는 말」이 차례로 보이고, 「adapt to change」를 누르면 `/audio/xm/<key>.ogg` 를 받아 재생함(번갈아 목소리). 통합 세션은 5장 목록대로 한 번 더.
- vite.config.ts 의 duo-no-audio(APK 빌드)에 x·xm 을 더함 — 안 더하면 APK 에 새 음성이 통째로 들어간다. (k 는 원래부터 안 빠지고 있음 — 의도인지 확인 필요)
- 03:59 B2·C1 12묶음 2,741단어 고리·연어·풀이 끝(고리 없음 약 5%), A1·A2 예문 4묶음 3,520개 끝, 지문 A·B 10편 끝. 고리 점검 1~3(파트 1~6·8, 1,504줄 중 고침 55·지움 7). 발음 x 3,964개(4갈래, 분당 약 70개).
- 04:00~07:30 B1 4묶음 808단어 끝, 고리 점검 6·7(B1), 지문 C·D 10편(흔한 오해 / 자연·우주) → 지문 모두 40편.
- 고리 점검 합계: 109줄 바꿈(고침 95 · 지움 14). 마지막 고리 3,346 / 3,549단어(94%), 연어 10,326, 영영 풀이 3,549.
- 07:30 검사: lexicon validate 문제 0, tsc 통과, vitest 211개 통과.
- 07:55 발음 마감: 여자 x **15,818개(74MB)** / 전체 약 17,430개 (약 91%) — 지문 319문장은 모두 있음, 남은 약 1,600개는 차례상 뒤쪽(쉬운 단어 예문·B1 일부). 남자 xm 427개뿐(여자 먼저 하기로 함, 없는 글은 여자 목소리로). 이어 만들기는 4장.
- 용량: 저장소에 x 74MB 더해짐(파일마다 수 KB, 50MB 넘는 파일 없음). Pages 는 audio + audio-pack zip 이 같이 올라가 약 650MB 쯤 — 1GB 한도 안이지만 남자 xm 까지 다 넣으면 약 800MB 라 그때는 볼 것.

## 10. 12/11 저녁 이어 녹음 (feat/study-audio-2)

main 6e770f7b 에서 새로 판 가지. 사용자가 「남은 음성 이어 녹음」에 좋다고 함.

- 한국어 해석 k: A1·A2 새 예문 해석 1,759개(Supertonic 3 F3) → k 묶음 9,804개(57MB). 커밋 4315d0ce.
- 여자 x 나머지 약 1,600개 → x 묶음 17,433개(81MB) — 연어·영영 풀이·지문·예문 중 s 묶음에 없는 글 전부(17,429개, 남는 4개는 고리 점검 전 글이라 안 쓰임).
- 남자 xm: 만드는 중(21시 기준 11,321 / 17,429). 다 되면 따로 커밋하고 합치기를 다시 부탁한다.
- 합칠 때: 폰은 바뀐 묶음(k·x, 나중에 xm)만 다시 받는다 — 영어 w·s·wm·sm 은 그대로. Pages 크기는 xm 까지 다 들어가면 약 800MB(1GB 한도) — 그때 한 번 볼 것.

