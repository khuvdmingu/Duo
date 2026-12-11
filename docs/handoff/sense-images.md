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
