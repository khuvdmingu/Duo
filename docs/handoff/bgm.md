# 인계 메모 — 배경 음악 모듈 (feat/bgm)

## 한 줄

유튜브 브금 모음처럼 몇 시간짜리 큰 파일 하나를 PC 에서 곡마다 잘라(`scripts/music-split.mjs`), 소리 특징으로 비슷한 곡끼리 묶고(`scripts/music-cluster.mjs`), 「내 음악」에 한꺼번에 넣으면 묶음(앨범) 한 줄로 접혀 보이게 했어요. 묶음마다 낮·밤도 미리 정해져 들어가요.

## 브랜치·커밋

- 브랜치: `feat/bgm` (main d6ff0fae 에서 땀)
- 워크트리: `C:\Users\TOOT\Desktop\work\Duo-bgm`
- 커밋: e3fa4302 (자르기 도구·태그 읽기·내 음악 묶음·인계 메모), 그 뒤 커밋은 `git log main..feat/bgm`

## 왜

- 「내 음악」은 40MB 넘는 파일을 안 받고, 몇 시간짜리 파일을 폰에서 열면 소리 크기를 재다(decodeAudioData) 메모리가 모자라요.
- 그래서 자르기는 PC 에서 하고, 앱은 자른 곡을 묶음으로 다루게 했어요.
- 남의 곡이라 저장소(공개)에는 넣지 않아요. 잘린 곡은 `work/duo-assets/my-music/<묶음>/` 에 쌓이고, 폰에는 사용자가 직접 옮겨요.

## 고친 파일

