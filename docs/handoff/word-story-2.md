# 두 컷 그림 더하기 (feat/word-story-2, 12/23 첫 묶음)

- **새 단어 310개**(B2, C1 동사). 두 컷 단어는 428개에서 738개가 됐다.
- **늘어난 용량 9.8MB**: `public/img/story` 620장. 앱 코드는 바꾸지 않았다(기존 `Word.story` 와 MotionImage 가 그대로 받는다).
- **확인한 방법**: 확인판으로 312단어를 모두 눈으로 보고, 뜻이 약한 둘(bleed, haunt)은 뺐다. main 3eaafc588 위에서 validate 문제 0건, tsc 통과, 시험 592개 통과, 앱 자료가 가리키는 두 컷 파일이 모두 있음.
- **확인 못 한 것(폰에서 볼 것)**: 앱 화면에서 두 컷이 넘어가는 모습은 이번에 열어 보지 않았다. 단어 상세에서 structure, exclude, collapse 를 열어 두 장면이 차례로 나오는지, 새 그림이 안 보이는 단어가 없는지.
- 장면 글: `data/inbox/story/p14~p16-verbs-*.tsv` (코덱스 sol). 이 중 아직 그리지 않은 단어와 다음 묶음(B1 동사, 추상명사, 형용사)은 이 세션의 `work/Duo-story` 에 대기열로 있고, 다음 통합 때 넘긴다.

## 둘째 묶음 (12/23 저녁)

- **새 단어 424개**(남은 B2, C1 동사, B1 동사, 추상명사). 두 컷 단어는 738개에서 1,162개가 됐다. 지난번에 뺀 bleed, haunt 도 장면을 고쳐 넣었다.
- **늘어난 용량 약 13MB**: `public/img/story` 848장. 앱 코드는 바꾸지 않았다.
- **확인한 방법**: 확인판으로 430단어를 모두 눈으로 보고 뜻이 약한 여섯(assume, heighten, convey, tension, revelation, implication)은 뺐다. main 2d2d25760 위에서 validate 문제 0건, tsc 통과, 시험 611개 통과, 두 컷 파일 빠진 것 없음.
- **확인 못 한 것(폰에서 볼 것)**: 앱 화면에서 두 컷이 넘어가는 모습. 단어 상세에서 overturn, betray, compromise 를 열어 두 장면이 차례로 나오는지.
- **대기열 300단어**(형용사, 부사와 남은 명사, 다시 쓴 여섯)는 `words.jsonl` 에 `queued` 로 같이 들어 있다. `build-words` 는 그림 파일이 있는 단어만 앱에 넣으므로 화면에는 나오지 않는다. 장면 글은 `data/inbox/story/p17~p22`.
