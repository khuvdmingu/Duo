# 인계 메모 — 배경 음악 모듈 (feat/bgm)

## 한 줄

유튜브 브금 모음처럼 몇 시간짜리 큰 파일 하나를 PC 에서 곡마다 잘라(`scripts/music-split.mjs`), 「내 음악」에 한꺼번에 넣으면 묶음(앨범) 한 줄로 접혀 보이게 했어요.

## 브랜치·커밋

- 브랜치: `feat/bgm` (main d6ff0fae 에서 땀)
- 워크트리: `C:\Users\TOOT\Desktop\work\Duo-bgm`
- 커밋: e3fa4302 (도구·태그 읽기·내 음악 묶음·인계 메모)

## 왜

- 「내 음악」은 40MB 넘는 파일을 안 받고, 몇 시간짜리 파일을 폰에서 열면 소리 크기를 재다(decodeAudioData) 메모리가 모자라요.
- 그래서 자르기는 PC 에서 하고, 앱은 자른 곡을 묶음으로 다루게 했어요.
- 남의 곡이라 저장소(공개)에는 넣지 않아요. 잘린 곡은 `work/duo-assets/my-music/<묶음>/` 에 쌓이고, 폰에는 사용자가 직접 옮겨요.

## 고친 파일

| 파일 | 내용 |
|---|---|
| `scripts/music-split.mjs` (새) | 큰 파일 → 곡마다 .ogg. 기준 셋: `--chapters 목록.txt`(유튜브 「00:00 제목」 줄), `--silence`(조용한 틈), `--every 10m`(일정 길이). 곡마다 loudnorm 2-pass 로 -16 LUFS, 앞뒤 짧은 페이드, opus 96kbps(`--kbps`), 태그 title·album·TRACKNUMBER·DUO_LUFS. `--dry` 로 구간만 미리 봄. 저장소 안에는 못 쓰게 막음 |
| `src/lib/audioTags.ts` (새) | ogg(OpusTags·vorbis 주석) 앞 64KB 에서 제목·묶음·곡 번호·DUO_LUFS 읽기 |
| `src/lib/myMusic.ts` | `MyMusic` 에 `album?`·`track?` 추가. 넣을 때 태그를 읽어 이름·묶음을 정하고, DUO_LUFS 가 있으면 소리 크기 재기를 건너뜀(빨라짐). 같은 곡(묶음·이름·크기) 다시 넣으면 건너뜀(`dup`). 파일 이름 번호 차례로 넣음. 같은 묶음은 낮/밤 설정을 따라감. `removeMyMusic`·`setMyMusicMood` 가 id 배열도 받음. `myMusicGroups()` 새로 |
| `src/features/settings/MyMusicList.tsx` (새) | 내 음악 목록. 묶음은 한 줄(💿 이름·곡 수·크기, 낮·밤 전체, 지우기 전체, 전체 켬/끔 — 일부만 켜졌으면 가운데 줄), 눌러 펼치면 곡마다 ▶·켬/끔. 묶음 없는 곡은 예전 그대로 |
| `src/features/settings/SettingsScreen.tsx` | **작게 고침**: import 두 줄, BgmPicker 안 `mine.map(...)` 블록(약 28줄)을 `<MyMusicList … />` 한 줄로, `MOOD_NEXT`·`MOOD_LABEL` 상수 두 줄 뺌, 넣기 결과 문구에 「이미 있는 N곡은 건너뜀」, 빈 목록 안내에 「40MB가 넘는 긴 모음은 PC에서 곡마다 잘라서 넣어요」 |

`types.ts`·`KiwiStage.tsx`·`Home.tsx`·`changelog.ts` 는 안 건드렸어요. 설정(Settings) 키도 새로 안 만들었어요 (묶음 정보는 KV `myMusic` 목록 안에 들어감 → 백업에도 같이 들어감).

## 자르기 도구 쓰는 법

```powershell
$node = "C:/Users/TOOT/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe"
& $node scripts/music-split.mjs "D:\받은 파일\메이플 브금.webm" --chapters 구간.txt --album "메이플 브금" --dry
& $node scripts/music-split.mjs "D:\받은 파일\메이플 브금.webm" --chapters 구간.txt --album "메이플 브금"
```

