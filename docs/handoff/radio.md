# 인계 메모 — 라디오 (AI 팟캐스트) 모듈 (feat/radio · feat/android-radio)

> 12/25 에 목록이 「서가」로 바뀌고 나갈 때 묻는 창이 없어졌어요. 화면 구조와 이어 틀기, 찾기는 `radio-shelf.md` 를 보세요. 아래는 처음 만들 때의 기록이에요.

## 한 줄

Gemini Notebook(NotebookLM) 오디오 오버뷰로 만든 팟캐스트 회차를 앱에서 듣는 「라디오」를 만들었어요. 회차 고르기(카테고리·진행 언어), 플레이어(15초 뒤로·30초 앞으로·빠르기 여섯 단계·스크립트 따라 읽기), 이어 듣기(나갈 때 묻기 · 홈과 라디오 맨 위 카드), 화면을 꺼도 도는 재생 서비스, 라디오 위젯까지예요.

## 브랜치 · 합치는 법

| 브랜치 | 내용 | 워크트리 |
|---|---|---|
| `feat/radio` | 웹 쪽 전부 (화면·데이터·재생 엔진, 회차 자료) | `work/Duo-radio` |
| `feat/android-radio` | `feat/radio` + 안드로이드(재생 서비스·플러그인·위젯). CI 컴파일 확인용 | `work/Duo-radio-android` |

- **합칠 때는 `feat/android-radio` 하나만 합치면 돼요** (`feat/radio` 가 다 들어 있음). 둘 다 main d2f4d4035 에서 땄어요.
- `feat/radio` 만 합쳐도 앱은 돌아요: 재생 서비스가 없는 APK 면 웹 `<audio>` 로 틀어요(화면이 켜져 있을 때만 확실).
- changelog · APK · main 은 건드리지 않았어요 (통합 세션 몫).
- 겹치는 파일: `src/App.tsx`(위젯 화면 이름 두 줄 · `case 'radio'`), `src/features/home/Home.tsx`(import 한 줄 · 카드 두 자리 · Screen 에 `'radio'`), 안드로이드 `AndroidManifest.xml`·`MainActivity.java`·`strings.xml` 에 몇 줄. 나머지는 모두 새 파일.

## 통합 때 할 일

1. **음성 올리기 (꼭)**: 음성은 저장소·APK 에 넣지 않고 GitHub Releases 의 `radio` 태그에 올려요. 앱은 `https://github.com/khuvdmingu/Duo/releases/download/radio/<id>.ogg` 에서 받거나 바로 틀어요 (`src/features/radio/episodes.ts` 의 `DEFAULT_AUDIO_BASE`, `episodes.json` 의 `audioBase` 로 바꿀 수 있음).
   - 올릴 파일: `work/duo-assets/podcast-test/radio-pack/*.ogg` 5개 (opus 48kbps 모노, 합계 약 41MB — 원본 m4a 84MB 의 절반)
   - **「최신 릴리스」로 만들지 마세요.** 폰이 받는 `releases/latest/download/duo.apk` 가 이 릴리스를 가리키면 APK 주소가 깨져요.
     - gh 가 있으면: `gh release create radio ../duo-assets/podcast-test/radio-pack/*.ogg --title "라디오 음성" --notes "AI 팟캐스트 회차 음성 (앱이 받아 감)" --latest=false`
     - 웹에서: Releases → Draft a new release → 태그 `radio` 새로 → 파일 5개 끌어 놓기 → 「Set as the latest release」 끄고 → Publish
   - 다음 회차부터: `gh release upload radio <새 ogg> --clobber` (태그는 그대로)
  - **12/13 통합 때 실제로 한 길 (이 PC 에 gh 없음)**: `radio-audio` 브랜치(main 과 이력 따로)의 `audio/` 에 ogg 를 더해 push → `.github/workflows/radio-release.yml` 이 `radio` 태그에 올림(없으면 `--latest=false` 로 만들고, 있으면 `--clobber`). 첫 5편 올라감, 최신 릴리스는 APK 그대로
