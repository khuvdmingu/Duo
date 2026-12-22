# patches5: 배터리 두 건 (A2 · A1)

기준: 브랜치 `duet-review-1220`, HEAD `25f9e398f`. 저장소에는 아직 적용하지 않았습니다.

```sh
cd /home/claude/duo
git apply -p1 /home/claude/review/patches5/A2.diff
git apply -p1 /home/claude/review/patches5/A1.diff   # 넣을지는 아래 위험을 보고 결정
```

두 패치는 서로 다른 파일을 고치므로 함께 적용해도 겹치지 않습니다. 둘 다 `git apply --check -p1` 를 통과했고, 둘을 같이 넣는 경우도 확인했습니다.

검증 방법: gradle 은 돌리지 않았습니다. 안드로이드 SDK 없이 `javac -proc:none -Xmaxerrs 100000` 으로 a/·b/ 두 판을 각각 컴파일해서, 오류 종류와 개수를 비교했습니다. 두 판 모두 「심볼을 찾을 수 없음」「패키지가 없음」「@Override 대상 없음」(상위 클래스를 못 찾아서 생기는 오류)만 나왔고, 구문 오류는 0개입니다.
- A2: 고치기 전과 고친 뒤의 오류 개수가 같습니다.
- A1: `scene()` 인자에 쓴 `RemoteViews` 때문에 「심볼 없음」이 1건 늘었고, `android.view.View` 를 직접 쓰던 곳을 없애서 「패키지 없음」이 4건 줄었습니다.

---

## A2: 라디오 재생 중 5초마다 큰 그림을 다시 보내던 것

### 무엇을 바꿨나 (`RadioService.java`)

1. `updateSession()` 은 MediaSession 메타데이터를 내용이 바뀔 때만 보냅니다. 비교하는 값은 회차 id, 제목, 부제, 길이(ms), 그림 객체입니다. 바뀐 것이 없으면 512px 그림이 들어간 `setMetadata` 를 건너뛰고, `setPlaybackState`(상태·자리·빠르기·시각)는 지금처럼 매번 보냅니다. 잠금 화면 막대는 PlaybackState 만으로 시스템이 스스로 움직입니다.
2. `updateSession(boolean widget)` 을 새로 두었습니다. 기존 `updateSession()` 은 `updateSession(true)` 를 부르기 때문에, 이 함수를 부르던 다른 9곳(멈춤·재생, 준비 끝, 오류, 건너뛰기, 빠르기, 회차 바꾸기, 다 들음 등)은 위젯을 지금처럼 다시 그립니다.
3. 5초 tick 에서만 `updateSession(false)` 를 부릅니다. 같은 tick 에서 `remember()` → `patchWidget(false)` 가 이미 위젯을 한 번 그리므로, 한 tick 에 두 번 그리던 것이 한 번으로 줄어듭니다.

### 왜 이렇게 했나

- 「A2 재검증」에서 지적한 대로, 위젯에는 `m:ss / m:ss` 시계가 있기 때문에 「N분 남음이 바뀔 때만 그리기」로 바꾸면 시계가 1분씩 멈춥니다. 그래서 5초 갱신 주기는 그대로 두고, 중복된 두 번째 그리기만 뺐습니다.
- 건너뛰기·버퍼링·오류 경로에서 위젯 그리기는 그대로 남아 있습니다 (재검증에서 노트 원안의 「play·pause·load·complete·stopAll 에서만」으로는 부족하다고 지적했습니다).
- `patchWidget(false)` 는 위젯이 다른 회차를 보이고 있으면 그리지 않고 돌아갑니다. 이 경우 `DuoWidgetRadio.render` 는 서비스 상태가 아니라 위젯 자료만 쓰므로(`here == false`), 두 번째 그리기를 빼도 화면은 바뀌지 않습니다.
- `ms` 는 `onCreate` 에서 한 번 만들고 `onDestroy` 에서만 놓습니다. 서비스가 다시 만들어지면 `metaKey` 도 `null` 로 새로 시작하므로, 재검증에서 말한 「세션을 다시 만들 때 metaKey 비우기」는 따로 필요하지 않습니다.

