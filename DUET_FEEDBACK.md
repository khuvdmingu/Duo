# Duet 피드백 (2026-12-19 1차 · 12-20 2차)

Claude Duet 이 `main` 265b75c00 (2026-12-19 22:58 KST) 을 읽고 정리한 버그·QA·사용성 피드백이다.
이 브랜치(`duet-feedback`)를 이어받는 세션은 이 파일을 할 일 목록으로 쓴다. `main` 은 건드리지 않았다.

## 읽는 법

- **ID**: `L` 학습 로직(src/srs, study) · `B` 데이터·백업·CI · `U` 화면·접근성 (1차)
  · `N` 알림·위젯·안드로이드 · `C` 작문 · `S` 발음 · `R` 읽기 · `P` 소리 연습 · `A` 키보드 접근 · `T` 어휘량 재기·홈·통계·단어장 · `X` 설정·화면 이동·업데이트 확인 (2차).
- **상태**: `고침 <커밋>` = 이 브랜치에 커밋됨 · `일부 고침` · `제안` = 코드는 안 건드림 · `결정 필요` = 사용자가 정할 것 · `의도된 동작` = 확인해 보니 일부러 그렇게 함.
- 커밋 제목은 모두 `Duet <ID>:` 로 시작한다. 한 커밋에 ID 가 여럿이면 제목에 다 적었다.
- 줄 번호는 `main` 265b75c00 기준 (브랜치에서는 조금씩 밀려 있다).

## 검증 상태

- **타입 검사**: `tsc -b --force` 통과 (TypeScript 7.0.2).
- **테스트**: 414개 중 411 통과, 3 실패. **실패 3개는 `main` 에서도 똑같이 실패**한다(아래 데이터 때문). 이 브랜치가 새로 깨뜨린 것은 없다.
  - 이 클라우드에서는 `www.oxfordlearnersdictionaries.com` 접속이 막혀 `build-words` 가 Oxford PDF 를 못 받는다.
    그래서 `data/lexicon/words.jsonl` 로 임시 `data/raw/oxford/oxford.json` 을 만들어 돌렸다: 수준(A1~C1)은 진짜 Oxford 수준이 아니라 `freq` 순 5등분.
    남는 실패: `lib/wordForms.test.ts`(꼴 표 지문), `compose/practice.test.ts` 2개(관사 문항). 셋 다 진짜 단어 파일에서는 통과할 것으로 본다.
  - 이 브랜치가 더한 테스트: L1(NaN → 0), B1·B2(백업 이름·정리), C1·C2(작문 채점), L3(확인 실패 세기), L8(슬라이더 엄격 모드), X5(업데이트 확인 실패). 고치기 전 코드에서 C1·C2 가 실패하는 것도 확인했다.
- **빌드**: `vite build`(public 폴더 제외) 성공. 새 CSS 유틸리티 `tap-44` 가 CSS 에 나오는 것 확인.
- **안드로이드 Java**: SDK 가 없어 Gradle 빌드는 못 했다. 바꾼 .java 파일은 `javac` 구문 검사만 통과.
- **이어받는 세션이 할 일**
  1. 진짜 Oxford 자료가 있는 곳(사용자 PC)에서 `pnpm test` → 414개 모두 통과하는지.
  2. `feat/android-*` 브랜치로 APK 빌드가 되는지 (N2·N4·N8·N9 Java 변경).
  3. 폰에서 볼 것: U1(답 칸 키보드), B2(자동 백업 목록 순서), N1(알림 잡을 때 설정 화면이 안 뜨는지), N2(자정 뒤 위젯), U3(작은 단추 누르기), U4(퀴즈 메뉴 뒤로 키), X3(재기 중 위젯으로 들어올 때 묻는지), X5(비행기 모드에서 「업데이트 확인」).

## 요약

### 1차 (12/19)

