# Duet 피드백 (2026-12-19)

> 12/20 2차 검토와 그 수정은 브랜치 `duet-review-1220` 의 `docs/duet-review/2026-12-20.md` 에 있다 (이 목록과 겹치지 않음).

Claude Duet 이 `main` 265b75c00 (2026-12-19 22:58 KST) 을 읽고 정리한 버그·QA·사용성 피드백이다.
이 브랜치(`duet-feedback`)를 이어받는 세션은 이 파일을 할 일 목록으로 쓴다.

## 읽는 법

- **ID**: `L` 학습 로직(src/srs, study) · `B` 데이터·백업·네이티브·CI · `U` 화면·접근성.
- **상태**: `고침 <커밋>` = 이 브랜치에 커밋됨 · `제안` = 코드는 안 건드림, 다음 단계만 적음.
- 커밋 제목은 모두 `Duet <ID>:` 로 시작한다. 항목 하나에 커밋 하나(묶인 것은 제목에 ID 를 다 적음).
- 줄 번호는 `main` 265b75c00 기준.

## 검증 상태 (중요)

2026-12-19 사용자 허락을 받아 클라우드에서 `pnpm install --frozen-lockfile` 후 확인했다.

- **타입 검사**: `tsc -b --force` 통과 (TypeScript 7.0.2).
- **테스트**: 402개 중 356 통과, 46 실패. **실패 46개는 `main` 265b75c00 에서도 똑같이 실패**하고(이름까지 같음), 이 브랜치가 새로 깨뜨린 것은 없다.
  - 원인: 이 클라우드에서는 `www.oxfordlearnersdictionaries.com` 접속이 막혀 `build-words` 가 Oxford PDF 를 못 받는다. 그래서 `data/raw/oxford/oxford.json` 을 `[]` 로 두고 단어 0개짜리 `oxford.generated.json` 으로 돌렸다.
  - 실패 파일: compose/practice 14 · data/load 7 · compose/grade 6 · compose/corpus 5 · compose/round.db 5 · compose/skill 3 · compose/practice.db 2 · listen/prepareWidget.db 2 · backup 1(백업 왕복) · lib/wordForms 1. 모두 앱 단어 파일 내용이 필요한 테스트.
- 이 브랜치가 더한 테스트: `newWordBudget` NaN → 0 (L1), `backupWhen` 시간순 (B2). 둘 다 통과.
- **이어받는 세션이 할 일**: Oxford PDF 를 받을 수 있는 곳(사용자 PC 등)에서 `pnpm test` 를 다시 돌려 46개가 통과하는지 확인.
- 폰(안드로이드) 실기 확인은 못 했다. `U1`(키보드), `B2`(목록 순서), `B3`(권한)는 폰에서 봐야 한다.

## 요약

