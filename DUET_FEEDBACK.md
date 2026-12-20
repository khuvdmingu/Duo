# Duet 피드백: 남은 할 일 (2026-12-20)

이 파일은 `duet-feedback` 브랜치를 이어받아 고칠 세션을 위한 작업 지시서다.
Claude Duet 이 `main` 265b75c00 (2026-12-19 22:58 KST) 을 검토해 81건을 찾았고, 그중 68건은 이미 이 브랜치에 커밋했다.
아래에는 **아직 고쳐야 할 것만** 남겼다.

- 이미 고친 것은 `git log --oneline origin/main..duet-feedback` 으로 본다. 커밋 제목은 모두 `Duet <ID>:` 로 시작하고, 고친 까닭은 커밋 본문과 코드 주석(`Duet <ID>`)에 적혀 있다.
- 줄 번호는 `main` 265b75c00 기준이라 이 브랜치에서는 조금씩 밀려 있다. 함수 이름으로 찾는다.
- `main` 에는 올리지 않는다. PR 은 사용자가 말할 때만 만든다.

## 작업 규칙

1. 항목 하나에 커밋 하나. 제목은 `Duet <ID>: <무엇을 고쳤나>` (예: `Duet L2: …`).
2. 끝나면 이 파일에서 그 항목을 지우고, 맨 아래 「끝낸 것」에 `ID 커밋해시` 한 줄을 남긴다.
3. 고칠 때마다 `pnpm exec tsc -b` 와 관련 테스트를 돌린다. 고친 동작에는 테스트를 하나 넣는다(가능하면 고치기 전 코드에서 실패하는지도 확인한다).
4. L2·L5·T5 세 항목은 사용자가 2026-12-20 에 추천안대로 하기로 정했다. 나머지는 아래 지시대로 고치되, 동작이 크게 바뀌면 커밋 본문에 적는다.

## 할 일

### 사용자가 정한 학습 규칙 (먼저)

**L2: 목표 날짜 직전·이후 하루 새 단어를 10개로**
- 위치: `src/srs/progress.ts` `dailyNewTarget`(자동 모드), `computeGoal` 의 `neededPerDay`.
- 지금: `remaining / max(1, daysLeft - 5)` 라서 남은 날이 6일 이하이거나 목표 날짜가 지나면 늘 상한 60개와 `tooMuch` 가 된다. 새 단어가 「안다」(안정도 7일)에 이르기까지 약 5일 걸리므로, 이 구간의 새 단어는 목표에 들어가지 못한다.
- 할 일: 자동 모드에서 `g.daysLeft <= 5` 이면 `{ value: 10, tooMuch: false }` 를 돌려준다(목표를 넘었을 때와 같은 규칙). `Home.tsx` 의 「상한 60개를 넘으니…」 안내가 이 구간에 뜨지 않는지 본다.
- 확인: `dailyNewTarget` 테스트를 새로 만든다(daysLeft 10·6·5·0·−3). README 의 「하루 새 단어 수는 자동 모드에서…」 문단에 이 규칙을 한 줄 더한다.

**L5: 1분·10분 뒤 다시 볼 카드만 남으면 채점 없는 연습으로**
- 위치: `src/features/study/Study.tsx` 「다음 카드 고르기」 effect (`// 남은 게 조금 뒤에 다시 낼 카드 한 장뿐이면…` 주석 아래).
- 지금: 바로 낼 수 있는 카드(`notBefore <= now`)가 없으면 줄 순서대로 첫 카드를 내서 채점한다. 떠올리기 20개를 모두 맞히면 10분 뒤에 볼 사본 20개가 몇 초 뒤 다시 채점되어 학습 단계를 벗어난다. README 의 「틀리면 1분·10분 뒤 다시」와 다르다. 지금은 남은 카드가 한 장일 때만 `practiceLater` 로 돌린다(12/10 S1).
- 할 일: 그 처리를 넓혀서, 채점할 카드(`!practice`)가 모두 `notBefore > now` 이면 전부 `practiceLater` 로 옮긴다. 채점은 다음 공부에서 한다(복습일이 몇 분 뒤라 다음 판 맨 앞에 나온다). 판 끝 안내 「틀린 N개, 한 번 더 떠올려 봐요」에 맞힌 사본도 들어가게 되므로, 문구를 「조금 뒤에 볼 N개, 채점 없이 한 번 더」처럼 고친다.
- 확인: 폰에서 새 단어 한 바퀴를 모두 맞힌 뒤, 사본이 채점 없이 나오고 다음 공부 맨 앞에 다시 나오는지 본다.

