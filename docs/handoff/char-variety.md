# 캐릭터 변형 · 몸짓 · 입체 모습 (12/12, 작업 중)

브랜치 `feat/char-variety` (main b6b183c1 에서), 워크트리 `work/Duo-char`. main 합치기 · APK · changelog 는 통합 세션 몫.
**아직 중간 저장이다 — `tsc` · vitest 를 안 돌렸고 앱 화면에도 안 붙였다.**

## 된 것 (그림 코드만)

- `src/components/clawd.ts`: 층(z) · 입체 옆면(`pose.depth`) · 직각 재주넘기(`rot`) · 땅속으로 쏙(`sink`) · 모자 따라오기(`hatDy`) · 착지 먼지(`dust`) · 숨(`breath`) · 무늬(`skin`)
- `src/components/clawdLooks.ts`(새): 색과 무늬 19가지, 새 눈 5가지(윙크 · 하트 · 반짝 · 뱅글 · 졸림), 새 옷 21가지
- `src/components/clawdMoves.ts`(새): 새 몸짓 46가지 + 소품 39가지 (ClaudeDesk 에서 못 옮긴 4가지 포함)
- 시안 뽑기: `node scripts/char-sheet.mjs <폴더> [판]` → `python scripts/char-sheet.py <폴더>` (node 24, PNG + 움직이는 WebP)
  결과는 `work/duo-assets/char-2026-12-12/` (c3d · outfits · skins · eyes · movesA · movesB)

## 눈으로 본 것

- 입체(c3d) · 옷(outfits) · 색(skins) 판은 봤다. 새 몸짓 판(movesA · movesB)과 눈 판(eyes)은 뽑기만 하고 아직 검수 전.

## 남은 것

1. movesA · movesB · eyes 검수하고 어색한 칸 고치기 (입체 옆면 색 0.86 → 0.83 쯤으로 조금 더 진하게 볼 것)
2. 화분이: 나무 종류 · 화분 모양 · 장식 · 새 표정 · 새 몸짓 · 입체 — 설계만 했고 코드는 없음 (`plantMore.ts` 예정, char-sheet.mjs 는 `PM.plantSheets` 를 기다림)
3. 앱 연결: `types.ts` 설정 칸(clawdSkin · 입체 켜기 · 새 옷) · `looks.ts` · `SettingsScreen` 칩 · `KiwiStage`(depth · skin 넘기기, `CLAWD_POOLS` 에 새 몸짓) · `dev/chars.ts`
4. `tsc -b` · vitest (`clawd.test.ts` 는 옷 전부를 돌므로 새 모자가 물음표 · 전구와 안 닿는지 확인)
5. 안드로이드 위젯(`scripts/widget-clawd.py`)은 따로 그리므로 안 따라온다

## 픽셀 모션 조사 (12/12)

설치할 만한 스킬은 그림 생성 · Aseprite 용이라 코드 그림엔 안 맞았다. 원리만 가져와 `clawdMoves.ts` 머리말의 네 가지로 넣었다
(고르지 않은 박자와 멈춤 · 움츠림과 착지 눌림 · 지나쳤다 돌아오기 · 12fps 로 끊기). 읽은 곳: sprite-ai.art 애니메이션 원칙 글,
LottieFiles motion-design-skill(MIT), 서브픽셀 애니메이션 글(Bradley Oberg). 스킬은 아무것도 설치하지 않았다.