### 효과 (30분 회차 기준, 추정)

- MediaSession 메타데이터(1MB 그림 포함): 약 360번 → 회차마다 1~3번 (시작할 때, 길이를 알게 될 때, 제목이 바뀔 때).
- 라디오 위젯 전체 다시 그리기: 약 720번 → 약 360번.

### 위험

- 낮습니다. 메타데이터를 보내는 조건만 바뀌었고, 보내는 내용은 그대로입니다.
- 일부 런처나 시스템 UI 가 메타데이터를 다시 받아야 미디어 카드를 되살리는 경우가 있다면, 카드가 늦게 뜰 수 있습니다 (추정이며, 아직 관찰된 사례는 없습니다).
- 그림 객체는 `System.identityHashCode` 로 비교합니다. 해시가 겹쳐도 같은 회차의 같은 썸네일이라 결과는 같습니다.

### 이번에 넣지 않은 것 (다음 후보)

- tick 에서 그림 없이 글과 막대만 바꾸는 `partiallyUpdateAppWidget` 적용: 지금은 5초마다 192px 그림(약 147KB)이 든 RemoteViews 를 여전히 보냅니다. render 경로를 나눠야 해서 이번 범위에서 뺐습니다.
- 알림·세션 그림을 `loadArt(this, e.art, 256)` 으로 줄이는 것, 그리고 받는 중 알림을 5% 단위로만 올리는 것. 재검증에서 맞다고 본 항목이지만, 잠금 화면 그림 화질과 알림 동작이 바뀌어서 따로 결정하는 편이 좋습니다.

### 폰에서 확인할 것 (S25 Ultra)

1. 라디오 위젯을 홈에 두고 회차를 틉니다. 위젯 시계가 5초마다 넘어가는지 확인합니다.
2. 위젯의 15초 뒤로·30초 앞으로, 알림의 ⏯, 잠금 화면의 ⏯ 를 누릅니다. 위젯 시각과 ⏯ 그림이 바로 바뀌는지 확인합니다.
3. 잠금 화면과 알림 패널 미디어 카드에 썸네일·제목·길이가 보이는지, 막대가 계속 움직이는지 확인합니다. 회차를 바꾸면 그림과 제목이 바뀌는지도 봅니다.
4. 받지 않은 회차를 틀어서 버퍼링 → 재생, 비행기 모드로 오류 → 다시 재생 흐름을 봅니다.
5. 전후 비교: `adb shell dumpsys batterystats --reset` 뒤 30분 재생하고 `adb shell dumpsys batterystats io.github.khuvdmingu.duo`, 또는 `adb logcat` 에서 SystemUI 의 MediaData 로그 빈도를 봅니다.

---

## A1: 위젯 친구 애니메이션이 숨긴 장면까지 도는 것 (일부만 해결)

### 무엇을 바꿨나 (`WidgetData.java`)

- `scene(v, id, on)` 을 새로 두었습니다. 이 함수는 보이기·숨기기를 바꾸면서 `v.setInt(id, "setFlipInterval", on ? 110 : 3000)` 으로 넘김 간격도 같이 맞춥니다.
- `hideCharacter` · `bindMood` · `bindCharacter` 가 `show`/`setViewVisibility` 대신 `scene` 을 씁니다. 호출 순서는 그대로이므로, 마지막에 정해지는 보이기 상태와 간격이 늘 일치합니다.
- 대상 id(`w_kiwi`, `w_clawd`, `w_cl_think`, `w_cl_cheer`, `w_cl_oops`, `w_cl_worry`)는 모든 layout 에서 `ViewFlipper` 이고, 간격도 모두 110ms 인 것을 확인했습니다 (`widget_kiwi*`, `widget_clawd*` 11개 파일). layout 에 없는 id 는 RemoteViews 가 건너뜁니다.

### 왜 이렇게 했나

