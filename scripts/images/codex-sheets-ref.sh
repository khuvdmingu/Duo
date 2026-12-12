#!/bin/bash
# 코덱스 한 번 실행에 2x2 판 여러 장 (고정 비용 약 15,000토큰을 나눠 내기 위해 6장씩)
#   codex-sheets.sh <장 수> <결과 접두사> <프롬프트.txt>   → 접두사-1.png, 접두사-2.png … (그린 순서)
#   환경 변수: CODEX=codex.exe 경로 (코덱스 앱 폴더에서 보조 exe 4개와 함께 복사한 것), MODEL, ASPECT
#   로그: <결과 접두사 폴더>/codex.log
CODEX="${CODEX:?CODEX 경로가 필요하다}"
MODEL="${MODEL:-gpt-6.2-sol}"
ASPECT="${ASPECT:-4:3 landscape}"
n=$1; prefix=$(realpath -m "$2"); prompt=$(realpath "$3"); shift 3
imgs=(); for f in "$@"; do imgs+=(-i "$(cygpath -m "$(realpath "$f")")"); done
log="$(dirname "$prefix")/codex.log"
work=$(mktemp -d "${TMPDIR:-/tmp}/codex-img.XXXX")
{
  echo "Call the built-in image_gen tool directly (built-in mode — not the CLI, no API key). Make exactly $n separate images, one per SHEET described below, in that order, one tool call per image. Each image: aspect ratio $ASPECT, at the largest size the tool allows for that ratio."
  (( ${#imgs[@]} )) && echo "The attached image is the character reference: copy the character exactly (shape, proportions, colors, line style) in every panel."
  echo "Do NOT run any shell commands: do not read skill files, do not copy, move, open or inspect the results. After all $n images are generated, reply with the single word DONE and stop."
  echo
  echo "Image prompts (use verbatim, the shared style applies to every sheet):"
  cat "$prompt"
} > "$work/task.txt"
start=$(date +%s)
"$CODEX" exec -m "$MODEL" -c model_reasoning_effort='"low"' --skip-git-repo-check --sandbox read-only \
  -C "$(cygpath -m "$work")" "${imgs[@]}" - < "$work/task.txt" > "$log" 2>&1
sec=$(( $(date +%s) - start ))
sid=$(grep -m1 "session id:" "$log" | awk '{print $3}')
i=0
for g in $(ls -tr "$HOME/.codex/generated_images/$sid"/*.png 2>/dev/null); do i=$((i+1)); cp "$g" "$prefix-$i.png"; done
tok=$(grep -A1 "tokens used" "$log" | tail -1)
if grep -qi "usage limit" "$log"; then echo "LIMIT $i ${sec}s $tok"; exit 2; fi
echo "OK $i ${sec}s $tok"