2. 합친 뒤 `tsc -b` 한 번, 그리고 아래 「폰에서 볼 것」.
3. changelog 에 넣을 줄 예: 「📻 라디오: 출퇴근길에 듣는 AI 팟캐스트 (단어와 어원 · 접두사·접미사 · 발음) — 회차 고르기, 스크립트 보며 듣기, 빠르기, 화면 꺼도 재생, 이어 듣기, 라디오 위젯」

## 무엇을 · 어디에

| 파일 | 하는 일 |
|---|---|
| `src/features/radio/episodes.ts` (새) | 회차 형식, `public/radio/episodes.json` 읽기(부모 세션 초안 형식 `{id, emoji}`·폴더 붙은 경로도 받음), 카테고리(📖 단어와 어원 · 🧩 접두사·접미사 · 🗣️ 발음 + episodes.json 으로 더하기), 중요도 순 정렬, 스크립트 읽기·지금 줄 찾기, 목표 단어 강조 패턴 |
| `src/features/radio/radioStore.ts` (새) | 들은 자리 KV `radioPos` {pos, dur, heard, at, done}(5초마다·멈출 때 바로), 이어 들을 회차 고르기(20초 넘게 듣다 멈춘 것 중 최근), 홈·위젯 → 라디오 열 때 바로 틀 회차, 고르기·빠르기·보기 기억 KV `radioPrefs` |
| `src/features/radio/radioFiles.ts` (새) | 회차 음성 받아 두기(안드로이드, `Filesystem.downloadFile` → 앱 데이터 `radio/`), 받은 목록 KV `radioFiles`, 지우기 |
| `src/features/radio/radioPlayer.ts` (새) | 재생 엔진(화면과 따로 산다). 웹 `<audio>` + Media Session(브라우저 잠금 화면), 재생 서비스가 있는 앱이면 `RadioPlayer` 플러그인. 트는 동안 앱 배경음악 끄기·듣기 모드 멈춤, 위젯 자료 넘기기 |
| `src/features/radio/RadioScreen.tsx` (새) | 목록 · 플레이어(표지 ↔ 스크립트) · 나갈 때 묻기 |
| `src/features/radio/RadioParts.tsx` · `RadioHomeCard.tsx` · `radio.css` (새) | 썸네일·태그·「이어서 듣기」 카드, 홈 두 자리, 시크바 |
| `scripts/radio-import.mjs` (새) | `work/duo-assets/podcast-test/app-data` → `public/radio/`(episodes.json · thumbs/*.webp · scripts/*.json), 음성은 `radio-pack/<id>.ogg` 로 줄이고 크기 적기 |
| `public/radio/` (새) | 회차 5편 정보 · 썸네일 5장(7~27KB) · 스크립트 5편(Whisper, 35~46KB) — 앱에 들어감 |
| `RadioService.java` (새, android) | 회차 한 편을 MediaPlayer 로. 빠르기(PlaybackParams), 오디오 포커스(전화면 멈췄다 이어 틀기), 이어폰 빼면 멈춤, MediaSession 위치 막대 + 사용자 동작 15초 뒤로·30초 앞으로(안드로이드 13 이상 잠금 화면), 들은 자리 5초마다 prefs `duo_radio`, 10분 멈추면 끝, 듣기 모드가 읽으면 멈춤 |
| `RadioPlayerPlugin.java` (새) | load · play · pause · seek · speed · stop · state · widget, 트는 동안 1초마다 `state` 이벤트 |
| `DuoWidgetRadio.java` · `widget_radio.xml` · `widget_radio_info.xml` (새) | 라디오 위젯 4x1: 썸네일(APK 안 `public/radio/thumbs`) · 「이어서 듣기 · 카테고리」 · 제목 · 들은 정도 막대 · 시간 · ▶. 바탕 = 그 회차 플레이어 열기(`radio-open:<id>`), ▶ = 앱을 열지 않고 재생 서비스가 그 자리부터 |

화면 이름(위젯·알림 → 앱): `radio`(목록), `radio:<id>`(그 회차 바로 틀기), `radio-open:<id>`(그 회차 플레이어만 열기).

새 KV 키: `radioPos`, `radioPrefs`, `radioFiles` (백업에 그대로 같이 들어감). 안드로이드 prefs `duo_radio`: `widget`(앱이 넘긴 이어 들을 회차), `last`(서비스가 마지막으로 튼 자리), `speed`.

## 회차 노트 · 목차 · 인덱스 (12/13 밤, feat/android-radio-notes)

- 스크립트 파일(`public/radio/scripts/<id>.json`)에 `chapters`[{start, title}] 7~8개 · `keyPoints` 5줄 · `index`[{term, ko?, times[]}] 가 더해짐 (부모 세션이 만듦, `radio-import.mjs` 가 같이 가져옴)
- 플레이어 아래(엄지 자리)에 보기 탭 **표지 · 목차 · 스크립트 · 단어** (자료가 있는 것만). 표지엔 핵심 요약(목표 단어 색), 목차는 장마다 번호 · 시작 시각 · 길이 · 지금 듣는 장 강조와 진행 막대, 단어는 뜻 + 나오는 시각 칩(지금 그 대목이면 칠함)
- 시크바에 장 구분 금, 시각 줄 가운데 「지금 장 n/8 제목」(누르면 목차)
- **재생 중 이동**: 스크립트 줄 · 장 · 단어 시각 · 시크바 모두 트는 중에도 바로 옮기고 계속 튼다. 웹은 `currentTime`, 안드로이드는 서비스로 바로 `seekTo` — 서비스가 옮기기를 끝낼 때까지 목표 자리를 내보내고(`seekingTo`), 웹도 옮긴 뒤 2초는 옛 자리 신호를 무시(`seekGuard`)해 화면이 되돌아가지 않게
- 폰에서 볼 것: 재생 중 장·단어 시각을 눌러 바로 그 자리 소리가 나는지(안드로이드 MediaPlayer), 잠금 화면 위치 막대가 따라오는지

## 위젯 단추 (12/13 밤 2차, feat/android-radio-widget)

- 사용자 요청: ⏯ 재생/일시정지(상태대로 그림) · ⏪ 15초 뒤로 · ⏩ 30초 앞으로 · ⏹ 정지(자리 저장하고 멈춤) · ⏭ 다음 회차(같은 카테고리 다음 차례, 없으면 다음 회차)
- 단추는 오른쪽에 모으고 ⏯ 가 맨 오른쪽. 크기별: 한 줄(`widget_radio`, 4x1·2x1) / 두 줄(`widget_radio_m`, 높이 110dp 이상 — 위 정보, 아래 단추). 폭이 좁으면 정지 → 다음 → 15·30 순으로 숨기고 ⏯ 는 늘. 정지는 서비스가 돌 때만 보임
- 앱이 꺼져 있어도: ⏯ · ⏭ · ⏹ 는 `RadioService` 로 바로(⏭ 는 APK 안 `public/radio/episodes.json` 에서 다음 회차를 골라, `files/radio/` 에 다 받은 파일이 있으면 그걸로 · 없으면 Releases 주소), ⏪ ⏩ 는 위젯이 받아 서비스가 있으면 넘기고 없으면 저장된 자리만 옮김(알림이 안 깜빡이게)
- 상태 맞추기: 서비스가 잠금 화면 상태를 바꿀 때마다 위젯도 다시 그림(⏯ 그림 · 자리 · 「▶ 듣는 중 / 멈춤 / 이어서 듣기」)
- 회차마다 들은 자리: 서비스 prefs `posMap`(최근 30회차) → `RadioPlayer.state()` 의 `recent` → 앱이 열리면 KV 에 합침(앱 쪽이 더 최근이면 그대로). 앱이 열려 있을 때 위젯 ⏭ 로 회차가 바뀌면 플레이어도 그 회차로
- 폰에서 볼 것: 4x1 · 2x1 · 4x2 로 늘리고 줄이며 단추가 숨는 순서, 앱을 끈 채 ⏭(다음 회차가 바로 나오는지) · ⏪ ⏩(서비스 없이 자리만) · ⏹(알림이 사라지고 자리가 남는지), 잠금 화면에서 멈춘 뒤 위젯 ⏯ 그림이 맞는지

## 회차 2차 14편 (12/13 밤, feat/radio-episodes-2)

- 「Duo 라디오 회차 만들기」 세션이 만든 14편: w001~w005(단어) · a-re · a-tion · a-ment · a-ity(접사) · p-fv · p-th · p-stress(발음) · t-fib · t-rac(문제 유형). 모두 19편, 차례는 episodes.json 의 priority(새 편성표)
- 새 카테고리 `test`(🎯 문제 유형) — 앱 기본 목록에도 넣음
- 새 14편은 썸네일이 아직 없어(코덱스 그림 한도) 카테고리 색 그라데이션 + 아이콘으로 보임. 썸네일이 오면 `node scripts/radio-import.mjs` 다시 → `public/radio/thumbs` 커밋
- episodes.json 의 notebookId · account 는 앱에 안 넣음 (원본 app-data 에만)
- 음성 14편(opus 48kbps, 약 110MB)은 `work/duo-assets/podcast-test/radio-pack/` 에 있음 — **Releases 에 올린 뒤에 합쳐야** 새 회차가 폰에서 재생됨

## 받아서 틀기 · 받은 음성 정리 (12/15, feat/android-radio-fetch)

- 12/14 폰: 「재생 중 이동이 안 돼요」「다운로드도 안 돼요」 → 통합 세션이 main 에서 받기 폴더(mkdir) · 앱이 먼저 받고 그 파일로 틀기를 고침(147ee3a69). 이 브랜치는 남은 두 가지
- ① 앱 없이 서비스만 도는 길(위젯 ▶ · ⏭ 로 안 받은 회차): `RadioService` 도 인터넷 주소를 받으면 먼저 `files/radio/<이름>.part` 로 받아 크기 확인(Content-Length · episodes.json bytes) 뒤 이름을 바꾸고 그 파일로 튼다(MediaPlayer 는 HTTP ogg/opus 에서 자리 이동을 못 함). Releases 넘김 주소는 직접 따라감. 받는 동안 알림 · 위젯에 「음성을 받는 중 n%」, 앱엔 state.fetch. 받는 중 ▶ · 이동은 다 받은 뒤 그 자리부터, 회차를 바꾸거나 끝내면 받던 것을 끊음(loadGen). 실패하면 예전처럼 인터넷으로
- 앱(radioFiles.ts)은 서비스가 받은 파일도 크기가 맞으면 알아보고 목록에 넣음(adopt)
- ② 받은 음성 정리: 최근 8편(KEEP_FILES)만 남김 — 받기를 마칠 때마다 다 들은 것 → 오래 안 튼 것부터 지움(pruneFiles, 지금 회차는 안 지움). 목록 맨 아래 「폰에 받아 둔 음성 N편 · 크기 · 모두 지우기」(두 번 눌러야, 받다 남은 .part 도)
- ③(재생기를 ExoPlayer 로, 또는 m4a) 는 안 함 — 받아서 트는 것으로 이동이 되면 필요 없음
- 폰에서 볼 것: 앱을 끈 채 위젯 ⏭ 로 안 받은 회차 → 알림 「받는 중 %」 → 다 받고 재생 → 15초 · 30초 · 잠금 화면 막대 이동, 앱을 열면 그 회차가 「받아 뒀어요」, 9편째를 받으면 가장 오래된 것이 지워지는지, 모두 지우기

## 화면 규칙대로 한 것

- 다크, 상자 없이: 회차 카드는 테두리 없는 줄, 「이어서 듣기」는 색이 배경으로 번지는 띠. 홈의 라디오 입구만 옆 지문 카드와 같은 모양
- 오른손: 카테고리·진행 언어 고르기, 「이어 듣기」 큰 단추, 재생 단추가 모두 아래쪽, 재생 ▶ 는 오른쪽 아래 끝(64px). 15초 뒤로·30초 앞으로 56px
- 글은 해요체, 제목·요약·스크립트 왼쪽 정렬, 간격 4px 단위
- 영어 진행 회차는 「영어 진행 · 어려움」 주황 태그, 고르기 칩도 주황

## 확인한 것

- `tsc -b` 통과 (커밋마다). 배포용 빌드 통과
- 화면 (이 워크트리를 배포용으로 따로 빌드해 5227 에서, 384×832 다크, 음성은 radio-pack 을 같은 서버로):
  홈 라디오 입구 → 목록(썸네일·제목·요약·길이·진행 언어·새 회차) → 카드 누르면 바로 재생 → 빠르기 1.25× · 30초 앞으로 → 스크립트 보기(지금 줄 강조·가운데로 따라감) → 줄 누르면 그 자리(4:27)로, 「convicted」 색 강조 → 뒤로 → 「여기까지 듣고 나중에 이어 들을까요?」 → 이어 듣기로 저장 → 목록 맨 위 「이어서 듣기 4:43 / 26:04 · 21분 남음」·카드 「18% 들음」 → 홈 맨 위 「라디오 이어서 듣기」 → 누르면 4:47 부터 바로(스크립트 보기 기억) → 처음부터 다시 → 이어 듣기 카드 사라짐
  카테고리 「발음」 2편, 「발음 + 영어 진행」 빈 화면 글, 영어 진행 회차 스크립트
- 화면 확인 중 고친 것: 빠르기 칸 「×」 줄바꿈, 목록으로 돌아올 때 스크롤, 이어서 듣기로 열 때 스크립트가 지금 줄로 바로 안 가던 것, 이어 들을 회차가 있으면 홈에서 라디오 목록으로 갈 길이 없던 것
- 안드로이드: `feat/android-radio` CI(Android APK) 통과 — run 49098991534, 2718d1ceb 에서 `pnpm build` · `cap sync` · 서명한 `assembleRelease` 까지 성공 (Releases 올리기는 브랜치라 건너뜀). 그 뒤 커밋(스크립트 5편 · 홈 입구 · 이 메모)도 같은 브랜치에 맞춰 push 했어요

## 폰에서 볼 것 (확인 못 한 것)

로컬에 JDK·Android SDK 가 없어 안드로이드는 컴파일만 봤어요.

1. 음성 올린 뒤: 회차 누르면 인터넷으로 바로 재생되나 (Releases 주소는 다른 곳으로 넘겨 주는데, MediaPlayer 가 따라가는지)
2. 「받기」 9MB → 받는 중 % → 「받아 뒀어요」, 비행기 모드에서 재생
3. 화면 끄고 10분 넘게 재생, 잠금 화면에 썸네일·제목·위치 막대, ⏪15 · ⏯ · ⏩30, 위치 막대 끌기
4. 이어폰 빼면 멈춤, 전화 오면 멈췄다가 끊으면 이어서, 블루투스 이어폰 단추
5. 빠르기 0.75~1.5 (목소리 높이 그대로인지), 멈춘 채 빠르기를 바꿔도 저절로 재생되지 않는지
6. 앱을 내렸다가 다시 열면 플레이어가 지금 자리로 맞는지, 앱을 지웠다 켜도(최근 앱에서 밀기) 들은 자리가 남는지
7. 위젯: 홈 화면에 「라디오」 4x1 놓기 → 썸네일·제목·막대 → ▶ 누르면 앱이 안 열리고 바로 재생, 다시 누르면 멈춤 → 바탕 누르면 그 회차 플레이어
8. 듣기 모드(단어 읽기)를 틀다가 라디오를 틀면 듣기 모드가 멈추는지, 그 반대
9. 스크립트 화면에서 손가락으로 굴리면 따라가기가 멈추고 「↓ 지금 읽는 줄로」가 뜨는지

## 남은 것 (v2 후보)

- 위젯 크기별 모양(2x2 썸네일 크게 등), 위젯에서 15초 뒤로·30초 앞으로
- 회차 「모두 받기」·와이파이에서만 받기, 다 들은 회차 음성 자동 지우기
- 회차 끝나면 다음 회차 이어 틀기(설정)
- 스크립트 화자 구분(지금은 Whisper 받아쓰기라 화자 없음), 줄마다 영어 문장만 골라 「따라 말하기」
- 이번 회차 단어를 「외울 단어」로 넣기 (표지의 단어 목록에서)
- 웹(PWA)은 받아 두기 없이 인터넷으로만

## 「귀 훈련」 모드와 이을 자리 (다른 세션이 구상 중)

- 발음 회차(`category: "pron"`)의 `words` 는 **짝 순서**로 들어 있어요: ep003-ko 는 right/light · road/load · rice/lice … (두 개씩). 귀 훈련의 소리 짝 문제를 이 목록에서 바로 만들 수 있어요.
- ep004-ko(연음 6가지)는 `words` 가 비어 있어요 — 연음 규칙 이름·예문을 episodes.json 에 `drills` 같은 칸으로 더하면 귀 훈련이 읽을 수 있어요.
- 이어 주는 길: 귀 훈련 화면에서 「이 소리 짝은 라디오에서 설명해요」 → `setRadioStart('ep003-ko', true)` + 화면 `'radio'` (또는 위젯과 같은 `radio:ep003-ko`). 반대로 라디오 표지에 「귀 훈련으로 연습」 단추를 붙이면 됨 (`Cover` 컴포넌트, 발음 회차일 때만).
- 회차의 특정 자리로: `openEpisode(ep, { at: 초, autoplay: true })` — 스크립트 `segments` 의 start 를 쓰면 「그 짝을 설명하는 대목」으로 바로 갈 수 있어요.

## 새 회차 넣는 법

1. 부모 세션처럼 `work/duo-assets/podcast-test/app-data/` 에 m4a · 썸네일 webp · Whisper 스크립트 json · episodes.json 을 채운다
   - `words` = 스크립트에 실제 나온 단어(색 강조), `plannedWords` = 소스에 넣은 단어(표지 단어 목록 · 스크립트 위 「이 회차 단어」 칩). 발음 회차는 짝 단어 일부가 스크립트에 한글 표기(라이트·로드)로만 남아서 칩으로 따로 보여 줘요
   - 스크립트 줄의 `lang: 'en'`(한국어 회차에서 영어로 다시 받아쓴 줄)은 남기고 영어 글꼴로, `ko_text` 는 뺌
2. 워크트리에서 `node scripts/radio-import.mjs` → `public/radio/` 가 바뀌고 `radio-pack/<id>.ogg` 가 생김 (이미 있으면 건너뜀)
3. `public/radio` 커밋, ogg 는 `radio-audio` 브랜치 `audio/` 에 더해 push (gh 가 있으면 `gh release upload radio <파일> --clobber` 도 됨)
   - **제목·요약에 시험 이름(DET · 듀오링고)을 넣지 않는다** (12/13 사용자). NotebookLM 이 붙인 원래 제목은 원본 episodes.json 의 `notebookTitle` 에만 남기고 앱엔 안 넣음
4. 앱 업데이트(APK)가 나가야 목록에 보여요 (회차 정보가 앱 안에 있어서)

## 미리보기 하는 법 (모듈 워크트리에서)

dev 서버는 vite 캐시를 통합 서버(5179)와 같이 써서 위험하니, 배포용 빌드를 따로 만들어 띄웠어요.

1. `dist/radio-preview.config.ts` (무시되는 폴더): 원래 설정 + `copyPublicDir: false` + `outDir` 은 세션 임시 폴더
2. `VITE_RADIO_AUDIO_BASE=http://localhost:5227/radio-audio/ node node_modules/vite/bin/vite.js build --config dist/radio-preview.config.ts` (node v24).
   **Git Bash 에서는 `/radio-audio/` 처럼 `/` 로 시작하는 값을 Windows 경로로 바꿔 버리니** 꼭 `http://…` 로 줄 것
3. 작은 node 서버(포트 5227): 빌드 결과 → 워크트리 `public/` → `/radio-audio/` 는 `radio-pack/` (Range 지원, 시크용). `work/.claude/launch.json` 의 `duo-radio` 항목