| ID | 심각도 | 한 줄 | 상태 |
|---|---|---|---|
| L1 | High | 목표 날짜를 비우면 하루 새 단어가 NaN → 새 단어 전부가 한 판에 | 고침 9ccbddb00 |
| B1 | High | 「복원 직전」 백업 이름이 분 단위라 1분 안 두 번 복원하면 원래 상태가 덮어써짐 | 고침 82f2956a8 (이름) · 정리 규칙은 제안 |
| U1 | High | 화면 제목 초점이 autoFocus 된 답 칸을 빼앗아 키보드가 닫힘 | 고침 068ceb1b4 |
| U2 | High | 듣기 카드 큰 소리 단추·답 칸에 이름이 없음 | 고침 f698a57e0 |
| B2 | Medium | 자동 백업 목록이 최신순이 아님 (before-* 가 늘 위) | 고침 82f2956a8 |
| B3 | Medium | 문서 폴더 백업 권한 (Android 8~10), 다시 설치 뒤 파일 안 보임 | 제안 |
| B4 | Medium | ensureSeed 가 직접 고친 뜻·내 문장을 덮어씀 | 고침 1eda53c38 |
| B5 | Medium | 오늘 자동 백업을 제자리에 덮어씀(잘릴 수 있음), 깨진 파일 영어 오류 | 안내는 고침 82f2956a8 · 원자적 쓰기는 제안 |
| L2 | Medium | 목표 날짜 5일 전부터·지난 뒤 하루 새 단어가 상한 60 으로 | 제안 (제품 결정) |
| L3 | Medium | 「알아요」 확인 실패가 오늘 새 단어로 세어져 새 단어 몫이 줄어듦 | 제안 |
| L4 | Medium | 마지막 소개 카드를 되돌리면 그 단어가 떠올리기에서 빠짐 | 제안 |
| L5 | Medium | 1분·10분 뒤 다시 카드가 다른 카드가 없으면 바로 다시 나옴 | 제안 (제품 결정) |
| L6 | Medium | 되돌리기·저장 안 하고 나가기가 일부 상태를 못 되돌림, 자정 넘김 | 제안 |
| L7 | Medium | 기간 되돌리기가 그 전에 「알아요」 한 단어까지 새 단어로 | 제안 |
| U3 | Medium | 44px 안 되는 누름 자리가 많이 남음 | 제안 |
| U4 | Medium | 학습 화면 퀴즈 방식 메뉴: 뒤로 가기·Esc·초점 처리 없음 | 제안 |
| U5 | Medium | 듣기 「예문 읽기」가 빈칸 퀴즈 중엔 눌러도 변화 없음 | 고침 02f77a95e |
| U6 | Medium | 발음 음성(수백 MB) 지우기에 확인 없음 | 고침 f698a57e0 |
| U7 | Medium | 뜻 확인 4지선다 보기 글이 「…」로 잘림 | 고침 f698a57e0 |
| U8 | Medium | 헷갈리는 철자·비슷한 뜻: 맞음/틀림이 색으로만 | 고침 5bafe2578 (화면 읽기 알림) · 글 표시는 제안 |
| U9 | Medium | 빠른 두 번 누름이 피드백을 건너뜀 (헷갈리는 철자, 오답노트) | 제안 |
| U10 | Medium | 설정 입력 칸·슬라이더에 이름표가 연결 안 됨 | 제안 |
| B6 | Low-Med | 복원 뒤 옮기기 표시가 트랜잭션 밖 | 고침 82f2956a8 |
| L8 | Low-Med | 슬라이더 채점이 「엄격한 바로 앎」 규칙을 무시 | 제안 |
| L9 | Low-Med | 1분 퀴즈가 졸업 카드를 당겨 33일 재확인을 일찍 씀 | 고침 7a795c7d3 |
| U11 | Low-Med | 고른 상태가 색으로만 (aria-pressed 없음) | 제안 |
| U12 | Low | 설정 숫자 칸 비우면 0 저장, 상한 무시 | 고침 9ccbddb00 |
| U13 | Low | 오답노트 철자 칸 자동 완성 | 고침 02f77a95e |
| B7 | Low | 단어 파일 import 실패가 세션 내내 캐시됨 | 고침 82f2956a8 (appWordMap) · ensureOxford 는 제안 |
| B8 | Low | PWA 자동 업데이트가 학습 중 새로 고침 | 제안 |
| B9 | Low | feat/android-* 푸시가 main 릴리스 빌드를 취소 | 고침 4dce5c62b |
| B10 | Low | 위젯 답 가져오기·적용이 원자적이지 않음 | 제안 |
| B11 | Low (개발) | StrictMode 에서 옮기기가 두 번 동시에 | 제안 |
| L10 | Low | 헤드셋 효과의 낡은 클로저 → 듣기 카드 두 번 채점 가능 | 제안 |
| L11 | Low | 자정+24시간 셈이 서머타임에 안전하지 않음 (KST 는 영향 없음) | 제안 |
| U14 | Low | 시트 등장·스와이프 날아가기가 움직임 줄이기를 무시 | 제안 |
| U15 | Low | 화면 읽기 이름표 몇 곳, DecisionsScreen busy 고착 | 제안 |

