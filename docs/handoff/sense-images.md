# 둘째 뜻 그림 (12/12)

브랜치 `feat/sense-images` (main 27fe08a9 에서 냄, 12/12 02시에 main b6b183c1 까지 합쳐 둠 — 단어 자료는 main 판에 `senseImages` 칸만 얹어 풀었고 시험 316개 통과, 그래서 main 에 그대로 합쳐진다). main 합치기 · APK · changelog 는 통합 세션 몫.

## 무엇

뜻이 둘 이상인 단어에서 **둘째 뜻이 대표 뜻과 확실히 다른 것**에 그 뜻만의 그림을 따로 그렸다.
예: anchor(닻 / 뉴스 앵커), regime(정권 / 식이 요법), passing(지나감 / 사망), colony(식민지 / 군체), pitch(경기장 / 음의 높이).

그동안 「다른 뜻」 카드 뒷면에는 그림이 없었고, 단어 화면에는 대표 뜻 그림만 있어서 둘째 뜻을 외울 때 그림이 오히려 헷갈렸다.

- 고른 기준: B1~C1 중 둘째 뜻 예문이 있는 503개 → 두 뜻이 거의 같은 것(grace 우아함/품위, independence 독립/자립)과
  그림으로 못 그리는 것(terms 용어, whilst 반면)을 빼고 장면 408개(`a-senses.tsv` 374 · `b-senses.tsv` 6 · `c-senses.tsv` 28) → **406장**
  (proposition 명제 · magnitude 중요성 2장은 확인판에서 그 뜻이 안 보여 skip).
- 그림체는 단어 그림과 같다(밤 팔레트 플랫 벡터, 글자 없음). 코덱스 `gpt-6.2-sol`, 2×2 판 6장씩.

## 예문 없는 둘째·셋째 뜻 (12/12 새벽 추가)

- 위 408개는 「그 뜻의 예문이 있는」 뜻에서 골랐다. 예문이 없는 뜻이 B1~C1 에 955개 더 있는데, 대부분은 품사만 바뀐 같은 뜻(공격 → 공격하다)이라 빼고,
  그림으로 확실히 갈리는 것만 골랐다: `d-senses.tsv` 78 · `e-senses.tsv` 91 (둘째 뜻, 예: bass 농어 · bow 활 · iron 다리미 · keyboard 건반 · nail 못 · organ 오르간 · palm 야자나무 · pupil 눈동자 · scale 저울 · temple 관자놀이)
  · `f-senses.tsv` 20 (셋째 뜻, 예: date 사귀다 · horn 호른 · shot 주사 · spirit 유령 · volume 책의 권 · resolution 해상도).
- 예문이 없어도 「+ 이 뜻도 외우기」로 그 뜻 카드를 만들 수 있고, 그때 뒷면에 그림이 나온다(그림이 오히려 더 도움이 되는 경우).
- 대기열은 비어 있다(마지막 판 g-senses.tsv 3개로 채움). 판은 4칸씩이라 마지막에 남을 수 있다 → `run.mjs --senses --dry` 로 보고 다음에 같이 그린다.

## 앱

- **「다른 뜻」 카드 뒷면**: 뜻을 열면 그 뜻 그림이 맨 위에 나온다(`Cards.tsx` MeaningCard). 그림이 없으면 예전처럼 안 나온다
  — 대표 뜻 그림은 그 뜻과 달라 헷갈리니 일부러 안 넣는다.
- **뜻 목록**(`WordDetail.tsx` Meaning, 단어 화면 · 카드 뒷면 · 단어장): 둘째 뜻 앞에 작은 그림(48×36). 누르면 그 아래에 크게, 다시 누르면 접힌다.
  「+ 이 뜻도 외우기」 단추는 그대로.
- 단어 화면 맨 위 큰 그림은 그대로 대표 뜻 그림.

## 자료

