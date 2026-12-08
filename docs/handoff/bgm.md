# 인계 메모 — 배경 음악 모듈 (feat/bgm)

## 한 줄

유튜브 브금 모음처럼 몇 시간짜리 큰 파일 하나를 PC 에서 곡마다 자르고(`scripts/music-split.mjs`), 소리 특징으로 묶고(`music-cluster.mjs`), 맵(장소)을 적어(`music-place.mjs`) 「내 음악」에 한꺼번에 넣으면 묶음·맵 한 줄로 접혀 보이게 했어요. 배경음악은 「시간대 자동 · 직접 고르기 · 끄기」로 고르고, 듣기 모드는 배경음악 크기를 따로 정해요.

## 브랜치·커밋

- 브랜치: `feat/bgm` (main d6ff0fae 에서 땀), 워크트리 `C:\Users\TOOT\Desktop\work\Duo-bgm`
- 커밋 (`git log main..feat/bgm`):
  - e3fa4302 자르기 도구·태그 읽기·내 음악 묶음
  - f4b974e7 소리 특징 묶기·태그 읽기 버그 고침·곡마다 낮밤
  - 202a17a2 시간대 자동 · 직접 고르기 · 끄기
  - 3d187aae 듣기 모드 배경음악 크기
  - ab20e257 맵(장소)별 보기
  - (그 사이 인계 메모 커밋 몇 개)

## 왜

- 「내 음악」은 40MB 넘는 파일을 안 받고, 몇 시간짜리 파일을 폰에서 열면 소리 크기를 재다(decodeAudioData) 메모리가 모자라요. 그래서 자르기는 PC 에서 하고, 앱은 자른 곡을 묶음으로 다뤄요.
- 남의 곡이라 저장소(공개)에는 넣지 않아요. 잘린 곡은 `work/duo-assets/my-music/<묶음>/` 에 쌓이고, 폰에는 사용자가 직접 옮겨요.

## 고친 파일