---

## 학습 로직 (L)

### L1 — High — 목표 날짜가 비면 하루 새 단어가 NaN — 고침 9ccbddb00
- 어디: `src/srs/progress.ts:101,108` · `src/srs/session.ts:209,154` · `src/features/settings/SettingsScreen.tsx:169`
- 문제: 설정에서 「단기 목표 날짜」를 지우면 `goalDate: ''` 가 저장된다. `daysUntil('')` = NaN → `neededPerDay` = NaN →
  `dailyNewTarget` = NaN. `pickNewWords` 의 `if (n <= 0)` 은 NaN 에서 false, `pickFrom` 의 `picked.length >= n` 도 늘 false → 고를 수 있는 새 단어가 전부 한 판에 들어간다.
- 고친 것: computeGoal 이 NaN 이면 기본 날짜로 셈, `pickNewWords` `!(n > 0)`, `newWordBudget` 유한하지 않으면 0, 설정 날짜 칸을 비울 때 저장 안 함.
- 다음: `computeGoal`/`dailyNewTarget` 에 빈 날짜·지난 날짜 테스트 추가 (지금 테스트 없음).

### L2 — Medium — 목표 직전·이후 하루 새 단어가 60 — 제안
- 어디: `src/srs/progress.ts:108,126`
- 문제: `remaining / max(1, daysLeft - 5)` → 남은 날 7일이면 ÷2, 6일 이하·지난 뒤엔 ÷1 → 늘 상한 60 + `tooMuch`. 코드 주석대로 새 단어가 「안다」까지 약 5일이라 이 구간 새 단어는 목표에 못 들어가는데 가장 많이 낸다. 시험 3주 전 철자·듣기 당기기와 겹친다. README 는 「5~40개」, 코드·홈은 60 (README 가 낡음).
- 다음: 사용자에게 정할 것 — `daysLeft <= 5` 이면 0 또는 10개 꾸준히(목표 넘었을 때와 같은 규칙). README 범위를 60 으로.

### L3 — Medium — 「알아요」 확인 실패가 오늘 새 단어로 셈 — 제안
- 어디: `src/srs/session.ts:592` (같은 꼴 `src/features/words/DecisionsScreen.tsx:84`), 세는 곳 `session.ts:53-55 introducedToday`
- 문제: 확인에서 틀리면 `introducedAt = now` 를 넣는다. 그래서 하루 새 단어 20, 확인 실패 8 이면 새 단어 12개만 나온다. 「오늘·어제 배운 단어와 가까운 단어 미루기」 규칙도 이 단어를 새로 배운 것으로 본다.
- 다음: 오늘 소개 수를 `decision.kind === 'learn' && decision.at >= 오늘0시` 로 세거나, 확인 실패에는 introducedAt 을 안 넣기. 테스트 추가.

### L4 — Medium — 마지막 소개를 되돌리면 떠올리기 누락 — 제안
- 어디: `src/features/study/Study.tsx:380-388, 596-607, 482`
- 문제: 마지막 소개 뒤 `recall` 표시가 소비되고 pendingRecall 이 줄로 들어간다. 되돌리기 → 다시 「외울게요」 하면 pendingRecall 에 들어가지만 `recall` 표시가 없어 이번 판에 떠올리지 않는다. 「N 남음」이 끝까지 1 이상.
- 다음: undoLast 가 소개를 되살릴 때 뒤에 `recall` 이 없으면 `{kind:'recall'}` 을 다시 넣거나, finish 전에 pendingRecall 을 비우기.