| 파일 | 내용 |
|---|---|
| `scripts/music-split.mjs` (새) | 큰 파일 → 곡마다 .ogg. 기준 셋: `--chapters 목록.txt`(유튜브 「00:00 제목」 줄), `--silence`(조용한 틈), `--every 10m`(일정 길이). 곡마다 loudnorm 2-pass 로 -16 LUFS, 앞뒤 짧은 페이드, opus 96kbps(`--kbps`), 태그 title·album·TRACKNUMBER·DUO_LUFS. `--dry` 로 구간만 미리 봄. 저장소 안에는 못 쓰게 막음 |
| `scripts/music-cluster.mjs` (새) | 자른 폴더의 곡마다 빠르기(BPM)·리듬 뚜렷함·바쁨(스펙트럼 변화)·밝기(무게중심)·장조/단조(크룸한슬 윤곽)·출렁임·저음 비중을 재고, 표준화 뒤 k-means(k=3~5, 실루엣으로 고름). 묶음 이름은 가장 두드러진 특징 두 개(예: 「빠른·장조」), 낮·밤은 기분(장조+밝기)·기운(빠르기+바쁨+리듬)으로. `--apply` 하면 album 을 「모음 · 묶음 이름」, DUO_MOOD 를 day/night/both 로 고쳐 씀(소리는 복사만). 결과 `분류.txt`·`분류.json` |
| `src/lib/audioTags.ts` (새) | ogg(OpusTags·vorbis 주석) 앞 64KB 에서 제목·묶음·곡 번호·DUO_LUFS·DUO_MOOD 읽기 |
| `src/lib/myMusic.ts` | `MyMusic` 에 `album?`·`track?` 추가. 넣을 때 태그를 읽어 이름·묶음을 정하고, DUO_LUFS 가 있으면 소리 크기 재기를 건너뜀(빨라짐). 같은 곡(묶음·이름·크기) 다시 넣으면 건너뜀(`dup`). 파일 이름 번호 차례로 넣음. 같은 묶음은 이미 넣은 곡의 낮/밤을 따라가고, 처음이면 태그 DUO_MOOD 를 따름. `removeMyMusic`·`setMyMusicMood` 가 id 배열도 받음. `myMusicGroups()` 새로 |
| `src/features/settings/MyMusicList.tsx` (새) | 내 음악 목록. 묶음은 한 줄(💿 이름·곡 수·크기, 낮·밤 전체, 지우기 전체, 전체 켬/끔 — 일부만 켜졌으면 가운데 줄), 눌러 펼치면 곡마다 ▶·낮밤·켬/끔. 묶음 없는 곡은 예전 그대로 |
| `src/lib/bgm.ts` | 틀 곡 방식에 **직접 고르기(`pick`)** 추가. `bgmPoolFor({mode, skip, pick, hour})` 하나로 앱 배경음악과 듣기 모드 서비스가 같은 목록을 씀. `bgmAllIds()`·`moodAt()`. 직접 고르기는 시간·뺀 곡 무시, 고른 곡이 다 없어지면 시간대 자동으로. 곡을 빼면 지금 곡이 목록 밖일 때 바로 다음 곡 |
| `src/data/types.ts` | **작게 고침(3줄)**: `bgm` 에 `'pick'`, `bgmPrev` 에 `'pick'`, 새 `bgmPick?: string[]` |
| `src/lib/audioSettings.ts` | bgmConfigure 에 `pick: s.bgmPick` 넘김 |
| `src/features/listen/listenPlan.ts` | `bgmForPlayer()` 가 `bgmPoolFor` 를 씀 (직접 고르기도 듣기 모드에 반영) |
| `src/features/settings/SettingsScreen.tsx` | (12/8 둘째) 배경음악 단추를 [자동][낮 곡][밤 곡][끄기] → **[시간대 자동][직접 고르기][끄기]** 로, 아래 한 줄 설명(지금 낮/밤 곡 · 체크한 곡만). 처음 직접 고르기로 바꾸면 지금 켜 둔 곡으로 시작. BgmPicker 가 `mode·skip·pick·onSkip·onPick` 을 받아, 직접 고르기면 「고르지 않은 곡 = 뺀 곡」으로 바꿔 같은 목록 화면을 씀. 직접 고르기 중 넣은 곡은 바로 고른 곡에. 예전 「낮 곡」「밤 곡」 설정은 그대로 돌고 화면엔 시간대 자동 칸에 불이 들어옴. (첫 판) 작게 고침: import 두 줄, BgmPicker 안 `mine.map(...)` 블록(약 28줄)을 `<MyMusicList … />` 한 줄로, `MOOD_NEXT`·`MOOD_LABEL` 상수 두 줄 뺌, 넣기 결과 문구에 「이미 있는 N곡은 건너뜀」, 빈 목록 안내에 「40MB가 넘는 긴 모음은 PC에서 곡마다 잘라서 넣어요」 |

`types.ts`·`KiwiStage.tsx`·`Home.tsx`·`changelog.ts` 는 안 건드렸어요. 설정(Settings) 키도 새로 안 만들었어요 (묶음 정보는 KV `myMusic` 목록 안에 들어감 → 백업에도 같이 들어감).

## 자르기 도구 쓰는 법

```powershell
$node = "C:/Users/TOOT/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe"
& $node scripts/music-split.mjs "D:\받은 파일\메이플 브금.webm" --chapters 구간.txt --album "메이플 브금" --dry
& $node scripts/music-split.mjs "D:\받은 파일\메이플 브금.webm" --chapters 구간.txt --album "메이플 브금"
```

- ffmpeg 는 `work/duo-assets/tts/node_modules/ffmpeg-static/ffmpeg.exe` 를 씀 (없으면 `FFMPEG` 환경변수나 PATH).
- 결과: `work/duo-assets/my-music/<묶음>/NN 제목.ogg` + `목록.txt`.
- 묶기(선택): `& $node scripts/music-cluster.mjs "../duo-assets/my-music/메이플 브금"` 으로 먼저 보고, 괜찮으면 `--apply`.
- 폰: 폴더째 옮긴 뒤 설정 → 소리 → 배경음악 → 곡 고르기 → 「+ 음악 파일 넣기」에서 .ogg 를 한꺼번에 고름.

## 시험한 것