| ID | 심각도 | 한 줄 | 상태 |
|---|---|---|---|
| L1 | High | 목표 날짜를 비우면 하루 새 단어가 NaN → 새 단어 전부가 한 판에 | 고침 9ccbddb00 |
| B1 | High | 「복원 직전」 백업이 1분 안 두 번 복원하면 덮어써지고, 직전 백업이 빨리 정리됨 | 고침 82f2956a8 · cfbe11c90 · 8954eaa7e |
| U1 | High | 화면 제목 초점이 autoFocus 된 답 칸을 빼앗아 키보드가 닫힘 | 고침 068ceb1b4 |
| U2 | High | 듣기 카드 큰 소리 단추·답 칸에 이름이 없음 | 고침 f698a57e0 |
| B2 | Medium | 자동 백업 목록이 최신순이 아님 | 고침 82f2956a8 |
| B3 | Medium | 문서 폴더 백업 권한(Android 8~10), 다시 설치 뒤 파일 안 보임 | 제안 (폰 확인 필요) |
| B4 | Medium | ensureSeed 가 직접 고친 뜻·내 문장을 덮어씀 | 고침 1eda53c38 |
| B5 | Medium | 오늘 자동 백업을 제자리에 덮어써 잘릴 수 있음, 깨진 파일 영어 오류 | 고침 82f2956a8 · 914aeedc8 |
| L2 | Medium | 목표 날짜 5일 전부터·지난 뒤 하루 새 단어가 상한 60 | 결정 필요 (README 범위만 고침 ab1187769) |
| L3 | Medium | 「알아요」 확인 실패가 오늘 새 단어로 세어짐 | 고침 8d06da8de |
| L4 | Medium | 마지막 소개를 되돌리면 떠올리기에서 빠짐 | 고침 e5fa3df59 |
| L5 | Medium | 1분·10분 뒤 다시 카드가 다른 카드가 없으면 바로 다시 나옴 | 결정 필요 |
| L6 | Medium | 되돌리기·저장 안 하고 나가기의 빈틈 | 일부 고침 b8bde9f70 |
| L7 | Medium | 기간 되돌리기가 그 전에 「알아요」 한 단어까지 되돌림 | 제안 |
| U3 | Medium | 44px 안 되는 누름 자리 | 고침 68782b8db · d0ca72fba |
| U4 | Medium | 퀴즈 방식 메뉴: 뒤로 키·Esc·초점 | 고침 ab86fe392 |
| U5 | Medium | 듣기 「예문 읽기」가 빈칸 퀴즈 중엔 죽은 단추 | 고침 02f77a95e |
| U6 | Medium | 발음 음성(수백 MB) 지우기에 확인 없음 | 고침 f698a57e0 |
| U7 | Medium | 뜻 확인 4지선다 보기가 「…」로 잘림 | 고침 f698a57e0 |
| U8 | Medium | 헷갈리는 철자·비슷한 뜻: 맞음/틀림이 색으로만 | 고침 5bafe2578 · 355498af9 |
| U9 | Medium | 빠른 두 번 누름이 피드백을 건너뜀 | 고침 c5847580c |
| U10 | Medium | 설정 입력 칸·슬라이더 이름표가 안 이어짐 | 고침 37245b0ba |
| B6 | Low-Med | 복원 뒤 옮기기 표시가 트랜잭션 밖 | 고침 82f2956a8 |
| L8 | Low-Med | 슬라이더 채점이 엄격 규칙 무시 | 고침 919bc17c2 |
| L9 | Low-Med | 1분 퀴즈가 졸업 카드를 당김 | 고침 7a795c7d3 |
| U11 | Low-Med | 고른 상태가 색으로만 | 고침 68782b8db |
| U12 | Low | 설정 숫자 칸 비우면 0 저장 | 고침 9ccbddb00 |
| U13 | Low | 오답노트 철자 칸 자동 완성·결과 알림 | 고침 02f77a95e · c5847580c |
| B7 | Low | 실패한 단어 파일 import 가 세션 내내 캐시됨 | 고침 82f2956a8 · 61fd21567 |
| B8 | Low | PWA 자동 업데이트가 학습 중 새로 고침 (웹판만) | 제안 |
| B9 | Low | feat/android-* 푸시가 main 릴리스 빌드를 취소 | 고침 4dce5c62b |
| B10 | Low | 위젯 답 가져오기·적용이 원자적이지 않음 | 일부 고침 fc8b3550e |
| B11 | Low | 옮기기가 동시에 두 번 (StrictMode) | 고침 cfbe11c90 |
| L10 | Low | 헤드셋 확인의 낡은 클로저 → 듣기 카드 두 번 채점 | 고침 9325d9a25 |
| L11 | Low | 서머타임 날 셈 | 고침 704b1df7f · 8b03b6708 |
| U14 | Low | 시트·스와이프가 움직임 줄이기 무시 | 고침 17b25ac53 |
| U15 | Low | 화면 읽기 이름표 몇 곳, 되돌리기 busy 고착 | 고침 b259975c3 (tablist 는 제안) |

