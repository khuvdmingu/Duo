# Q19 내 기록으로 FSRS 가중치 맞추기 — 할 일 계획 (12/24 QA 리서치에서)

근거와 출처는 `docs/duet-review/2026-12-24-qa.md` 「리서치 1」. 이 파일은 다음 세션이 그대로 따라 할 순서다. 패키지 설치가 필요하므로 **mg 의 yes 를 받은 뒤** 시작한다.

## 지금

- `src/srs/scheduler.ts` `make()` 는 `DefaultScheduler({ desiredRetention, enableFuzz, enableShortTerm: true, learningSteps: ['1m','10m'], relearningSteps: ['10m'], maximumInterval })` — `weights` 를 안 넣어 FSRS-7 기본 가중치.
- 답 기록은 `db.logs` (`LogRow`, `src/data/types.ts:181`). 쓰는 곳은 `src/srs/session.ts:652` 한 군데. 판 끝 「한 번 더」(practice)와 졸업(graduateCard)은 기록을 남기지 않는다.

## 순서

1. **설치 (yes 받은 뒤)**: `pnpm add @open-spaced-repetition/binding` (MIT, 0.6.3). 브라우저는 `binding-wasm32-wasip1` (압축 전 약 1.6MB). 앱 첫 화면 번들에 넣지 말고 설정에서 누를 때 `import()` 로 늦게 부른다.
2. **Worker**: `src/srs/optimizer.worker.ts` 에서 binding 을 부르고 결과만 돌려준다 (문서: 쓰는 줄기를 막으므로 Worker 에서). 한 줄기 빌드는 COOP/COEP 헤더가 필요 없다.
3. **항목 만들기** (`src/srs/fsrsItems.ts`, 순수 함수 + 테스트):
   - `db.logs` 를 `cardId` 별로 `at` 순으로 모은다.
   - 뺄 것: `fmt === 'confuse'`(헷갈리는 철자 연습, 카드 복습이 아님), `hint`(힌트 보고 답함, 기억률을 부풀림), 카드의 첫 기록이 「알아요」 확인(`fmt === 'check'`)인 것은 넣되 그 앞의 소개는 없으므로 첫 복습으로 본다.
   - `capped` (첫 답 「바로 앎」을 낮춰 넣음)는 rating 이 낮춘 값이다. 원래 값이 없으므로 그대로 쓴다고 적어 둔다.
   - 카드마다 누적 항목: n 번째 항목 = 앞 n 개 복습 (rating, 앞 복습과의 간격). FSRS-7 은 소수 날(fractionalDays)을 쓴다. 정확한 자료형(`FSRSItem`/`FSRSReview`, 간격 단위)은 설치한 판의 타입 정의로 확인한다 — **이 계획을 쓸 때 API 를 코드로 확인하지 못했다**.
   - 뜻·다른 뜻 카드와 철자·듣기 카드는 따로 맞춘다 (목표 기억률이 0.9 / 0.8 로 다르고 꼴이 달라 어렵기가 다르다 — 출처 없는 판단이니 둘 다 맞춰 보고 견준다).
4. **맞추고 견주기**: `computeParameters(items, { enableShortTerm: true, modelVersion: 'FSRS-7' })` → 가중치 34개. `evaluateWithTimeSeriesSplits` 로 기본 가중치와 새 가중치의 logLoss·RMSE 를 견주고 **새 것이 낮을 때만** KV `fsrsWeights` 에 `{ at, n, logLoss, weights }` 로 저장.
5. **쓰기**: `make()` 가 KV 가중치를 받아 `DefaultScheduler({ ..., weights })`. 가중치가 바뀌면 이미 잡힌 복습일은 그대로 두고 다음 답부터 새 가중치 (전부 다시 잡지 않는다 — 하루 복습 수가 한꺼번에 바뀌지 않게).
6. **화면**: 설정 「학습 알고리즘」 근처에 「내 기록으로 맞추기」 단추. 복습 수가 적으면(Anki 건강 검사 기준 「수백 번」 아래) 「아직 기록이 적어요」로 막는다. 맞춘 날짜, 쓴 복습 수, 좋아진 정도를 한 줄로. 한 달에 한 번 다시 맞추기를 권한다 (Anki 권고).
7. **테스트**: `fsrsItems` 순수 함수 테스트, 가중치 저장·읽기 db 테스트, 맞춘 가중치로 forecast 모의 실험이 도는지.

## 하지 않을 것

- 학습 단계(1m·10m, 10m)는 그대로. 기록이 충분해지면 `computeOptimalSteps` 결과를 mg 에게 보여 주고 정한다.
- 기본 가중치로 되돌리는 단추는 둔다.
