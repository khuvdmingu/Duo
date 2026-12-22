# 캐릭터 모션 도구 — 새 캐릭터 · 새 몸짓을 더하는 법 (12/12)

Clawd 와 화분이의 몸짓을 만들면서 캐릭터와 상관없는 부분을 `src/components/motionKit.ts` 로 뺐다.
새 캐릭터(버섯이 같은 친구든, 전혀 다른 몸이든)를 만들 때 이 문서대로 하면 지금 있는 몸짓과 소품을 그대로 쓴다.
12/22 부터 친구 몸은 `clawdFriends.ts`, 계절 몸짓은 `clawdSeason.ts` 에 모은다.
**12/23 부터 규격과 새 친구 만드는 순서는 [char-system.md](char-system.md) 를 따른다.** 아래 「걷는 친구를 하나 더 만들 때」는 그 전 방식이고, 몸짓과 소품 설명은 그대로 쓴다.

## 세 겹으로 나눈다

| 겹 | 무엇 | 어디 | 캐릭터마다 다른가 |
|---|---|---|---|
| 1. 박자 | 언제 움츠리고, 멈추고, 얼마나 지나쳤다 돌아오나 | `motionKit.ts` (`ease` · `seg` · `back` · `hop` · `q`) | 아니다 |
| 2. 자세 | 박자를 몸에 옮긴 값 (늘이기 · 기울기 · 팔 · 눈 · 소품) | `ClawdPose` (`clawdMoves.ts` 의 `movePose2`) · `PlantPose` (`plantMore.ts`) | 몸의 갈래마다 (걷는 친구 / 화분) |
| 3. 몸 그리기 | 자세를 칸으로 | `clawdBody` · `mushroomBody` … · `plantCells` | 그렇다 |

소품과 효과(하트 · 반짝 · 먼지 · 글자)는 `put(칸, 줄, 너비, 높이, 색)` 하나만 받으므로 어느 캐릭터에든 그릴 수 있다.

## 걷는 친구를 하나 더 만들 때 (Clawd 갈래)

`src/components/clawdFriends.ts` 한 파일과 목록 한 줄이면 된다. 몸짓 · 소품 · 입체 옆면은 저절로 따라온다.

1. `FriendKind` 와 `FRIEND_NAME` 에 이름을 더하고, `clawd.ts` 의 `CHARACTERS` 에 한 줄 (설정의 친구 고르기는 이 목록을 그대로 쓴다).
2. 몸 함수를 쓴다: `function 새몸(pose: ClawdPose, put: Put)`.
   - 18칸 × 10줄 안에서 그린다 (가운데 9칸, 땅은 9줄 아래 · 앉으면 7줄 아래).
   - 자세에서 읽을 것: `armF` · `armB` (팔 높이, `cheer` · `wave` 도), `legs` (걷기), `lie` · `sit`, 눈은 `eyesAt(pose, put, 칸, 줄, 간격)` 을 부르면 아홉 가지 눈이 다 된다.
   - 얼굴에 붙는 칸은 `put(…, 1)` (층 1) — 입체일 때 옆면이 안 생긴다.
   - 눈은 밝은 몸이나 흰 눈알 위에 둔다. 허공에 검은 눈만 두면 어두운 무대에서 안 보인다 (소라게가 그랬다). `clawdSeason.test.ts` 가 눈 아래 색의 대비를 잰다.
   - 다리가 없는 몸이면 `NO_LEGS` 에 넣는다 (앉거나 누울 때 몸이 땅속으로 내려가지 않게).
3. `FRIEND_BODY` 에 한 줄 더한다.
4. 자리표 `FRIEND_SPOTS` 에 한 줄 더한다 (`Anchors`):

   | 칸 | 뜻 | 정하는 법 |
   |---|---|---|
   | `blush` | 볼터치 [왼 칸, 오른 칸, 줄, 너비] | 눈 바깥 아래 |
   | `tear` | 눈물 [왼 칸, 오른 칸, 줄] | 감은 눈 바깥 끝 아래 |
   | `hand` | 손에 든 소품을 Clawd 자리에서 옮길 [칸, 줄] | 앞손 끝이 Clawd(16칸 · 4줄)와 얼마나 다른가 |
   | `head` | 머리 꼭대기가 Clawd(0줄)보다 몇 줄 아래인가 | 머리 위 소품(물음표 · 전구 · 구름)이 여기만큼 내려온다 |
   | `eye` | 눈 윗줄 | 까꿍할 때 눈만 땅 위로 나오게 |

5. 눈으로 확인한다 (아래 「확인」). 시험 `charVariety.test.ts` 의 `KINDS` 에도 이름을 더한다.

## 전혀 다른 몸을 만들 때 (화분이처럼)

자세 타입부터 새로 정한다. 그래도 겹 1 과 효과 그림은 그대로 쓴다.

- 폴짝: `const h = hop(k)` → `lift` · `sy` · `sx` · `dust` 를 제 몸에 맞게 쓴다 (`lift` 는 0.075 가 Clawd 한 칸).
- 버티기 · 멈춤: `seg(u, 시작, 끝)` 으로 구간을 나누고 구간 밖에서 값이 멈추게 둔다.
- 튀어나옴: `back(k)` (끝에서 12% 쯤 넘었다 돌아온다. 둘째 값으로 세기를 바꾼다).
- 효과: `twinkle` · `heart` · `ring` · `pop` · `disc` · `dustPuff` · `pat`(글자) 에 제 `put` 을 넘긴다.
  화분이는 `dot(칸, 줄, 색, 너비, 높이)` 를 쓰므로 `plantMore.ts` 의 `drawPlantAct2` 처럼 얇게 감싸면 된다.