- 합성 소리(사인파 3~4곡 + 2초 무음, webm/opus 160k)로 세 방식 모두 실행
  - `--chapters`: 「00:00 헤네시스 (Henesys)」「0:52 - 엘리니아」「[1:39] 커닝시티 테마」 세 형식을 읽고, 파일보다 늦은 「5:00」 줄은 경고 뒤 뺌
  - `--silence`: 2초 틈에서 자르고, 40초보다 짧은 조각은 앞 곡에 붙임
  - `--every 1m --dry`: 1분씩, 마지막 짧은 조각 처리
- 결과 파일 소리 크기를 ffmpeg ebur128 로 다시 잼: 원래 -43.3 ~ -26.1 LUFS 였던 곡이 모두 **-16.0 LUFS**
- 태그가 파일 안에 `title=…|album=…|TRACKNUMBER=1/3|DUO_LUFS=-16` 로 들어간 것 확인
- `tsc -b` 통과
- 곡 목록 계산 `bgmPoolFor` 를 Node 24 로 lib/bgm.ts 를 바로 불러 시험: 낮 10시·밤 23시·새벽 5시(밤), 뺀 곡, 직접 고르기(밤에도 낮 곡, 지운 곡 빠짐, skip 무시), 고른 곡 없으면 시간대 자동, 예전 night 설정 — 모두 통과
- 실제 파일(메이플 브금 모음 m4a 3:01:50, 129kbps): 구간 66개로 잘림, 149MB(곡마다 1~6MB), 약 8분
- 앱 태그 읽기 `readAudioTags` 를 Node 24(TS 바로 실행)로 66곡에 돌려 66/66 제목·묶음·번호·-16 확인
  - 처음 판엔 `p += u32()` 가 p 를 먼저 읽어 4바이트 어긋나 **태그를 하나도 못 읽던 버그**가 있었음 → 고침
- 묶기: 66곡 특징 재기 약 2분 40초, k=5 (실루엣 0.17 — 곡들이 뚜렷이 갈리진 않음). 장조/단조는 나란한조(F 장조↔D 단조)를 헷갈리기 쉬워, 밝은 곡 몇 개가 밤 묶음에 들어감 → 앱에서 곡마다 낮밤을 바꿀 수 있게 함

## 사용자 결정·지금 상태 (12/8)

- 사용자: 「음악은 내가 선택하는 거랑 시간대에 따라 자동으로 하는 옵션을 넣자」 → 시간대 자동 · 직접 고르기 · 끄기. 직접 고르기의 고른 목록(bgmPick)은 시간대 자동의 뺀 목록(bgmSkip)과 따로 저장.
- 사용자 질문 「듣기 모드일 때도 음악 듣고 싶은데 소리 조절해야 하나」 → 이미 나옴(설정 크기 그대로, 읽는 동안 40% 로 줄임, ListenService.duck). 듣기 모드 전용 크기는 안 만듦(제안만).

- 사용자가 메이플 브금 모음(유튜브, m4a)을 `work/Duo/ref/music_m.m4a` 에 받아 둠. `ref/` 는 저장소 `.git/info/exclude` 에 넣어 git 에 안 잡히게 함(이 PC 에서만, 저장소 변경 없음). **통합 세션도 `ref/` 를 커밋하지 말 것**.
- 구간 목록: `work/duo-assets/my-music/메이플 브금 구간.txt` (66곡).
- 사용자 결정: **5묶음으로 나눠 태그에 적음** (`--apply` 끝). 결과 폴더 `work/duo-assets/my-music/메이플 브금/` = .ogg 66개 + 목록.txt·분류.txt·분류.json
  - 빠른·장조 16곡 낮 / 흐르는·밝은 소리 8곡 낮·밤 / 부드러운 소리·느린 15곡 낮·밤 / 가벼운·고요한 8곡 밤 / 출렁이는·단조 19곡 밤
  - 다시 태그를 66곡 읽어 0곡 문제 확인