- `data/lexicon/words.jsonl` 의 `senseImages` = `{ "1": { ko, meaning, text, by, at, status, src, drawnBy, file } }`.
  키는 뜻 번호(예문 `s` 와 같음, 1 = 둘째 뜻). `ko` 는 장면을 쓸 때의 그 뜻이다.
  **뜻을 고치면 빌드가 그 그림을 빼고 `validate` 가 알린다** (그림이 다른 뜻에 붙지 않게).
- 빌드(`build-words`)가 `senseImg: { "1": "img/words/anchor-n-s1.webp" }` 로 내보내고, 앱은 `word.senseImg` 로 받는다
  (`load.ts` CONTENT_KEYS 에 더함 — 백업 줄이기에서도 앱 파일 내용으로 취급).
- 그림 파일: `public/img/words/<slug>-s<번호>.webp` (720×540).

## 다시 돌리기

```
node scripts/lexicon.mjs import-sense-scenes data/inbox/sense/a-senses.tsv   # id|뜻 번호|짧은 영어 뜻|장면
CODEX=<codex.exe> node scripts/images/run.mjs --senses --calls 16 --par 3     # duo-assets/sense-NNN, 끝나면 publish·build
node scripts/images/run.mjs --senses --dry                                     # 남은 수
```

- 한 장만 다시: 그 단어의 `senseImages[번호].status` 를 `redo` 로 두고 `--senses` 를 다시 돌린다.
- 확인판: `duo-assets/sense-NNN/_확인판.jpg` (이름표에 「뜻 2」와 대표 뜻이 같이 나온다).

## 확인할 것 (통합 세션)

- 폰에서: 「+ 이 뜻도 외우기」로 만든 다른 뜻 카드 뒷면, 단어장에서 둘째 뜻 작은 그림 누르기.
- Dexie 판 그대로(단어 칸 `senseImg` 하나 더할 뿐, 색인 없음). 단어 자료 version 에 내용 해시가 들어가 폰에서 다시 넣는다.

---

# 빈 화면·끝 화면 그림 (같은 브랜치, 12/12)

사용자: 「단어에 별로 넣을 게 없으면 UI 같은 데 들어갈 걸 그려도 돼」, 「메인 캐릭터는 클로드랑 나무 두 개로 일단 계속하자」.

- `src/components/SceneArt.tsx` — `<SceneArt name="done" />`. 그림은 `public/img/ui/<name>.webp` 12장(640×480, 모두 117KB).
  원본·지시문은 `work/duo-assets/ui-2026-12-12` (`char-ref.png` = 앱 코드로 그린 클로드·화분이를 코덱스 참고 그림으로 붙임).
- 넣은 곳:

| 그림 | 자리 |
|---|---|
| `done` | 학습 끝 화면(키위 무대 대신) · 듣기 모드 끝 · 거르기 결과(어휘량을 아직 안 쟀을 때) · 문장 만들기 끝(80% 미만) |
| `rest` | 학습 끝 화면, 밤 9시~새벽 5시 |
| `nolog` | 복습 퀴즈인데 카드가 아직 없을 때 · 듣기 「최근」 비었을 때 · 고른 단어 빈 칸 · 통계 「학습 시간」 기록 없는 기간(빈 막대 대신) |
| `tidy` | 듣기 「복습」 비었을 때 |
| `perfect` | 틀린 단어 모음 빈 화면 · 듣기 「잊은 단어」 비었을 때 · 문장 만들기 끝(80% 이상) |
| `notfound` | 단어장 찾기 결과 없음 · 고른 단어 찾기 결과 없음 |
| `loading` | 앱 첫 「준비 중…」 |
| `streak` | 홈 연속 학습 카드, 목표를 채웠을 때 |
| `levelup` | 문장 만들기 끝, 한 단 올랐을 때 |