**T5: 어휘 위치 추정을 README 식대로**
- 위치: `src/srs/rank.ts` `computeRank` 의 `p = recall(c.fsrs)` (main 207~208행).
- 지금: README 는 「배운 단어마다 min(1, 안정도÷7일) × 지금 떠올릴 확률」인데, 코드는 떠올릴 확률만 쓴다. 오늘 배운 단어 20개가 곧바로 약 +19 로 세어진다(README 식이면 약 +8).
- 할 일: `p = Math.min(1, c.fsrs.stability / KNOWN_STABILITY_DAYS) * recall(c.fsrs)`. `learnedOnly` 도 같은 p 를 쓴다.
- 확인: `src/srs/rank.db.test.ts` 를 고치거나 더한다(오늘 배운 카드 S=2 일 때 기여가 약 0.29×R 인지). 등급과 상위 % 가 한 번 낮아져 보일 수 있으니 커밋 본문에 적는다.

### 데이터·네이티브

**B3: 문서 폴더 백업 권한과 다시 설치한 뒤의 복원 (폰 확인 먼저)**
- 위치: `android/app/src/main/AndroidManifest.xml`, `android/variables.gradle`(minSdk 26), `src/backup/backup.ts` `autoBackup`·`listAutoBackups`.
- 지금(추정): Android 8~10 에서 `Directory.Documents` 쓰기가 실패하면 `autoBackup` 이 false 라서 기록 옮기기·복원·되돌리기가 「저장 공간」 오류로 막힌다. Android 11+ 에서는 앱을 지웠다 다시 깔면 예전 백업 파일을 이 앱이 못 읽을 수 있어, README 의 「앱을 지워도 남음」과 다를 수 있다.
- 할 일: (1) S25 Ultra 에서 앱을 지웠다 다시 깔고, 설정 → 학습 기록 백업 → 「자동 백업에서 복원」 목록이 보이는지 확인한다. 안 보이면 README 와 화면 안내를 「파일에서 복원(문서/Duo/auto 의 파일 고르기)」으로 고친다. (2) `WRITE_EXTERNAL_STORAGE`·`READ_EXTERNAL_STORAGE` 를 `android:maxSdkVersion="29"` 로 넣고, 29 이하에서는 `Filesystem.requestPermissions()` 를 부른다.

**B8: 웹판 자동 업데이트가 학습 중에 새로 고침**
- 위치: `src/main.tsx` `registerSW({ immediate: true })`, `vite.config.ts` `VitePWA({ registerType: 'autoUpdate' })`.
- 지금: 새 서비스 워커가 잡히면 페이지가 새로 고쳐져, 학습 중의 되돌리기와 「저장하지 않고 나가기」 스냅샷이 사라진다. 웹판(PWA)만 해당하고, 안드로이드 앱은 서비스 워커를 쓰지 않는다.
- 할 일: `registerType: 'prompt'` 로 바꾸고, `registerSW({ onNeedRefresh })` 에서 학습 화면이 아닐 때만 `updateSW(true)` 를 부른다(학습 중이면 학습을 나갈 때 부른다). 지금 화면은 App 의 screen 상태를 모듈 변수로 알려 주면 된다.

**B10: 위젯 답을 네이티브가 가져가면서 바로 지움**
- 위치: `android/app/src/main/java/io/github/khuvdmingu/duo/WidgetData.java` `takeAnswers`, WidgetBridge 의 takeAnswers, `src/native/widget.ts` `takeWidgetAnswers`, 이것을 부르는 `Home.tsx`·`src/srs/session.ts`.
- 지금: JS 쪽 적용(`applyWidgetAnswers`)은 트랜잭션으로 묶었지만, 적용이 실패해도 네이티브는 답을 이미 지웠다.
- 할 일: `peekAnswers`(지우지 않고 읽기)와, 적용이 성공한 뒤 부르는 `ackAnswers(count)`(앞에서 count 개만 지움)로 나눈다.

**N5: 앱이 열린 채 미디어 알림을 누르면 화면이 안 바뀜 (추정)**
- 위치: `MainActivity.java` `onNewIntent`, `src/App.tsx` 의 위젯 화면 effect(`takeWidgetScreen`).
- 지금: `onNewIntent` 는 화면 이름만 적어 두고, JS 는 처음 그릴 때와 `visibilitychange` 에서만 읽는다. 알림 창을 내렸다 올릴 때 visibilitychange 가 오지 않으면, 누른 효과가 없다가 다음에 앱으로 돌아올 때 갑자기 화면이 바뀐다.
- 할 일: 폰에서 먼저 재현한다. 재현되면 `onNewIntent` 에서 WidgetBridge 로 `notifyListeners("screen", …)` 를 보내고 App 에서 같은 처리를 붙이거나, `@capacitor/app` 의 `resume` 에서도 `takeWidgetScreen` 을 부른다.