### 2차 (12/20)

| ID | 심각도 | 한 줄 | 상태 |
|---|---|---|---|
| N1 | High | 알림을 잡을 때마다 「알람 및 리마인더」 설정 화면이 뜸 (안드로이드 12+, 정확한 알람 권한 없음) | 고침 e80a33c42 |
| T1 | Medium-High | 재기·거르기·학습 끝 화면의 순위 변화가 5분 묵은 실력 모델로 셈해짐 | 고침 e8caf455e |
| N2 | Medium | 자정이 지나면 위젯이 어제 진행(100%·「오늘 몫 끝」)을 보여 줌 | 고침 de7a0160f |
| N3 | Medium | 일주일 앱을 안 열면 알림이 아예 끊김 | 고침 73023a7b8 |
| C1 | Medium | 작문 L4: 「decision.」 처럼 끝 마침표 때문에 시제 틀림으로 채점 | 고침 23673fd33 |
| C2 | Medium | 작문 L5: 원문에 ’(둥근 따옴표) 줄임말이 있으면 정답을 써도 miss | 고침 23673fd33 |
| S1 | Medium | 발음 대기 중 화면을 나가도 늦게 소리가 남, 옛 글이 새 글을 끊음 | 고침 3c2cf7353 |
| R1 | Medium | 읽기 「듣기」 중 문장·낱말을 따로 들으면 끊기고 건너뜀 | 고침 e9ee69b02 |
| P1 | Medium | 소리 짝 연습: 나간 뒤에도 자동 넘김이 돌아 결과 화면으로 끌려감 | 고침 4d25c093f |
| C3 | Medium | 작문 결과 화면이 정답 문장을 폰 음성으로 읽음 | 고침 30eb9e471 |
| T2 | Medium | 통계 7일 예보 마지막 막대가 그 뒤 모든 카드를 셈 | 고침 5154a01e2 |
| T3 | Medium | 단어장 「빼기 → 다시 넣기」가 원래 상태를 잃음 | 고침 02da094cf |
| T4 | Medium | 단어 넣기: 뺀 단어가 계속 안 나옴, 아는 단어가 「먼저」 안 나옴, 다른 품사 뜻이 덮어씀 | 고침 4cc58f537 |
| T5 | Medium | 어휘 위치 추정에 README 의 `min(1, 안정도÷7일)` 가 없음 | 결정 필요 |
| N4 | Low-Med | 단어 위젯 「알았어/몰랐어」 두 번 누르면 보지 않은 다음 단어까지 기록 | 고침 71f5bcb8a |
| N5 | Low-Med | 앱이 열린 채 미디어 알림을 누르면 아무 일 없다가 나중에 갑자기 이동 (추정) | 제안 |
| A1 | Low-Med | 읽기·번역 밑줄 낱말을 키보드·스위치로 못 누름 | 고침 bddde83fb (읽기 문장 안 겹친 버튼 구조는 제안) |
| C4 | Low-Med | 작문 시작 화면: 설정을 빨리 바꾸면 옛 판이 그려짐, 실패 시 「고르는 중…」 고착 | 고침 0352c7b49 |
| T6 | Low-Med | README 의 Yes/No 보정 공식이 코드(h − f)와 다름 | 고침(문서) ab1187769 |
| T7 | Low-Med | 중간에 저장한 재기가 빠른 거르기 근거가 되어 막은 수준을 다시 엶 | 고침 3215e854b |
| N6 | Low | 아무 앱이나 `duo_screen` 으로 듣기 자동 재생을 시킬 수 있음 | 제안 |
| N7 | Low | 하루 팩 수준 맞히기: onDone 두 번 | 고침 29b1f5069 |
| N8 | Low | 위젯 「둘 다」 캐릭터가 아침 9시(UTC)에 바뀜 | 고침 10c365d94 |
| N9 | Low | 라디오 같은 회차 빨리 다시 고르면 받기가 헛돎 | 고침 65beaea4e |
| C5 | Low | 작문 고르기 칸이 고른 값·맞음/틀림을 안 읽음 | 고침 e67cd49e2 |
| C6 | Low | 작문 L4 쓰는 칸 Enter 로 확인 안 됨 | 고침 e67cd49e2 |
| C7 | Low | 작문 보고서 「한 문항 NaN초」 | 고침 5cd0fccdf |
| C8 | Low | 작문 통계 카드 빈 제목 | 고침 d562d55e9 |
| C9 | Low | 작문 답 하나를 세 번 따로 씀 | 고침 56f76074f |
| T8 | Low | README 의 빠른 거르기 규칙(28/30, 4%)이 코드(29/30, 1.6%)와 다름 | 고침(문서) ab1187769 |
| T9 | Low | 거를 단어 21~29개 수준은 하나만 틀려도 통과 못 함 | 의도된 동작 (테스트·안내 글이 그렇게 정함) |
| T10 | Low | 배우던 단어 「아는 단어로」가 만들지 않는 7일 확인을 안내 | 고침 455a31e14 |
| T11 | Low | 뜻 없이 넣은 단어는 학습에 안 나오는데 「먼저 나와요」 안내 | 고침 4cc58f537 |
| T12 | Low | 「상위 0%」 표시, 통계 수준별 칸 합이 total 과 다름 | 일부 고침 0dabeadfe |
| X1 | Medium | 주말 알림 시각 칸을 비우면 알림이 그 자리에서 한꺼번에 뜸 | 고침 a2709cf81 |
| X2 | Medium | 설정 하나만 바꿔도 오늘 공부한 시간대 알림이 빈 문구로 다시 걸림 | 고침 a2709cf81 |
| X3 | Medium | 위젯·알림으로 들어오면 재기·거르기·작문 중이어도 묻지 않고 화면을 바꿔 답이 사라짐 | 고침 235df6256 |
| X4 | Low-Med | 위젯으로 연 듣기 자동 재생 표시가 남아 나중에 저절로 틀어짐 | 일부 고침 235df6256 (위젯 경로만) |
| X5 | Low-Med | 업데이트 확인: 오프라인·403 에도 「최신 버전이에요」, 받아 둔 새 버전 배너가 사라짐, 실패하면 홈마다 다시 물음 | 고침 4d6f2bb50 |
| X6 | Low-Med | 설정 화면이 옛 설정 전체로 덮어씀 (위젯이 바꾼 배경음악, 음악 넣는 사이 바꾼 설정) | 고침 a2709cf81 |
| X7 | Low-Med | 백업을 되돌려도 글자 크기·소리·알림이 앱을 다시 켤 때까지 옛 값 | 고침 a2709cf81 |
| X8 | Low | 위젯 「학습·1분·라디오 회차」로 들어오면 「뒤로」가 엉뚱한 탭으로 | 고침 235df6256 |
| X9 | Low | 도감 「바랜 카드」가 뺀 단어까지 세서 줄지 않음 | 고침 a96a77a5c |
| X10 | Low | 설정을 나갈 때 알림 끄기가 실패하면 「뒤로」가 한 번 먹힘 | 고침 a2709cf81 |