- ffmpeg 는 `work/duo-assets/tts/node_modules/ffmpeg-static/ffmpeg.exe` 를 씀 (없으면 `FFMPEG` 환경변수나 PATH).
- 결과: `work/duo-assets/my-music/<묶음>/NN 제목.ogg` + `목록.txt`.
- 폰: 폴더째 옮긴 뒤 설정 → 소리 → 배경음악 → 곡 고르기 → 「+ 음악 파일 넣기」에서 .ogg 를 한꺼번에 고름.

## 시험한 것

- 합성 소리(사인파 3~4곡 + 2초 무음, webm/opus 160k)로 세 방식 모두 실행
  - `--chapters`: 「00:00 헤네시스 (Henesys)」「0:52 - 엘리니아」「[1:39] 커닝시티 테마」 세 형식을 읽고, 파일보다 늦은 「5:00」 줄은 경고 뒤 뺌
  - `--silence`: 2초 틈에서 자르고, 40초보다 짧은 조각은 앞 곡에 붙임
  - `--every 1m --dry`: 1분씩, 마지막 짧은 조각 처리
- 결과 파일 소리 크기를 ffmpeg ebur128 로 다시 잼: 원래 -43.3 ~ -26.1 LUFS 였던 곡이 모두 **-16.0 LUFS**
- 태그가 파일 안에 `title=…|album=…|TRACKNUMBER=1/3|DUO_LUFS=-16` 로 들어간 것 확인
- `tsc -b` 통과

## 확인 못 한 것

- **화면 미확인**: 이 워크트리 미리보기(5185)가 vite 의존성 찾기(`[optimizer] scanning dependencies...`)에서 7분 넘게 멈춰 화면을 못 띄움. 사용자와 합의해 화면 확인은 통합 세션에 넘김. 합칠 때 5179 에서 볼 것:
  - 설정 → 소리 → 배경음악 → 곡 고르기 → 「+ 음악 파일 넣기」로 자른 .ogg 여러 개 → 💿 묶음 한 줄로 모이는지, 곡 번호 차례인지
  - 묶음 줄 누르면 펼쳐지고 곡마다 ▶ 미리 듣기·체크가 되는지, 묶음 체크(전체 켬/끔·일부면 가운데 줄), 낮·밤 전체 바꾸기, 지우기(확인 창)
  - 같은 파일을 다시 넣으면 「이미 있는 N곡은 건너뜀」
  - 태그 없는 mp3 하나 넣으면 예전처럼 한 줄(낮·밤·지우기)로 나오는지
  - 시험 곡 만들기: `scripts/music-split.mjs` 에 아무 음악 파일을 `--every 1m` 으로 주면 묶음 곡이 나옴
- 실제 폰(APK)에서 여러 파일 한꺼번에 고르기·넣기 속도 (안드로이드 파일 고르는 창의 여러 개 고르기는 길게 눌러 고름)
- 듣기 모드 서비스(안드로이드)가 자른 .ogg 를 트는 것 — 기본 곡도 .ogg 라 될 것으로 봄
- 실제 유튜브 모음 파일로 자르기 (사용자가 받는 중)

## 변경 기록에 넣을 문장 (changelog.ts 용)

- 긴 배경음악 모음도 넣을 수 있어요. PC에서 곡마다 잘라 넣으면 「내 음악」에 묶음 하나로 모여요. 묶음째 켜고 끄고, 낮·밤을 정하고, 지울 수 있어요.
- 같은 곡을 다시 넣으면 건너뛰어요.

## 미리보기 주의

- node_modules 가 원래 저장소 정션이라 vite 캐시(`node_modules/.vite`)까지 같이 쓰게 됨. 다른 root 로 띄우면 「vite config has changed」로 캐시를 다시 만들며 통합 세션 서버(5179)의 캐시를 지울 수 있음.
- 그래서 이 워크트리 미리보기는 `.claude/vite.bgm.config.ts`(git 안 들어감)로 `cacheDir` 를 `.claude/vite-cache` 로 따로 둠. 포트 5185, `work/.claude/launch.json` 의 `duo-bgm`.
- 다른 모듈 세션도 정션을 쓰면 같은 방법이 필요함.