### L5 — Medium — 학습 단계 카드가 바로 다시 나옴 — 제안 (제품 결정)
- 어디: `src/features/study/Study.tsx:362-363` (S1 대기 처리는 339-343, 남은 카드가 하나일 때만)
- 문제: `notBefore <= now` 가 없으면 줄 순서대로 첫 카드를 낸다. 떠올리기 20개를 모두 맞히면 10분 뒤 사본 20개가 몇 초 뒤 다시 채점되어 학습 단계를 벗어난다. README 「틀리면 1분·10분 뒤 다시」와 다르다(주석 330 을 보면 의도한 대체 동작).
- 다음: 미래 카드만 남으면 전부 연습(채점 안 함)으로 돌리거나 짧은 대기 화면. 최소한 `notBefore` 가 가장 이른 것부터.

### L6 — Medium — 되돌리기·저장 안 하고 나가기의 빈틈 — 제안
- 어디: `src/srs/session.ts:657-673`, `src/features/study/Study.tsx:438-444, 472`, `src/srs/streak.ts:50-56, 71-78`
- 문제: 스냅샷은 그 단어의 words/cards/logs 만. `pendingRef.current++` 는 줄지 않고, 실험실 KV(`recordBet`, `clearBetMiss`, `afterAnswerStreak`)는 안 되돌린다. 답을 쓰는 중(`busy.current`)이면 「저장하지 않고 나가기」 누름이 조용히 무시된다. 자정을 넘긴 판은 unrecord 가 새 날에서 빼고 `markTodayDone` 도 새 날을 찍는다.
- 다음: 답마다 dayKey 를 기록해 그날에서 빼기, 버리기 요청은 끝날 때까지 기다렸다 처리. takeSnapshot/restoreSnapshot 테스트 추가 (지금 없음).

### L7 — Medium — 기간 되돌리기가 그 전 「알아요」까지 되돌림 — 제안
- 어디: `src/srs/reset.ts:50-54, 82-85`
- 문제: 거르기·「알아요」는 logs 를 안 남긴다. 12/1 「알아요」, 12/10 확인 실패 단어는 introducedAt=12/10 이라 12/10 만 되돌려도 12/1 결정까지 사라진다. 확인 통과가 기간 안이면 `replayCard` 가 지금 기한의 새 카드를 만들고 `decision.check`·`grad`·`pausedAt` 은 남는다.
- 다음: `decision.at`/`screened.at` 이 기간 안일 때만 되돌리기, 아니면 `status:'known'` 으로 되살리고 check 를 지우고 due 를 확인 날로.

### L8 — Low-Med — 슬라이더 채점이 엄격 규칙 무시 — 제안
- 어디: `src/features/study/Cards.tsx:159`, `src/srs/grading.ts:375-381`
- 문제: `gradeSlider(v)` 는 85 이상이면 Easy. C5 규칙(1.5초 안, reps≥2 일 때만 Easy)이 슬라이더엔 없다. 그런데 슬라이더 기록이 `easyCheck` 에 들어가 엄격 모드를 켠다.
- 다음: `strict`·`revealedMs`·`reps` 를 넘겨 조건이 안 맞으면 Easy→Good. gradeSlider 테스트 추가.

### L9 — Low-Med — 1분 퀴즈가 졸업 카드를 당김 — 고침 7a795c7d3
- 어디: `src/srs/session.ts:345-353`
- 고친 것: 당겨 오는 카드에서 `c.grad` 를 뺌 (S3 의도와 같음).
- 다음: queue.db.test.ts 의 1분 퀴즈 테스트에 grad 카드 케이스 추가.

### L10 — Low — 헤드셋 효과의 낡은 클로저 — 제안 (추정)
- 어디: `src/features/study/Study.tsx:168-178, 194-200`
- 문제: `headsetOn()` 이 답한 뒤에 풀리면 `silenceNote` 가 옛 `current` 로 답한 듣기 카드를 줄 앞에 다시 넣어 두 번 채점할 수 있다.
- 다음: ref 로 읽거나, 현재 카드 id 가 바뀌었으면 건너뛰기.