- `backup`: 설정 → 백업에서 내보내기·자동 백업·복원이 잘 됐을 때.
- 아직 안 넣은 것: `welcome`(처음 켤 때 — 온보딩이 fun-ux 쪽이라 그쪽과 맞춰서), `night`(밤 공부).
- 그림을 못 불러오면 자리만 비운다(글은 그대로).

---

# 지문 머리 그림 40장 (같은 브랜치, 12/12)

- 재미있는 지문 40편마다 한 장(단어 그림과 같은 밤 팔레트, 글자 없음). 장면은 `work/duo-assets/reading-2026-12-12/scenes.tsv`, 판·칸 원본도 그 폴더.
- `public/img/reading/<지문 id>.webp` (640×480). 앱은 `src/data/readingArt.ts` 의 id 목록으로 있는지 안다.
- 넣은 곳: 지문 목록 왼쪽 작은 그림(64×48), 지문을 열면 제목 위에 큰 그림(16:9 로 잘라 보임).
- 새 지문을 더하면: scenes.tsv 에 `id|장면` 줄 → 코덱스(`scripts/images/codex-sheets.sh`, 4개씩 2×2 판) → `cut_grid.py` 로 잘라 640×480 webp → `readingArt.ts` 에 id.

---

# 어휘 등급 그림 10장 + 문장 만들기·어휘량 재기 (같은 브랜치, 12/12)

- 등급 화면(RankScreen 「어휘 등급」)에서 칸을 고르면 그 등급 카드 맨 위에 그림: 클로드가 그 등급에서 하는 일(입문 = 블록 쌓기 … C2 = 색의 뉘앙스를 지휘),
  **화분이는 등급마다 자란다**(씨앗 → 새싹 → 줄기 → 첫 가지 → 가지 뻗기 → 잎 차오름 → 풍성한 나무 → 꽃 핀 나무, 앱의 화분이 8단계와 같음).
  `public/img/grade/<0~9>.webp`. 원본 `work/duo-assets/grade-2026-12-12` (`plant-stages.png` = 앱 코드로 그린 8단계, 코덱스 참고 그림).
- `compose`(낱말 블록 끼우기): 문장 만들기 첫 화면 메모 이모지 자리. `measure`(책 더미를 자로 잼): 홈 「나는 상위 몇 %일까?」 카드(아직 안 쟀을 때) 메달 자리.

---

# 쉬운 단어 함정 뜻 + 약했던 장면 다시 (12/12 오후, 그림은 대기)

- **함정 뜻 243장면**: A1·A2 단어 560개의 다른 뜻 가운데, 대표 뜻과 실제로 다른 뜻만 골랐다(bill 법안, country 시골, present 참석한, state 국가, tablet 알약, run 운영하다, collect 데리러 가다 …).
  품사만 바뀐 뜻(answer → 대답하다), 그리기 어려운 문법 뜻(can → ~해도 된다), 글자가 들어가야 하는 뜻(letter → 글자, capital → 대문자)은 뺐다.
  `data/inbox/sense/h-easy-senses.tsv` → `import-sense-scenes` 로 넣음(status none). 그림은 `run.mjs --senses --levels A1,A2`.
  앱에서는 단어 상세의 뜻 목록 작은 그림, 「이 뜻도 외우기」로 담은 다른 뜻 카드에 나온다(쉬운 단어는 학습 순서에서 뒤라 저절로는 잘 안 보임 — 따로 모아 보여 주는 기능은 아직 없음).