**N6: 다른 앱이 화면 명령을 보낼 수 있음**
- 위치: `MainActivity.java` 의 `duo_screen` extra 처리, manifest 의 exported launcher activity.
- 지금: 설치된 아무 앱이나 `duo_screen=listen-auto` 나 `radio:<id>` 를 넣어 이 앱을 열고 재생을 시킬 수 있다.
- 할 일: 값을 허용 목록으로 거른다. 재생을 시작하는 값(`listen-auto`, `radio:`)은, 앱이 만든 PendingIntent 에만 넣는 토큰(설치할 때 만들어 SharedPreferences 에 둔 무작위 값)이 맞을 때만 받는다.

### 학습 로직

**L6: 되돌리기·「저장하지 않고 나가기」가 되돌리지 못하는 것**
- 위치: `src/features/study/Study.tsx` `undoLast`·`exitDiscarding`·`pendingRef`, `src/srs/session.ts` `takeSnapshot`/`restoreSnapshot`(main 657~673행), `src/srs/streak.ts` `unrecordAnswer`/`unrecordSession`(50~56, 71~78행).
- 지금: 스냅샷에는 그 단어의 words/cards/logs 만 들어 있다. 실험실 KV(`recordBet`, `clearBetMiss`, `afterAnswerStreak`)와 `pendingRef` 는 되돌리지 않는다. 자정을 넘긴 판은 unrecord 가 새 날에서 빼고(0 에서 멈춤), `markTodayDone` 도 새 날을 찍는다. (답을 쓰는 중에 누르면 무시되던 것은 고쳤다.)
- 할 일: 답마다 그 답의 `dayKey` 를 기록해 두고, 되돌릴 때 그날에서 뺀다. 실험실 KV 는 답하기 전 값을 스냅샷에 같이 담는다. `pendingRef` 도 되돌린다.
- 확인: takeSnapshot/restoreSnapshot 테스트를 만든다(지금 없음). 23:59 에 시작해 00:01 에 되돌리는 경우를 넣는다.

**L7: 기간 되돌리기가 그 전에 「알아요」 한 결정까지 되돌림**
- 위치: `src/srs/reset.ts` (main 50~54행의 단어 되돌리기, 82~85행의 `replayCard`).
- 지금: 거르기와 「알아요」는 logs 를 남기지 않는다. 12/1 에 「알아요」 하고 12/10 확인에서 틀린 단어는 introducedAt 이 12/10 이라, 12/10 만 되돌려도 12/1 결정과 거르기 표시까지 사라진다. 확인을 기간 안에서 맞혔으면 `replayCard` 가 지금 기한의 새 카드를 만들고, `decision.check`·`grad`·`pausedAt` 은 그대로 남는다.
- 할 일: `decision.at`/`screened.at` 이 기간 안일 때만 새 단어로 되돌린다. 아니면 `status: 'known'` 으로 되살리고, 기간 안의 `check`·`recheck` 를 지우고, 카드를 확인 전 상태(확인 날짜가 due)로 돌린다. `graduateCard` 로 바뀐 것도 되돌린다.
- 확인: `src/srs/reset.db.test.ts` 에 위의 두 경우를 더한다.

### 화면·통계 (작은 것)

**T12: 통계 수준별 칸의 합이 맞지 않음**
- 위치: `src/features/stats/insights.ts` 의 수준별 줄.
- 지금: decision 이 known 인데 status 가 learning(확인에서 틀림)인 단어가 learned·knewBefore·untouched 어디에도 들어가지 않아, 칸의 합이 total 보다 작다. `likelyKnown` 은 거르기에서 「모름」한 new 단어에도 재기 비율을 곱한다.
- 할 일: 확인에서 틀린 단어를 learned(배우는 중) 칸에 넣고, `likelyKnown` 에서 거르기 「모름」 단어를 뺀다.

**X4: 듣기 자동 재생 표시가 남음**
- 위치: `src/App.tsx` `listenAuto`·`soundStart`.
- 지금: 위젯으로 들어올 때는 지우도록 고쳤다. 하지만 위젯이 아닌 길로 듣기나 소리 연습을 나가면 여전히 남아서, 나중에 듣기 모드를 열 때 저절로 재생되거나 예전 짝으로 시작할 수 있다.
- 할 일: `setScreen` 을 감싼 함수를 만들어 화면이 바뀔 때마다 두 값을 지우고(목표 화면이 listen/sound 이고 그 값을 일부러 넘길 때만 남긴다), 자식에게는 그 함수를 `go` 로 넘긴다.