### L11 — Low — 서머타임 — 제안
- 어디: `src/srs/session.ts:226, 604, 644`, `src/lib/utils.ts:23-25`
- 문제: `오늘0시 ± 86_400_000`, `Math.ceil(diff/86_400_000)`. KST 에선 영향 없음.
- 다음: `setDate(d.getDate()+1)` (migrateGraduates 처럼), `daysUntil` 은 `Math.round`.

## 데이터·백업·네이티브·CI (B)

확인했고 문제없던 것: 복원은 한 rw 트랜잭션 안에서 지우고 넣는다(잘못된 줄이면 되감김), 날짜 백업 정리 순서, `readBackupFile` 의 JSON 오류 처리, `ensureOxford` 의 userEdited 존중, 스키마 v4/v5, CI 서명 키 처리.

### B1 — High — 「복원 직전」 백업이 덮어써지거나 정리됨 — 이름은 고침 82f2956a8, 정리 규칙은 제안
- 어디: `src/backup/backup.ts:60-63, 175, 201-205, 27`, `src/db/migrate.ts:29`, `src/features/settings/BackupPanel.tsx:63-65`
- 문제 A: 이름이 분 단위 → 1분 안에 잘못된 백업을 복원하고 다시 다른 것을 복원하면 두 번째 「복원 직전」이 첫 번째(진짜 원래 상태)를 덮어씀. 웹도 같은 id 로 put.
- 문제 B: 복원마다 before-restore + before-migrate 두 개가 생기고, `KEEP_BEFORE_NATIVE = 5` 를 종류 구분 없이 나눠 써서 세 번 복원하면 원래 상태가 지워진다.
- 고친 것: 이름에 초(`HHMMSS`)를 붙임. 정리 순서(`backupsToPrune`)는 4자리·6자리 이름이 섞여도 시간순 그대로.
- 다음: (1) 복원 직후의 runDataMigrations 는 before-migrate 백업을 건너뛰기(방금 before-restore 를 남겼고, 새 상태는 복원한 파일 그대로). (2) 그날 가장 이른 before-restore 는 정리에서 빼기. backup.test.ts:230 의 기대값을 같이 고칠 것.

### B2 — Medium — 자동 백업 목록 순서 — 고침 82f2956a8
- 어디: `src/backup/backup.ts:227`, `src/features/settings/BackupPanel.tsx:113-120`
- 문제: `b.name.localeCompare(a.name)` 이라 `duo-before-…` 가 날짜와 상관없이 `duo-auto-…` 위에 온다. 맨 위를 「최신」으로 알고 누르면 몇 주 전 상태를 복원. `duo-before-migrate-` 는 한글 이름표가 없었다.
- 고친 것: `backupWhen()` 으로 날짜 → 고친 시각(mtime) → 시각 순. 이름표 「업데이트 직전」, 시각은 `HH:MM` 으로.
- 다음: 폰에서 목록 확인.

### B3 — Medium (추정) — 문서 폴더 백업 권한·재설치 — 제안
- 어디: `android/app/src/main/AndroidManifest.xml:272-282` (WRITE_EXTERNAL_STORAGE 없음), `android/variables.gradle` minSdk 26, `src/backup/backup.ts:177`
- 문제: Android 8~10 에서 `Directory.Documents` 쓰기가 실패하면 autoBackup=false → 옮기기(migrate.ts:29)·복원·되돌리기가 「저장 공간」 오류로 영영 막힌다. Android 11+ 는 다시 설치하면 예전 파일을 이 앱이 못 읽을 가능성이 높아 README 「앱을 지워도 남음」과 다르다.
- 다음: 권한을 `android:maxSdkVersion="29"` 로 넣거나 minSdk 30. S25 Ultra 에서 지웠다 다시 깔고 「자동 백업에서 복원」 목록이 보이는지 확인 → 안 보이면 README 를 「파일에서 복원」 안내로.