---

## 남은 일 (제안·결정 필요) — 이어받는 세션은 여기부터

### 결정 필요 (사용자에게 물을 것)

- **L2 — 목표 직전·이후 하루 새 단어** (`src/srs/progress.ts` computeGoal/dailyNewTarget)
  `remaining / max(1, daysLeft - 5)` 라 남은 날 6일 이하·지난 뒤엔 늘 60개 + `tooMuch`. 새 단어가 「안다」까지 약 5일이라 이 구간 새 단어는 목표에 못 들어간다.
  선택지: (a) `daysLeft <= 5` 이면 목표를 넘었을 때처럼 10개씩, (b) 0, (c) 그대로. README 범위는 60 으로 고쳤다.
- **L5 — 학습 단계 카드가 바로 다시 나옴** (`src/features/study/Study.tsx:362-363`)
  `notBefore` 가 지난 카드가 없으면 줄 순서대로 첫 카드를 내서, 떠올리기 20개를 다 맞히면 10분 뒤 사본 20개가 몇 초 뒤 다시 채점된다. README 「틀리면 1분·10분 뒤 다시」와 다르다(주석 330 을 보면 의도한 대체 동작).
  선택지: 미래 카드만 남으면 (a) 채점 없는 연습으로, (b) 짧은 대기 화면, (c) 최소한 `notBefore` 가 가장 이른 것부터.