- 사용자는 이 .ogg 66개를 폰으로 옮겨 「+ 음악 파일 넣기」로 넣을 예정. **묶음으로 보이려면 이 브랜치가 main 에 들어간 APK 가 필요** (지금 APK 에 넣으면 묶음 없이 66줄, 낮밤은 모두 낮·밤, 소리 크기 재기를 곡마다 해서 느림). 합친 뒤 사용자에게 새 APK 가 나왔다고 알려 주면 좋음.

## 확인 못 한 것

- **화면 미확인**: 이 워크트리 미리보기(5185)가 vite 의존성 찾기(`[optimizer] scanning dependencies...`)에서 7분 넘게 멈춰 화면을 못 띄움. 사용자와 합의해 화면 확인은 통합 세션에 넘김. 합칠 때 5179 에서 볼 것:
  - 설정 → 소리 → 배경음악 → 곡 고르기 → 「+ 음악 파일 넣기」로 자른 .ogg 여러 개 → 💿 묶음 한 줄로 모이는지, 곡 번호 차례인지
  - 묶음 줄 누르면 펼쳐지고 곡마다 ▶ 미리 듣기·체크가 되는지, 묶음 체크(전체 켬/끔·일부면 가운데 줄), 낮·밤 전체 바꾸기, 지우기(확인 창)
  - 같은 파일을 다시 넣으면 「이미 있는 N곡은 건너뜀」
  - [시간대 자동][직접 고르기][끄기] 단추와 아래 설명 줄, 직접 고르기로 바꿨을 때 체크 상태(지금 켜 둔 곡 그대로), 체크를 풀면 지금 곡이 바로 넘어가는지, 마지막 한 곡은 못 끄는지
  - 듣기 모드에서 직접 고르기 곡이 나오는지 (폰)
  - 태그 없는 mp3 하나 넣으면 예전처럼 한 줄(낮·밤·지우기)로 나오는지
  - 시험 곡 만들기: `scripts/music-split.mjs` 에 아무 음악 파일을 `--every 1m` 으로 주면 묶음 곡이 나옴
- 실제 폰(APK)에서 여러 파일 한꺼번에 고르기·넣기 속도 (안드로이드 파일 고르는 창의 여러 개 고르기는 길게 눌러 고름)
- 듣기 모드 서비스(안드로이드)가 자른 .ogg 를 트는 것 — 기본 곡도 .ogg 라 될 것으로 봄
- 실제 유튜브 모음 파일로 자르기 (사용자가 받는 중)

## 변경 기록에 넣을 문장 (changelog.ts 용)

- 긴 배경음악 모음도 넣을 수 있어요. PC에서 곡마다 잘라 넣으면 「내 음악」에 묶음으로 모여요. 묶음째 켜고 끄고, 낮·밤을 정하고, 지울 수 있어요.
- 비슷한 분위기끼리 미리 묶어 둔 곡은 넣자마자 낮·밤이 맞춰져요. 묶음을 펼치면 곡마다 낮·밤을 바꿀 수 있어요.
- 배경음악을 「시간대 자동」과 「직접 고르기」 중에 골라요. 직접 고르기는 체크한 곡만 시간과 상관없이 틀어요. 듣기 모드도 같아요.
- 같은 곡을 다시 넣으면 건너뛰어요.

## 미리보기 주의

- node_modules 가 원래 저장소 정션이라 vite 캐시(`node_modules/.vite`)까지 같이 쓰게 됨. 다른 root 로 띄우면 「vite config has changed」로 캐시를 다시 만들며 통합 세션 서버(5179)의 캐시를 지울 수 있음.
- 그래서 이 워크트리 미리보기는 `.claude/vite.bgm.config.ts`(git 안 들어감)로 `cacheDir` 를 `.claude/vite-cache` 로 따로 둠. 포트 5185, `work/.claude/launch.json` 의 `duo-bgm`.
- 다른 모듈 세션도 정션을 쓰면 같은 방법이 필요함.
