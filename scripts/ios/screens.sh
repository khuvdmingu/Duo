#!/bin/bash
# 가상 아이폰 듀오의 바깥 화면과 안쪽 화면에서 앱을 찍는다 (Actions 의 맥에서만).
#   screens.sh <앱> <결과 폴더>
set -uo pipefail
APP=$1 OUT=$2 ID=io.github.khuvdmingu.duo
mkdir -p "$OUT"
fail() { echo "::error::$*"; exit 1; }

DEV=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
ds = [(rt, d["udid"]) for rt, l in json.load(sys.stdin)["devices"].items() for d in l if "Duo" in d["name"]]
print(sorted(ds)[-1][1] if ds else "")')
[ -n "$DEV" ] || fail "가상 아이폰 듀오가 없어요"
xcrun simctl bootstatus "$DEV" -b >/dev/null || fail "가상 아이폰이 안 켜져요"
xcrun simctl list devices | grep "$DEV"
xcrun simctl ui "$DEV" appearance dark
# 듀오의 화면은 둘이다: 바깥 1398x2034, 안쪽 2007x2853. 나머지 번호는 외부 모니터 자리다
IDS=$(xcrun simctl io "$DEV" enumerate 2>/dev/null | awk '/Screen ID:/{id=$3} /Pixel Size:/{gsub(/[{},]/,""); if ($3>1000) print id":"$3}' | sort -u)
echo "화면: $IDS"
[ -n "$IDS" ] || fail "화면 번호를 못 읽었어요"

xcrun simctl install "$DEV" "$APP" || fail "설치가 안 돼요"
shots() {
  for d in $IDS; do
    xcrun simctl io "$DEV" screenshot --display="${d%:*}" "$OUT/$1-${d#*:}.png" >/dev/null 2>&1 || echo "$1 ${d#*:} 못 찍음"
  done
}
xcrun simctl launch "$DEV" $ID || fail "앱이 안 열려요"
sleep 8; shots 1-open
sleep 25; shots 2-ready
xcrun simctl spawn "$DEV" launchctl list | grep -q "$ID" || fail "앱이 켜졌다가 꺼졌어요"

# 접고 펼치기는 simctl 에 없어 Simulator 의 메뉴로 해 본다. 못 해도 위에서 찍은 것은 남는다
SIM=$(ls -d "$(xcode-select -p)"/Applications/*.app | grep -iE 'simulator|device' | head -1)
open "$SIM" && sleep 12
PROC=$(basename "$SIM" .app)
menu() { perl -e 'alarm 20; exec @ARGV' osascript -e "tell application \"System Events\" to tell process \"$PROC\" to $1" 2>&1; }
echo "Device 메뉴: $(menu 'get name of menu items of menu 1 of menu bar item "Device" of menu bar 1')"
for m in Fold Unfold "Toggle Fold" Close Open "Fold Device" "Unfold Device"; do
  menu "click menu item \"$m\" of menu 1 of menu bar item \"Device\" of menu bar 1" >/dev/null || continue
  echo "메뉴 '$m' 누름"; sleep 6; shots "3-$m"; break
done
N=$(ls "$OUT" | wc -l | tr -d ' ')
[ "$N" -gt 0 ] || fail "화면을 하나도 못 찍었어요"
echo "::notice title=화면::$(xcrun simctl list devices | grep "$DEV" | xargs), 그림 ${N}장: $(ls "$OUT" | tr '\n' ' ')"