### B4 — Medium — ensureSeed 가 고친 뜻을 덮어씀 — 고침 1eda53c38
- 어디: `src/data/load.ts:50-55`
- 문제: 시작용(seed) 단어는 `SEED_VERSION` 이 오르거나 옛 kv 의 백업을 복원하면 `ko`·`moreSenses` 를 무조건 덮어썼다(ensureOxford 는 userEdited 를 지킴). 마지막 예문은 내 문장이어도 지웠다.
- 고친 것: userEdited 면 뜻을 그대로, `user` 표시 예문은 늘 남김.

### B5 — Medium — 오늘 자동 백업을 제자리 덮어쓰기 — 안내는 고침 82f2956a8, 원자적 쓰기는 제안
- 어디: `src/backup/backup.ts:175-177, 238`
- 문제: 학습을 끝낼 때마다 같은 `duo-auto-<오늘>.json` 을 바로 덮어쓴다. 쓰는 도중 앱이 꺼지면 그날 유일한 백업이 잘리고, 복원할 때 `JSON.parse` 영어 오류.
- 고친 것: `readAutoBackup` 이 깨진 파일이면 한글 안내.
- 다음: `name.tmp` 로 쓰고 `Filesystem.rename`.

### B6 — Low-Med — 복원 뒤 옮기기 표시가 트랜잭션 밖 — 고침 82f2956a8
- 어디: `src/backup/backup.ts:139-150`
- 고친 것: `lastRestoreAt`·`pendingMigrations` 를 복원 트랜잭션 안에서 씀.

### B7 — Low — 실패한 import 가 캐시됨 — appWordMap 고침 82f2956a8, ensureOxford 제안
- 어디: `src/data/load.ts:186-188, 243-244`
- 문제: 배포 뒤 옛 조각을 못 읽는 등 한 번 실패하면 그 세션 내내 `snapshot()` → 자동 백업·내보내기·복원 실패.
- 다음: `oxLoading` 도 실패하면 null 로 (allWords 처럼).

### B8 — Low (추정) — PWA 자동 업데이트가 학습 중 새로 고침 — 제안
- 어디: `src/main.tsx:14`, `vite.config.ts:48` (`registerType: 'autoUpdate'`)
- 문제: 학습 중 새 서비스 워커가 잡으면 페이지가 새로 고쳐져 되돌리기·「저장하지 않고 나가기」 스냅샷이 사라진다. 웹 버전만.
- 다음: `registerType: 'prompt'` 로 바꾸고 학습 화면이 아닐 때 갱신.

### B9 — Low — CI 동시 실행 그룹 — 고침 4dce5c62b
- 어디: `.github/workflows/android.yml:17-19`
- 고친 것: `group: android-${{ github.ref }}`.

### B10 — Low — 위젯 답 적용이 원자적이지 않음 — 제안
- 어디: `src/native/widget.ts:99-107`, `src/srs/widgetAnswers.ts:25-30`, `android/app/src/main/java/io/github/khuvdmingu/duo/WidgetData.java:516-520`
- 문제: 네이티브는 가져가면서 지우고, JS 는 `db.cards.get` → `put` 을 트랜잭션 없이. 실패하면 답이 사라지고, 동시에 도는 applyReview 를 낡은 카드가 덮을 수 있다.
- 다음: 카드별 읽고 쓰기를 `db.transaction('rw', db.cards, …)` 로, 네이티브 지우기는 적용 성공 뒤 따로 확인 호출로.

### B11 — Low (개발만) — StrictMode 에서 옮기기 두 번 — 제안
- 어디: `src/App.tsx:107`, `src/main.tsx:21`
- 다음: `runDataMigrations` 를 모듈 수준 promise 로 한 번만 (ensureSeed 처럼).

## 화면·접근성 (U)

확인했고 좋았던 것: 공용 Sheet(뒤로·Esc·초점 가두기·되돌리기), 스와이프마다 단추 대안, 학습 카드 입력 칸 자동 고침 끔, 고정 px 글자 크기 없음, 홈·단어장·고른 단어·듣기 로딩/빈 상태, 꽃가루 등 움직임 줄이기 존중.