**A1·U5·U15: 접근성에서 남은 것**
- `src/features/reading/ReadingScreen.tsx`: 문장 `<p role="button">` 안에 낱말 `role="button"` 이 겹쳐 있어 화면 읽기가 하나로 합쳐 읽는다. 낱말을 문장 버튼 밖으로 빼거나, 문장 누르기를 별도 단추로 바꾼다.
- `src/features/listen/ListenScreen.tsx`: 빈칸 퀴즈 중에 잠긴 「예문 읽기」 옆에 이유를 한 줄 보여 준다(「빈칸 퀴즈에 예문이 들어 있어요」). 같은 파일 main 432행의 `role="tablist"` 는 tabpanel 과 화살표 키 처리가 없으니 `aria-pressed` 단추로 바꾼다.

### 고치지 않는 것

- **T9** (`src/srs/scoreLevel.ts` `fastVerdict`): 거를 단어가 21~29개 남은 수준은 하나만 틀려도 통과하지 못한다. 테스트(`src/features/check/yesno.test.ts` 21행)와 결과 안내 문구가 이 동작을 정해 두었으므로 그대로 둔다.

## 검증 방법

1. 의존성: `pnpm install --frozen-lockfile`.
2. 테스트: `pnpm test` 는 먼저 `scripts/build-words.mjs` 가 Oxford PDF 를 받아 `src/data/oxford.generated.json` 을 만든다. Duet 클라우드에서는 Oxford 사이트가 막혀 있어서, 단어 DB(`data/lexicon/words.jsonl`)로 임시 목록을 만들어 돌렸다(수준은 진짜 Oxford 수준이 아니다). 그 결과 414개 중 411개가 통과했고, 실패한 3개는 `main` 에서도 같은 조건에서 똑같이 실패한다:
   - `src/lib/wordForms.test.ts` 「앱 단어 전체의 꼴 표 지문이 옮기기 전(round.ts 안쪽 함수)과 같다」
   - `src/features/compose/practice.test.ts` 「빠진 관사는 그 뒤 낱말(꾸미는 말이 끼면 명사까지)을 누르면 맞다」
   - `src/features/compose/practice.test.ts` 「채점: 못 짚고 고치면 near, 관사 자리에 the 를 고르면 soft, 틀리게 고치면 miss」

   진짜 Oxford 목록으로 빌드하면 모두 통과해야 한다. 통과하지 않으면 `git worktree add ../duo-main origin/main` 으로 main 을 같은 조건에서 돌려 보고 이 브랜치의 변경과 견준다.
3. 타입 검사: `pnpm typecheck` (`tsc -b`).
4. 안드로이드 빌드: Duet 은 SDK 가 없어서 Java 는 `javac` 구문 검사만 했다. 이 브랜치에서 바뀐 Java 파일은 `WidgetData.java`, `DuoWidgetWord.java`, `DuoWidgetListen.java`, `DuoWidgetStreakArt.java`, `RadioService.java` 다. `npx cap sync android` 뒤에 Android Studio 나 `./gradlew assembleDebug` 로 빌드한다. CI(`android.yml`)는 `main`·`feat/android-*` 푸시에서만 돈다.
5. 폰(S25 Ultra)에서 볼 것:
   - 단어 넣기, 오답 다시 풀기, 학습의 첫 철자·듣기 카드에서 키보드가 바로 뜨는지 (U1)
   - 설정 → 학습 기록 백업의 자동 백업 목록이 최신순이고, 직전 백업에 시각이 보이는지 (B1·B2)
   - 알림을 켠 채 홈을 여러 번 열어도 「알람 및 리마인더」 설정 화면이 뜨지 않는지 (N1)
   - 자정이 지난 뒤 홈 위젯이 0% 와 「앱을 열면 오늘 할 일이 보여요」를 보여 주는지 (N2)
   - 단어 위젯 「알았어/몰랐어」를 빠르게 두 번 눌러도 한 단어만 넘어가는지 (N4)
   - 어휘량 재기 중 앱을 내렸다가 위젯 「학습 시작」으로 들어오면 먼저 묻는지 (X3)
   - 비행기 모드에서 설정의 「업데이트 확인」이 「확인하지 못했어요」를 보여 주는지 (X5)
   - 학습 화면의 문제 모양 칩과 작은 듣기 단추가 손가락으로 잘 눌리는지, 메뉴가 뒤로 키로 닫히는지 (U3·U4)

## 끝낸 것

(이어받은 세션이 고친 항목을 여기에 `ID 커밋해시` 로 적는다.)