- **약했던 장면 122개 다시**: 대표 그림이 없던 B1 126·B2 6·C1 4단어(대부분 부사·접속사, 장면이 weak 이라 빠졌던 것) 중 122개 장면을 새로 써 weak 를 풀었다.
  `data/inbox/scenes-weak-redo-2026-12-12.tsv` → `import-scenes --by opus-5.5`. 그림은 `run.mjs --levels B1,B2,C1`.
  안 쓴 14개: 이미 skip 이던 10개(absolute, albeit, apparently, dynamic, purely, sheer, subject#adj, ultimately, whoever, whom) + killing, sex, sexual, clause.
- **코덱스 한도**: 12/12 13:45 에 바로 걸림. 이번엔 창이 **24시간**(`limit_window_minutes: 1440`), 풀림 12/13 01:56. 빈 폴더 `duo-assets/sense-030~033` 은 그때 실패한 흔적(지우지 않음, 다음 번호는 034).
  새벽 실행기: `work/duo-assets/night-2026-12-13.sh`(풀릴 때까지 기다렸다가 1 → 2 순서, 기록 `run-night-2026-12-13.log`). 한도는 키위 세션과 같이 쓴다.
- 그림이 나오면: 확인판(`sense-NNN/_확인판.jpg`, `batch-NNN/_확인판.jpg`)을 보고 이상한 칸은 status redo → 다시 돌리기. 그다음 커밋.
- node: run.mjs 끝에 부르는 build-words 는 node v24 가 있어야 한다(기본 v14 는 `??=` 에서 깨짐). PATH 앞에 `C:/Users/TOOT/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin`.

---

# 다른 품사 뜻 그림 108장 (12/26, 통합 세션, 브랜치 `feat/codex-1226`)

12/24 에 「다른 품사 물어보기」가 생기면서, 익힌 단어의 다른 품사 뜻 가운데 대표 뜻과 줄기가 다른 것(B1~C1 186개)을 앱이 한 번씩 묻게 됐다. 모른다고 답하면 그 뜻만 묻는 카드가 생기는데 그림이 있는 뜻은 5개뿐이었다. 12/12 에는 「품사만 바뀐 같은 뜻」으로 보고 뺀 것들이다.

- 그림 없는 181개를 훑어 뜻이 확실히 다르고 그림으로 갈리는 96개를 골랐다(strike 파업, tap 수도꼭지, seal 바다표범, contract 수축하다, moral 교훈, grant 보조금, breed 품종).
  뺀 것: 줄기 비교가 놓친 같은 뜻(flow 흐름, kick 발길질, trust 믿다), 그리기 어려운 뜻(warrant 정당화하다, attribute 속성, fluid 유동적인), 민감한 뜻(alcoholic).
- 뜻 글에 두 뜻이 같이 있으면 대표 뜻과 더 먼 쪽을 그렸다(release 출시, charge 충전하다). seal 은 바다표범이 도장을 찍는 한 장면으로, plug 는 플러그와 마개를 한 장에 넣었다.
- 장면: `data/inbox/sense/i-pos-senses.tsv` → `import-sense-scenes --by fable-5.2` → `run.mjs --senses --calls 4 --par 2 --assets ../duo-assets/codex-2026-12-26`.
  판과 칸 원본, 확인판은 `work/duo-assets/codex-2026-12-26/sense-001~004`.
- 2차로 12개를 더 그렸다(`data/inbox/sense/j-pos-senses-2.tsv`, `sense-005`). 12/25 결정으로 새로 묻게 된 19개 가운데 1차에 없던 것(shelter 보호하다, parallel 유사점과 A1, A2 단어 일곱: most 가장, opposite 맞은편에, order 명령하다, post 게시하다, return 반납, right 오른쪽, cycle 자전거를 타다)과, 뜻이 확실히 다른 셋(iron 다림질하다, stem 막다, direct 곧바로)이다.
  19개 가운데 capital 의 「대문자의」만 뺐다(글자를 그려야 해서 그림 규칙에 어긋난다).
  A1, A2 단어의 뜻은 기본 대기열에 안 잡힌다. `run.mjs --senses --levels B2,C1,B1,A2,A1` 로 돌린다.
- 그림 108장은 확인판 다섯 장에서 한 칸씩 뜻과 맞춰 봤고 다시 뽑은 것은 없다.
- B1 이상에서 남은 다른 품사 뜻 80개는 일부러 뺀 것이다. 대기열은 비어 있다.