### U1 — High — 제목 초점이 답 칸을 빼앗음 — 고침 068ceb1b4
- 어디: `src/components/TopBar.tsx:33-38 useScreenTitle`
- 문제: autoFocus 는 커밋 때, 이 효과는 그 뒤에 돌아 h1 으로 초점을 옮긴다 → 키보드가 닫힘. 단어 넣기(AddWord.tsx:99), 오답 다시 풀기 첫 문제(MistakesScreen.tsx:534), 학습 첫 철자·듣기 카드(Cards.tsx:426, 590).
- 고친 것: 이미 입력 칸에 초점이 있으면 옮기지 않음.
- 다음: 폰에서 네 화면 모두 키보드가 바로 뜨는지 확인.

### U2 — High — 듣기 카드 이름 없음 — 고침 f698a57e0
- 어디: `src/features/study/Cards.tsx:577, 589`
- 고친 것: 단추 `aria-label="단어 듣기"`, 입력 칸 `aria-label="들은 단어"`.

### U3 — Medium-High — 44px 안 되는 누름 자리 — 제안
- 접근성 작업은 공용 `Button` 만 키웠고 날 `<button>` 칩과 `h-8` Button(button.tsx:42 에서 min-h-0)은 그대로.
- 32px: Study.tsx:694(퀴즈 방식 칩), AutoSpeak.tsx:31, WordsScreen.tsx:280·285·290, DecisionsScreen.tsx:251, MistakesScreen.tsx:200·210, MyMusicList.tsx:69, SettingsScreen.tsx:1230(▶ 미리 듣기).
- 36~40px: StartSheet.tsx:102·116, AddWord.tsx:102, ListenScreen.tsx:540·548, WordsScreen.tsx:460, CheckScreen.tsx:452, MistakesScreen.tsx:118, SwipeCard.tsx:296(HintButton — 스와이프 모드의 유일한 단추).
- 16~26px: WordDetail.tsx:166-173(예문 듣기, 피드백마다 나옴), WordDetail.tsx:373, Study.tsx:1068(Claude에게 묻기), Home.tsx:741(`목표 N일`), WordsScreen.tsx:655·660.
- 다음: `h-8/h-9/h-10` → `min-h-11`, 아이콘만 있는 인라인 단추는 `p-2 -m-2` 나 `after:` 로 누름 자리만 넓히기 (모양은 그대로).

### U4 — Medium — 퀴즈 방식 메뉴 — 제안
- 어디: `src/features/study/Study.tsx:710-726`
- 문제: Sheet 가 아닌 portal + `fixed inset-0`. 안드로이드 뒤로 가기가 메뉴는 둔 채 「학습 나가기」 시트를 연다. 초점이 칩에 남고 메뉴는 body 끝이라 TalkBack 이 닿기 어렵다.
- 다음: `useBackGuard(quizOpen ? () => setQuizOpen(false) : undefined)`, Esc, 열 때 첫 `menuitemradio` 로 초점. 또는 공용 Sheet 로.

### U5 — Medium — 「예문 읽기」 죽은 단추 — 고침 02f77a95e
- 어디: `src/features/listen/ListenScreen.tsx:537`
- 고친 것: 빈칸 퀴즈 중엔 잠금(흐리게).
- 다음: 잠긴 이유를 한 줄 보여 줄지 결정 (「빈칸 퀴즈에 예문이 들어 있어요」).

### U6 — Medium — 음성 지우기 확인 — 고침 f698a57e0
- 어디: `src/features/settings/SettingsScreen.tsx:1106-1118`

### U7 — Medium — 4지선다 보기 잘림 — 고침 f698a57e0
- 어디: `src/features/check/MeaningCheck.tsx:230` (`truncate` → `text-left break-keep`)

