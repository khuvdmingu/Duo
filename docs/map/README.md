# 앱 지도 (docs/map)

Duo 앱의 구조·학습 알고리즘·데이터 흐름을 HTML 한 장으로 본다. 브랜치 `docs/app-map` 에서만 관리하고 main 에는 합치지 않는다.

- 최신 판: `index.html` → `duo-map-YYYYMMDD.html` (지난 판은 지우지 않음)
- 로컬에서 보기: `work/.claude/launch.json` 의 `duo-map` 서버(포트 8797) 또는 파일을 바로 열기

## 갱신 (주기 작업이 하는 일)

```bash
cd work/Duo-map                      # 워크트리, 브랜치 docs/app-map
git fetch origin main && git merge --no-edit origin/main
python docs/map/build_map.py         # 바뀐 게 없으면 "바뀐 것 없음"으로 끝
```

출력 맨 아래를 본다.

- **설명 다시 볼 파일**: 설명을 쓴 뒤 코드가 바뀜. 코드를 읽고 `notes.json` 의 `files[경로].say` 를 고치거나 그대로 맞으면
  `python docs/map/build_map.py --touch <경로…>` 로 확인 표시.
- **설명이 없는 파일**: 머리 주석도 설명도 없는 새 파일. `notes.json` `files` 에 한 줄을 더한다.
- **설명 없는 화면**: App.tsx 에 새 화면이 생김. `notes.json` `screens` 에 더한다.
- **못 읽은 숫자**: 코드가 바뀌어 `build_map.py` 의 `NUMS` 정규식이 못 찾음. 정규식을 고친다.
- 알고리즘 규칙이 바뀌었으면(소식에 `숫자`가 뜨거나 session·scheduler·grading·graduate·model 이 크게 바뀜) `notes.json` 의 `algo` 글도 본다.

고친 뒤 다시 `python docs/map/build_map.py` → 커밋 → `git push origin docs/app-map`.

## 파일

| 파일 | 하는 일 |
|---|---|
| `build_map.py` | 저장소를 읽어 그림. 파일·줄 수·마지막 커밋·머리 주석·화면 목록·핵심 숫자·단어 원본 통계·업데이트 소식은 코드에서 바로 읽음 |
| `notes.json` | 손으로 쓰는 쉬운 설명: 모듈·묶음 이름, 화면, 파일, 알고리즘 그림 글. `{RET_M}` 같은 토큰은 코드 숫자로 바뀜 |
| `map_template.html` | 그림 틀. `/*DATA*/null` 자리에 데이터가 들어감 |
| `state.json` · `news.json` | 지난 실행 상태와 판마다 쌓이는 소식 |

도입검토 스킬 지도(`도입검토/자료/build/skill_map.py`)와 같은 방식이다.