- **T5 — 어휘 위치 추정식** (`src/srs/rank.ts:207-208`)
  README: 배운 단어마다 `min(1, 안정도÷7일) × 지금 떠올릴 확률`. 코드: `recall(c.fsrs)` 만. 오늘 배운 단어 20개면 즉시 약 +19 (README 대로면 약 +8).
  선택지: 코드를 README 대로(`Math.min(1, c.fsrs.stability / KNOWN_STABILITY_DAYS) * recall(c.fsrs)`) 또는 README 를 코드대로.

### 제안 (코드로 고칠 것)

- **B3 — 문서 폴더 백업 권한·재설치** (`AndroidManifest.xml`, minSdk 26)
  Android 8~10 에서 `Directory.Documents` 쓰기가 실패하면 autoBackup=false → 옮기기·복원·되돌리기가 막힌다. Android 11+ 는 다시 설치하면 예전 파일을 못 읽을 수 있다(README 「앱을 지워도 남음」).
  다음: S25 Ultra 에서 지웠다 다시 깔고 「자동 백업에서 복원」 목록이 보이는지 확인 → 안 보이면 README 를 「파일에서 복원」 안내로. 8~10 대응은 `WRITE_EXTERNAL_STORAGE maxSdkVersion=29` + 권한 요청.
- **B8 — 웹판 자동 업데이트가 학습 중 새로 고침** (`src/main.tsx:14`, `vite.config.ts` registerType autoUpdate)
  다음: `registerType: 'prompt'` + `onNeedRefresh` 에서 학습 화면이 아닐 때 `updateSW(true)`. 웹판만 해당(앱은 서비스 워커 안 씀).
- **B10 나머지 — 위젯 답을 네이티브가 가져가면서 지움** (`WidgetData.java` takeAnswers, `src/native/widget.ts:99-107`)
  JS 쪽 적용은 트랜잭션으로 묶었다. 남은 것: 적용이 실패해도 네이티브는 이미 지웠다 → `takeAnswers` 대신 `peekAnswers` + 성공 뒤 `ackAnswers(n)`.
- **L6 나머지** (`src/features/study/Study.tsx`, `src/srs/session.ts:657-673`, `src/srs/streak.ts`)
  되돌리기 스냅샷이 실험실 KV(`recordBet`, `clearBetMiss`, `afterAnswerStreak`)와 `pendingRef` 는 안 되돌린다. 자정을 넘긴 판은 unrecord 가 새 날에서 뺀다.
  다음: 답마다 dayKey 를 기록해 그날에서 빼기. takeSnapshot/restoreSnapshot 테스트.
- **L7 — 기간 되돌리기** (`src/srs/reset.ts:50-54, 82-85`)
  거르기·「알아요」는 logs 가 없어 12/1 「알아요」·12/10 확인 실패 단어는 12/10 만 되돌려도 12/1 결정까지 사라진다. 확인 통과가 기간 안이면 `decision.check`·`grad`·`pausedAt` 이 남는다.
  다음: `decision.at`/`screened.at` 이 기간 안일 때만 되돌리고, 아니면 `status:'known'` 으로 되살리고 check 를 지우고 due 를 확인 날로.
- **N5 — 미디어 알림 누름** (`MainActivity.java:32-41`, `App.tsx:64-101`)
  `onNewIntent` 가 화면 이름만 적고 JS 는 mount·visibilitychange 에서만 읽는다(추정: 알림 창을 내려도 visibilitychange 가 안 온다). 다음: WidgetBridge 로 `notifyListeners("screen", …)` 또는 `@capacitor/app` resume.
- **N6 — 외부 앱이 화면 명령을 보낼 수 있음** (`MainActivity.java:32-41`, exported launcher)
  다음: 값을 허용 목록으로, `listen-auto`·`radio:<id>` 는 앱 자신의 PendingIntent(설치마다 무작위 토큰)일 때만.