## 몸짓을 하나 더할 때

1. `clawdMoves.ts` 의 `ClawdMove2` · `CLAWD_MOVES2`(길이) · `CLAWD_MOVE_NAME2`(이름) · `CLAWD_MOVE_THEMES`(주제)에 넣는다.
2. `movePose2` 에 `case` 를 쓴다. 지킬 것:
   - 시작에 짧은 예비 동작 (반대쪽으로 살짝: `lean` 을 음수로, `sy` 를 0.9 로).
   - 가장 보여 주고 싶은 순간에서 멈춘다 (`seg` 구간을 비워 둔다).
   - 뜨고 내릴 땐 `hop`, 튀어나올 땐 `back`.
   - 소품이 필요하면 `extra` · `extraT`(진행) · `extraA`(둘째 값).
3. 소품은 `extras2` 에 `case` 를 쓴다. 자리는 세 가지 중에서 고른다:
   - `H(…)` 손에 든 것 · `U(…)` 머리 위에 뜬 것 · `G(…)` 몸 앞 바닥에 놓인 것 · `put(…)` 몸에 딱 붙은 것(줄넘기 · 훌라후프).
   - 글자는 `pat(put, FONT[글자], 칸, 줄, 색, face)` — `face` 를 넘겨야 왼쪽을 볼 때 거울 글자가 안 된다.
   - 어두운 무대에 묻히지 않게 소품 색은 밝게 (`GRAY` 는 테두리만).
4. `clawd.ts` 의 `CLAWD_POOLS` 중 맞는 상황에 넣는다 (어디에도 안 넣으면 시험이 알려 준다).

### 계절 몸짓 (12/22, `clawdSeason.ts`)

- 만드는 법은 위와 같고 이름 · 길이 · 자세 · 소품이 `clawdSeason.ts` 한 파일에 있다. 묶음은 `clawd.ts` 의 `CLAWD_SEASON_MOVES`(계절) 나 `CLAWD_MONTH_MOVES`(그 달에만).
- 땅이나 하늘처럼 몸이 떠도 제자리에 있어야 하는 소품은 `E(…)` 나 `G(…)` 로 그린다 (`pose.up` 만큼 되돌린다).
- 둘이 하는 몸짓은 눈싸움이 본보기다: `KiwiStage.tsx` 의 `snowPair` 가 놀고 있는 가까운 친구를 골라 마주 세우고, 두 몸짓(`snowfight` · `snowback`)을 같은 순간에 시작한다. 두 몸짓은 길이가 같고 `SNOW_THROW` · `SNOW_HIT` 시간표를 같이 쓴다. 사이 거리는 `pose.gap`(칸)으로 넘긴다. 짝이 없으면 혼자 하는 장면이 나온다.

화분이 몸짓은 `plantMore.ts` 의 `PlantAct2` · 이름 · 길이 · `plantActPose2` · `drawPlantAct2` 에 같은 식으로.

## 확인

```
node scripts/char-sheet.mjs <폴더> movesA movesB          # 움직이는 판 (WebP)
node scripts/char-sheet.mjs <폴더> strip1 strip2 …        # 몸짓마다 여섯 장면 띠 (검수용)
KIND=mushroom node scripts/char-sheet.mjs <폴더> strip1   # 친구로 같은 몸짓 (hermit(꽃게) · bookworm · cactus · worm · snowman · penguin …)
node scripts/char-sheet.mjs <폴더> friends season pair pxmas   # 12/22 새 친구 · 계절 몸짓 · 둘이 하는 눈싸움 · 크리스마스 화분이
node scripts/char-sheet.mjs <폴더> sstrip1 sstrip2             # 계절 몸짓 장면 띠
DEPTH=1 node scripts/char-sheet.mjs <폴더> strip1          # 입체 모습으로
python scripts/char-sheet.py <폴더> [판]                   # PNG · WebP 로
```

node 는 22.6 이상 (`.ts` 를 바로 읽는다. 이 PC 는 `~/.cache/codex-runtimes/…/node/bin` 의 v24).
화분이 판: `pkindsA~C` · `ppots` · `pdeco` · `p3d` · `pacts` · `pstrip1~4`.
브라우저로는 `/dev/chars.html` (J 칸은 `?kind=mushroom` · `?depth=1` · `?still=1`).

## 조사에서 가져온 원칙 (12/12)

설치할 만한 스킬은 그림 생성 · Aseprite 용이라 코드로 그리는 이 방식엔 안 맞았다. 원리만 가져왔다 (아무것도 설치하지 않음).

- 박자를 고르게 두지 않는다. 예비 60~80ms, 부딪힌 순간 · 꼭대기 120~200ms 멈춤, 되돌아옴 80~120ms.
- 14칸 키에 눌림 · 늘임은 1~2칸이면 충분하다. 움츠릴 땐 낮고 넓게, 뜰 땐 길쭉하고 좁게.
- 몸에 딸린 것은 1~2장면 늦게 따라온다 (모자: `hatDy`).
- 착지 먼지 세 장면, 부딪힌 자리 두 장면.
- 칸을 못 옮길 만큼 작은 움직임은 색으로 (숨: `breath`).
- 장난스러운 움직임은 10~20% 지나쳤다 돌아온다. 그림자 · 딸린 것은 50ms 쯤 늦게.

읽은 곳: sprite-ai.art 「12 animation principles adapted for pixel art」, LottieFiles motion-design-skill (MIT), Bradley Oberg 「Sub-Pixel Animation」.