### U8 — Medium — 고르기 결과가 색으로만 — 화면 읽기 알림 고침 5bafe2578, 글 표시는 제안
- 어디: `src/features/study/ConfuseScreen.tsx:176-184, 213`
- 문제: 내가 고른 것이 맞았는지는 빈칸 색(text-success/danger)으로만. 아래 ✓ 목록은 정답 표시라 내 답이 아니다.
- 고친 것: `announce('정답' | '오답, 정답은 …')` (단어를 읽어 주는 소리와 겹치지 않게 효과음은 안 넣음).
- 다음: 「✓ 맞음 / ✗ 내가 고른 답: …」 한 줄을 화면에.

### U9 — Medium — 빠른 두 번 누름 — 제안
- 어디: `src/features/study/ConfuseScreen.tsx:231-245`(보기 자리에 「다음」), `src/features/mistakes/MistakesScreen.tsx:586`(확인→다음 같은 단추)
- 문제: 12/14 S1 에서 SwipeCard 에 고친 것과 같은 종류. 두 번째 누름이 답을 보기도 전에 넘어간다.
- 다음: SwipeCard 의 300ms `armedAt` 막기를 「다음」에도.

### U10 — Medium — 이름표 연결 — 제안
- 어디: `SettingsScreen.tsx:1379-1391` (Field 이름표가 `<span>`): 시험 날짜·목표 점수·단기 목표 날짜·하루 새 단어 수·알림 시간, 슬라이더 :172(목표 비율)·:413(말 빠르기). `WordsScreen.tsx:587-592` (htmlFor 없는 label), `MistakesScreen.tsx:401`.
- 다음: Field 에서 `useId()` → 이름표 id, 자식을 `role="group" aria-labelledby` 로 감싸기. WordsScreen 은 id/htmlFor.

### U11 — Medium-Low — 고른 상태가 색으로만 — 제안
- 어디: StartSheet.tsx:102, AddWord.tsx:102, WordsScreen.tsx:460, CheckScreen.tsx:452, MistakesScreen.tsx:118·140, SettingsScreen.tsx:158(목표 수준)·자동/직접 단추.
- 다음: 각각 `aria-pressed={on}` (앱의 다른 칩은 이미 그렇게 함).

### U12 — Low — 설정 숫자 칸 — 고침 9ccbddb00
- 어디: `SettingsScreen.tsx:151, 214`. 비우면 저장 안 함, 하루 새 단어 0~60 으로 자름.
- 다음: 날짜·숫자 칸을 비웠을 때 이전 값으로 되돌아가는 것이 어색하면 blur 때 저장하는 방식으로.

### U13 — Low — 오답노트 철자 칸 — 고침 02f77a95e
- 어디: `MistakesScreen.tsx:533` (`autoComplete="off"`). :546 결과 줄 announce 는 제안.

### U14 — Low — 움직임 줄이기 — 제안
- 어디: `src/index.css:194, 303` (`.sheet-in`), `SwipeCard.tsx:216` (날아가기 220ms 회전)
- 다음: `.sheet-in` 을 reduce 블록에, SwipeCard 는 `prefers-reduced-motion` 이면 transition 생략.

### U15 — Low — 기타 — 제안
- `MistakesScreen.tsx:203` `aria-label="정렬 바꾸기"` 가 지금 정렬을 가림 → 「정렬: …, 바꾸기」.
- `ListenScreen.tsx:541-542`, `AutoSpeak.tsx:34` 이름표가 상태에 따라 바뀌고 aria-pressed 도 있어 두 번 읽음 → 이름표 고정.
- `ListenScreen.tsx:432` tabpanel·화살표 없는 `role="tablist"` → aria-pressed 단추로.
- `DecisionsScreen.tsx:156-169` `revert()` 에 try/finally 가 없어 실패하면 busy 가 남아 목록 단추가 모두 잠김.

## 테스트가 없는 곳

`dailyNewTarget`/`neededPerDay` 경계, 되돌리기 스냅샷, `gradeSlider`, `streak.ts`, Study.tsx 의 줄·단계 로직, reset 의 단어 되돌리기, `introducedToday` 의미. L1·L3·L6·L8 을 고칠 때 같이 넣을 것.