- **A1 나머지**: 읽기 화면 문장 `<p role="button">` 안에 낱말 `role="button"` 이 겹쳐 화면 읽기가 하나로 합친다. 낱말을 문장 버튼 밖으로.
- **T12 나머지** (`src/features/stats/insights.ts`): decision 이 known 인데 status 가 learning(확인에서 틀림)인 단어가 수준별 칸 어디에도 안 들어가 합이 total 보다 작다. `likelyKnown` 이 거르기에서 「모름」한 new 단어에도 재기 비율을 곱한다.
- **U5 다듬기**: 잠긴 「예문 읽기」 옆에 이유 한 줄(「빈칸 퀴즈에 예문이 들어 있어요」)을 둘지.
- **U15 나머지**: `ListenScreen.tsx:432` tabpanel·화살표 없는 `role="tablist"` → `aria-pressed` 단추로.
- **X4 나머지** (`App.tsx` listenAuto·soundStart): 위젯이 아닌 길(탭·알림 아닌 이동)로 듣기에서 나가도 `listenAuto` 가 남을 수 있다. `go={setScreen}` 을 감싸 화면이 바뀔 때마다 지우기.

---

## 고친 것 메모 (확인할 때 볼 것)

- **L1** computeGoal 이 NaN 이면 기본 목표 날짜로, `pickNewWords` `!(n > 0)`, `newWordBudget` 유한하지 않으면 0, 설정 날짜 칸을 비울 때 저장 안 함, 하루 새 단어 0~60 (U12).
- **B1** 이름에 초(HHMMSS). 4자리·6자리 이름이 섞여도 정리·목록이 시간순(`backupWhen`). 복원 직후 `runDataMigrations({ afterRestore: true })` 는 직전 백업을 안 만든다. 정리할 때 가장 최근에 복원한 날의 첫 「복원 직전」은 남긴다.
- **B5** `writeWhole`: `.tmp` 에 쓰고 지우고 이름 바꾸기. 이름 바꾸기가 실패하면 예전처럼 바로 쓴다(백업이 아예 막히지 않게). 목록은 `.json` 만이라 `.tmp` 는 안 보인다.
- **N1** `isExactNotification: false` (두 알림 함수). `@capacitor/local-notifications` 9 의 `LocalNotificationsPlugin.kt:120-131` 이 정확한 알람을 원하면 권한 화면을 연다.
- **N2** WidgetData `progress·leftText·shortLeft·cheerLine·ctaLabel·ctaScreen` 이 `fresh(d)` 를 본다. 날이 바뀌면 진행 0, 「앱을 열면 오늘 할 일이 보여요」, 큰 단추는 학습.
- **N3** 시간대 알림 21일치 (id 1100+day*4+k, 최대 1183 < 1200). 8일째부터는 진도 문구 없이.
- **U3** `@utility tap-44` (index.css): ::after 로 누르는 자리만 44px. 그 요소에 다른 ::after 가 있으면 쓰지 말 것.
- **L3** `failedCheckAt(w)`: 확인·재확인 실패 순간에 introducedAt 이 같은 값으로 적힌 단어. applyReview 와 DecisionsScreen 이 같은 `now` 를 쓴다는 데 기댄다.
- **T3** `Word.suspendedFrom` 새 칸. 백업(slim)은 내용 칸이 아니라 그대로 담긴다.
- **T4** 뜻을 적었는데 고른 품사 줄이 없으면 `${lemma}#${pos}` 새 줄(source user)로 넣는다.
- **X3** `App.tsx` `UNSAVED_SCREENS`(placement·screening·compose·translate·add·confuse·confuse-meaning·sound) 에서 위젯 화면으로 갈 때 `window.confirm`. 이미 학습 중에 학습·1분 퀴즈가 오면 무시.
- **X5** `update.ts` `lastCheckFailed` 를 내보낸다. 실패하면 `updateCheck.at` 을 「23시간 전」으로 적어 1시간 뒤 다시 묻는다.
- **X6** 설정 `persist(patch)` 는 `getSettings()` 위에 바뀐 칸만 얹고, 알림은 `reminderOn`·`reminderTime` 이 바뀌었을 때만 다시 잡는다.

## 테스트가 아직 없는 곳

되돌리기 스냅샷, `streak.ts`, Study.tsx 의 줄·단계 로직(L4·L5·L6), reset 의 단어 되돌리기(L7), 위젯 Java(N2·N4), 알림 잡기(N1·N3).