| 파일 | 내용 |
|---|---|
| `scripts/music-split.mjs` (새) | 큰 파일 → 곡마다 .ogg. 기준 셋: `--chapters 목록.txt`(유튜브 「00:00 제목」 줄), `--silence`(조용한 틈), `--every 10m`. 곡마다 loudnorm 2-pass 로 -16 LUFS, 앞뒤 짧은 페이드, opus 96kbps(`--kbps`), 태그 title·album·TRACKNUMBER·DUO_LUFS. `--dry` 로 구간만 봄. 저장소 안에는 못 쓰게 막음 |
| `scripts/music-cluster.mjs` (새) | 곡마다 빠르기(BPM)·리듬 뚜렷함·바쁨·밝기·장조/단조(크룸한슬)·출렁임·저음을 재고 k-means(3~5, 실루엣). 묶음 이름은 두드러진 특징 둘(「빠른·장조」), 낮·밤은 기분·기운으로. `--apply` 면 album 「모음 · 묶음 이름」, DUO_MOOD. 결과 `분류.txt`·`분류.json` |
| `scripts/music-place.mjs` (새) | 장소(맵) 적기: `장소.tsv`(「곡 번호들 <탭> 장소」, 2-5,7 범위)로 DUO_PLACE. `--apply` 없으면 나뉘는 것만 보여 줌 |
| `scripts/music-lib.mjs` (새) | music-* 공용: ffmpeg 찾기, ogg 태그 읽기, 소리는 복사만 하고 태그만 고치기(`rewriteTags`, 다른 태그는 남김) |
| `src/lib/audioTags.ts` (새) | ogg 앞 64KB 에서 제목·묶음·곡 번호·DUO_LUFS·DUO_MOOD·DUO_PLACE 읽기 |
| `src/lib/myMusic.ts` | `MyMusic` 에 `album?`·`track?`·`place?`. 넣을 때 태그로 이름·묶음·장소를 정하고 DUO_LUFS 가 있으면 소리 크기 재기를 건너뜀. 같은 곡 다시 넣으면 건너뜀(`dup`). 파일 이름 번호 차례로 넣음. 같은 묶음은 이미 넣은 곡의 낮/밤, 처음이면 DUO_MOOD. `removeMyMusic`·`setMyMusicMood` 가 id 배열도 받음. `myMusicGroups(ms, view)` — view 'place' 면 장소 있는 곡을 장소로 묶어 첫 곡 번호 차례(앞), 나머지는 원래 묶음 |
| `src/features/settings/MyMusicList.tsx` (새) | 내 음악 목록. 묶음 한 줄(💿/📍 이름·곡 수·크기, 낮·밤 전체, 지우기 전체, 전체 켬/끔 — 일부면 가운데 줄), 펼치면 곡마다 ▶·낮밤·켬/끔. 장소 있는 곡이 있으면 [분위기별][맵별] 단추(localStorage `duo.myMusicView`). 묶음 없는 곡은 예전 그대로 |
| `src/lib/bgm.ts` | 틀 곡 방식에 **직접 고르기(`pick`)**. `bgmPoolFor({mode, skip, pick, hour})` 하나로 앱 배경음악과 듣기 모드 서비스가 같은 목록. `bgmAllIds()`·`moodAt()`. 직접 고르기는 시간·뺀 곡 무시, 고른 곡이 다 없어지면 시간대 자동으로. 지금 곡이 목록 밖이 되면 바로 다음 곡 |
| `src/data/types.ts` | **작게 고침(3줄)**: `bgm` 에 `'pick'`, `bgmPrev` 에 `'pick'`, 새 `bgmPick?: string[]` |
| `src/lib/audioSettings.ts` | bgmConfigure 에 `pick: s.bgmPick` |
| `src/features/listen/listenPlan.ts` | `bgmForPlayer()` 가 `bgmPoolFor` 와 `listenBgmVolume()` 을 씀. `ListenPrefs.bgmVolume?`(없으면 설정 크기) |
| `src/features/listen/ListenScreen.tsx` | 듣기 세부 설정 「배경음악」 아래 **배경음악 크기** 막대 + 「설정과 같게」. 막대를 놓을 때 저장 → 재생 중이면 지금 단어부터 다시(서비스는 곡을 안 끊고 다음 읽기부터 새 크기 — `ListenService.duck` 이 `pl.bgmVol` 을 씀). 웹 듣기는 재생 중 이 크기, 멈추면 설정 크기로. **안드로이드 자바는 안 고침** |
| `src/features/settings/SettingsScreen.tsx` | 배경음악 단추 [자동][낮 곡][밤 곡][끄기] → **[시간대 자동][직접 고르기][끄기]** + 한 줄 설명. 처음 직접 고르기로 바꾸면 지금 켜 둔 곡으로 시작. BgmPicker 가 `mode·skip·pick·onSkip·onPick` 을 받아 직접 고르기면 「고르지 않은 곡 = 뺀 곡」으로 같은 목록 화면을 씀. 직접 고르기 중 넣은 곡은 바로 고른 곡에. 예전 「낮 곡」「밤 곡」 설정은 그대로 돌고 화면엔 시간대 자동 칸에 불. 내 음악 목록은 `<MyMusicList … />` 한 줄로, 넣기 결과에 「이미 있는 N곡은 건너뜀」, 빈 목록 안내에 「40MB가 넘는 긴 모음은 PC에서 곡마다 잘라서 넣어요」 |

`KiwiStage.tsx`·`Home.tsx`·`changelog.ts` 는 안 건드렸어요. 새 설정 키는 `bgmPick`(Settings)과 `bgmVolume`(listenPrefs) 둘. 묶음·장소 정보는 KV `myMusic` 목록 안에 들어가 백업에도 같이 들어가요.

## 도구 쓰는 법

