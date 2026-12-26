# 차례 도구 (12/27)

축하 화면과 숫자가 바뀌는 자리를 「한 번에 주인공 하나」로 짜는 공용 움직임이다.
12/26 검토(`docs/handoff/smooth-motion-review.md`, 브랜치 `docs/smooth-motion-1226`)의 추천안을 코드로 옮겼다.
새 패키지는 없다. CSS 키프레임과 작은 React 부품뿐이다.

## 파일

| 파일 | 하는 일 |
| --- | --- |
| `src/components/beat/beat.css` | 움직임 값. 이름은 모두 `bt-` 로 시작한다 |
| `src/components/beat/cue.ts` | 차례표(`cues`), 닿는 때(`HERO_HIT`), 조각 자리(`sparks`), 켤지 말지(`beatOn`) |
| `src/components/beat/Beat.tsx` | 화면 부품과 「지난번에 본 값」 기억 |
| `dev/beat.html` | 예전 판과 새 판 나란히 보기, 부품 모음(`?one=parts`) |

## 생각

1. 주인공(`Hero`)이 떠오르고, 눌렸다가, 솟아서, 내려앉는다. 내려앉는 순간이 「닿음」이다.
2. 닿는 순간에 숫자 바뀜(`Swap`), 조각(`Burst`), 꽃가루, 고리 같은 것을 모은다. `useCue(T.hit, on)` 이 그 순간에 true 가 된다.
3. 나머지는 그 뒤에 차례로 올라온다(`Rise`). 통계 숫자는 올라가며 센다(`Count`).
4. 단추는 처음부터 누를 수 있다. 닿는 순간까지만 흐리다(`bt-dim`). 공부 흐름을 막지 않는다.
5. 전체는 2초 남짓에서 끝난다.

## 쓰는 법

```tsx
const on = useBeat() // 화면이 뜰 때 한 번 정한다
const T = cues([['hero', 120], ['hit', HERO_HIT], ['line', 220], ['stats', 200]] as const)
const hit = useCue(T.hit, on)

{hit && <Confetti />}
<div className="relative">
  <Hero on={on} at={T.hero} was={<Emoji name="fire" />}>
    <Emoji name="fire" />
  </Hero>
  <Burst on={on} at={T.hit} />
</div>
<Swap on={on} at={T.hit} from="3일" to="4일" />
<Rise on={on} at={T.line}>...</Rise>
```

- `on` 이 false 면 부품은 움직임 없이 끝 모습만 그린다. 설정 「움직임 그림」이 단순하게이거나 폰의 「움직임 줄이기」가 켜진 때다.
- 시각은 모두 ms 이고 CSS 변수 `--at` 으로 내려간다. 그 전에는 처음 모습으로 기다린다.
- 움직이는 것은 translate, rotate, scale, opacity 뿐이라 자리가 밀리지 않는다.
- `Hero` 의 `was` 는 눌린 장면에서 바뀌기 전 모습이다(회색으로 보인다). 없으면 바뀌지 않고 움직이기만 한다.

## 지난번에 본 값

홈처럼 자주 돌아오는 화면은 올 때마다 움직이면 시끄럽다. 그래서 값이 바뀌었을 때만 움직인다.

- `<Fresh k="home.streak" value={streak} />`: 지난번보다 늘었으면 숫자가 바뀌는 것을 보여 준다.
- `<Progress grow={200} seen="home.goal" />`: 처음 볼 때는 0 에서, 그 뒤로는 지난 자리에서 이어서 찬다. 그대로면 가만히 있다.
- `useWas(k, value)`: 같은 기억을 직접 쓴다.

기억은 앱이 켜져 있는 동안만 남는다(저장하지 않는다). 앱을 새로 켜면 한 번 처음부터 찬다.
카드마다 다시 그려지는 진행 막대에는 `grow` 를 주지 않는다.

## 들어간 곳

| 자리 | 바뀐 것 |
| --- | --- |
| 한 판 끝 | 불꽃이 내려앉는 순간에 숫자 바뀜, 조각, 꽃가루. 그 뒤로 글, 통계(올라가며 셈), 나머지 |
| 출석 시트 | 도장이 내려앉는 순간에 숫자 바뀜과 조각 |
| 지문 결과 | 그림이 내려앉을 때 점수가 올라감, 다 맞혔으면 꽃가루가 그때 |
| 단계 안내 | 그림, 제목, 설명 순 |
| 홈 | 연속 기록 숫자, 아는 단어 수, 목표 막대, 오늘 고리, 오늘 칸 |
| 막대 그래프 | 왼쪽부터 차례로 자람 |
| 등급, 도감, 연속 기록 판 | 막대가 차오름 |

도파민 모드 쪽은 `src/fun/fine/fine.css` 맨 아래에 있다(확신 걸기, 이번 주 칸, 도감 카드, 말투 고르기). 그쪽은 도파민 모드의 「움직임」 설정을 따른다.

## 새 화면에 넣을 때

- 이름이 겹치면 `src/cssNames.test.ts` 가 잡는다. 공용은 `bt-`, 도파민 모드는 `fx-` 다.
- `bt-hero` 의 키프레임을 고치면 `cue.ts` 의 `HERO_HIT` 도 같이 고친다. `cue.test.ts` 가 어긋남을 잡는다.
- 색종이 양은 그대로 두었다. 보통 날에 줄일지는 사용자 결정을 기다린다(검토 문서 질문 3).