- ViewFlipper 의 `stopFlipping()` 은 RemoteViews 로 부를 수 없습니다 (인자 없는 메서드를 부르는 공개 API 는 `showNext`·`showPrevious` 뿐입니다). `setFlipInterval(int)` 는 `@RemotableViewMethod` 라서 `setInt` 로 부를 수 있습니다.
- ViewFlipper 는 다음 넘김을 걸 때마다 그 시점의 간격을 읽으므로, 숨긴 장면은 한 번 더 넘어간 뒤 3초 간격으로 느려집니다. 결과적으로 숨긴 장면의 넘김이 초당 약 9번에서 0.3번으로 줄어듭니다.
- 간격을 하루처럼 아주 길게 두지 않은 이유가 있습니다. 런처가 같은 layout 에 RemoteViews 를 다시 적용(reapply)하면서 숨겨 둔 장면이 보이게 되면, 이미 걸려 있는 「다음 넘김」이 끝날 때까지 그 장면이 멈춰 보입니다. 3초로 두면 이런 경우에도 3초 안에 다시 움직입니다.
- layout XML 은 `scripts/widget-clawd.py`·`widget-anim.py` 가 만들기 때문에 손으로 고치지 않았습니다.

### 해결하지 못하는 것

- 숨긴 장면의 ImageView 를 펼치고 그림을 디코드하는 비용(위젯 하나에 ImageView 187~345개)은 그대로 남습니다.
- 보이는 장면은 설계대로 초당 9번 넘어가므로, LTPO 주사율이 내려가지 못하는 문제는 남습니다. 이 문제는 정지 판 layout 과 「애니메이션 제거」·절전 모드 대응이 있어야 해결됩니다.
- `DuoWidgetListen`(listen·mushroom·nap), `DuoWidgetPoster`, `DuoWidgetStreakArt` 의 장면은 손대지 않았습니다.
- 근본 해결은 「A1 재검증」의 계획(빈 칸 `w_char` 하나에 지금 장면만 `addView`, 정지 판 생성, `characterBox` 와 뿌리 `visibility="gone"` 처리, 스크립트 수정)을 따라야 합니다.

### 위험 (넣기 전에 꼭 확인)

- `ViewFlipper.setFlipInterval` 이 `@RemotableViewMethod` 라는 판단은 AOSP 소스를 기억해서 내린 것이고, 이번에 SDK 로 확인하지는 못했습니다. 만약 틀렸다면 RemoteViews 가 `ActionException` 을 던지고, 오늘·큰·단어·퀴즈·친구 위젯이 모두 「위젯을 불러올 수 없음」으로 바뀝니다. 영향 범위가 크기 때문에, 폰 확인 1번이 통과하지 않으면 바로 되돌려야 합니다.
- 기분 장면이 바뀌는 순간 새 장면이 최대 3초 멈춰 보일 수 있습니다 (위에서 설명한 reapply 경우).

### 폰에서 확인할 것 (S25 Ultra)

1. 설치한 뒤 오늘(2x2·4x2·4x1), 큰, 단어, 퀴즈, 친구 위젯을 하나씩 홈에 둡니다. 「위젯을 불러올 수 없음」이 하나도 없는지 먼저 확인합니다. 하나라도 있으면 A1 은 되돌립니다.
2. 보이는 친구가 지금처럼 움직이는지 봅니다 (키위·Clawd, 「둘 다」 설정 모두).
3. 오늘 몫을 채워 만세 장면으로 바뀌게 하거나, 퀴즈 위젯에서 답을 골라 cheer/oops 로 바꿉니다. 새 장면이 3초 안에 움직이기 시작하는지 봅니다.
4. 단어 위젯을 좁게 줄여 캐릭터가 숨겨지는지 봅니다.
5. 전후 비교: 「오늘」 4x2 하나만 둔 홈에서 `adb shell dumpsys gfxinfo com.sec.android.app.launcher reset` 를 하고 1분 뒤 `dumpsys gfxinfo com.sec.android.app.launcher` 의 Total frames rendered 를 비교합니다. 보이는 장면은 계속 돌기 때문에 크게 줄지 않을 수 있고, CPU 사용량(`top -p <런처 pid>`) 차이를 함께 보는 편이 정확합니다.