```powershell
$node = "C:/Users/TOOT/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe"
& $node scripts/music-split.mjs "D:\받은 파일\모음.m4a" --chapters 구간.txt --album "모음 이름" --dry
& $node scripts/music-split.mjs "D:\받은 파일\모음.m4a" --chapters 구간.txt --album "모음 이름"
& $node scripts/music-cluster.mjs "../duo-assets/my-music/모음 이름"            # 보고 괜찮으면 --apply
& $node scripts/music-place.mjs "../duo-assets/my-music/모음 이름" 장소.tsv      # 보고 괜찮으면 --apply
```

- ffmpeg 는 `work/duo-assets/tts/node_modules/ffmpeg-static/ffmpeg.exe` (없으면 `FFMPEG` 환경변수나 PATH).
- 폰: .ogg 를 옮긴 뒤 설정 → 소리 → 배경음악 → 곡 고르기 → 「+ 음악 파일 넣기」에서 한꺼번에 고름.

## 시험한 것

- 합성 소리(사인파 + 2초 무음)로 자르기 세 방식: `--chapters`(세 형식, 파일보다 늦은 줄은 뺌), `--silence`(짧은 조각은 앞 곡에), `--every 1m --dry`
- 결과 소리 크기 ebur128 재측정: -43.3 ~ -26.1 LUFS 였던 곡이 모두 **-16.0 LUFS**
- 실제 파일(메이플 브금 모음 m4a 3:01:50): 66곡, 149MB(곡마다 1~6MB), 약 8분
- 앱 태그 읽기 `readAudioTags` 를 Node 24(TS 바로 실행)로 66곡에: 제목·묶음·번호·LUFS·낮밤·장소 66/66
  - 처음 판엔 `p += u32()` 가 p 를 먼저 읽어 4바이트 어긋나 **태그를 하나도 못 읽던 버그** → 고침
- 묶기: 특징 재기 약 2분 40초, k=5 (실루엣 0.17 — 뚜렷이 갈리진 않음). 나란한조(F 장조↔D 단조) 혼동으로 밝은 곡 몇 개가 밤 → 앱에서 곡마다 낮밤을 바꿀 수 있게 함
- `bgmPoolFor`: 낮 10시·밤 23시·새벽 5시, 뺀 곡, 직접 고르기(밤에도 낮 곡, 지운 곡 빠짐, skip 무시), 고른 곡 없으면 시간대 자동, 예전 night 설정 — 통과
- `myMusicGroups`(함수만 떼어 실제 66곡 태그 + 태그 없는 곡 + 다른 묶음 곡): 분위기별 5+1, 맵별 21곳이 메인 화면 → 헤네시스 → … → 차원의 도서관 차례, 장소 없는 묶음은 뒤, 태그 없는 곡은 한 줄 — 통과
- `tsc -b` 통과

## 사용자 결정·지금 상태 (12/8)

- 원본: `work/Duo/ref/music_m.m4a`. `ref/` 는 Duo 의 `.git/info/exclude` 에 넣어 git 에 안 잡힘(이 PC 에서만). **통합 세션도 `ref/` 를 커밋하지 말 것**.
- 구간 목록 `work/duo-assets/my-music/메이플 브금 구간.txt`, 장소 표 `메이플 브금 장소.tsv` (사용자가 고쳐 다시 `--apply` 가능)
- **5묶음 태그 적용**: 빠른·장조 16 낮 / 흐르는·밝은 소리 8 낮·밤 / 부드러운 소리·느린 15 낮·밤 / 가벼운·고요한 8 밤 / 출렁이는·단조 19 밤
- **맵 21곳 태그 적용** (사용자: 「메이플의 경우 맵으로 고르는 것도 해놓자」). 확실하지 않은 것: 8 니은숲(리스항구 쪽), 28 코크타운·29 행복한 마을(「이벤트 마을」)
- 「음악은 내가 선택하는 거랑 시간대에 따라 자동으로」 → 시간대 자동 · 직접 고르기 · 끄기. 고른 목록(bgmPick)은 뺀 목록(bgmSkip)과 따로
- 「듣기 모드일 때도 음악 듣고 싶은데 소리 조절해야 하나」 → 원래 나옴(읽는 동안 40%). 「조절 기능도 넣자」 → 듣기 모드 크기 따로
- 결과 폴더 `work/duo-assets/my-music/메이플 브금/` .ogg 66개를 사용자가 폰에 넣을 예정. **묶음·맵으로 보이려면 이 브랜치가 들어간 새 APK 가 필요** (지금 APK 면 66줄, 모두 낮·밤, 소리 크기를 곡마다 다시 재서 느림). 합친 뒤 사용자에게 새 APK 가 나왔다고 알려 주면 좋음.

## 확인 못 한 것

- **화면 미확인**: 이 워크트리 미리보기(5185)가 vite 의존성 찾기에서 7분 넘게 멈춰 화면을 못 띄움. 사용자와 합의해 통합 세션에서 확인. 5179 에서 볼 것:
  - 「+ 음악 파일 넣기」로 자른 .ogg 여러 개 → 💿 묶음으로 모이는지, 곡 번호 차례인지 (시험 곡: `music-split.mjs` 에 아무 음악을 `--every 1m`)
  - 묶음 줄 펼치기, 곡마다 ▶·낮밤·체크, 묶음 체크(일부면 가운데 줄), 낮·밤 전체, 지우기(확인 창), 같은 파일 다시 넣으면 「건너뜀」
  - [분위기별][맵별] 단추, 맵별 📍 줄이 모음 차례인지, 맵 줄 체크로 그 맵 곡이 다 꺼지는지
  - [시간대 자동][직접 고르기][끄기] 단추와 설명 줄, 직접 고르기로 바꿨을 때 체크 상태, 체크를 풀면 지금 곡이 바로 넘어가는지, 마지막 한 곡은 못 끄는지
  - 듣기 세부 설정 「배경음악 크기」 막대·「설정과 같게」
  - 태그 없는 mp3 는 예전처럼 한 줄인지
- 폰(APK): 여러 파일 한꺼번에 넣기 속도, 듣기 서비스가 자른 .ogg·직접 고르기 곡을 트는지, 듣기 중 크기 바꾸면 다음 읽기부터 바뀌는지

## 변경 기록에 넣을 문장 (changelog.ts 용)

- 긴 배경음악 모음도 넣을 수 있어요. PC에서 곡마다 잘라 넣으면 「내 음악」에 묶음으로 모여요. 묶음째 켜고 끄고, 낮·밤을 정하고, 지울 수 있어요.
- 비슷한 분위기끼리 미리 묶어 둔 곡은 넣자마자 낮·밤이 맞춰져요. 맵 이름이 적힌 곡은 「맵별」로 모아 보고 맵째 켜고 끌 수 있어요.
- 배경음악을 「시간대 자동」과 「직접 고르기」 중에 골라요. 직접 고르기는 체크한 곡만 시간과 상관없이 틀어요. 듣기 모드도 같아요.
- 듣기 모드 배경음악 크기를 따로 정할 수 있어요. 듣기 세부 설정 → 배경음악 크기.
- 같은 곡을 다시 넣으면 건너뛰어요.

## 미리보기 주의

- node_modules 가 원래 저장소 정션이라 vite 캐시(`node_modules/.vite`)까지 같이 쓰게 됨. 다른 root 로 띄우면 「vite config has changed」로 캐시를 다시 만들며 통합 세션 서버(5179)의 캐시를 지울 수 있음.
- 그래서 이 워크트리 미리보기는 `.claude/vite.bgm.config.ts`(git 안 들어감)로 `cacheDir` 를 따로 둠. 포트 5185, `work/.claude/launch.json` 의 `duo-bgm`.
