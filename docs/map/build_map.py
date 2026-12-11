# -*- coding: utf-8 -*-
"""Duo 앱 지도: 저장소를 읽어 앱 구조·알고리즘·데이터 흐름을 HTML 한 장으로 그린다.

실행 (저장소 맨 위에서, Python 3.8 이상):
    python docs/map/build_map.py            # 바뀐 게 있을 때만 새 판을 그림
    python docs/map/build_map.py --force    # 바뀐 게 없어도 다시 그림
    python docs/map/build_map.py --touch src/srs/session.ts ...   # 그 파일 설명을 지금 코드 기준으로 확인했다고 표시

나오는 것 (docs/map/):
    duo-map-YYYYMMDD.html   그날 판 (지난 판은 지우지 않음)
    index.html              가장 최근 판으로 넘겨 주는 작은 문서
    state.json              지난 실행 상태 (소식 계산용)
    news.json               판마다 쌓이는 소식

손으로 쓰는 것: notes.json (모듈·화면·파일의 쉬운 설명, 알고리즘 그림 글). 숫자는 코드에서 읽어 {토큰}에 넣는다.
밖으로 보내는 것 없음. 도입검토 스킬 지도(자료/build/skill_map.py)와 같은 방식."""
import json, re, io, os, sys, subprocess, datetime, collections

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")
HERE = os.path.dirname(os.path.abspath(__file__)).replace("\\", "/")
ROOT = os.path.dirname(os.path.dirname(HERE))
NOTES, STATE, NEWS = HERE + "/notes.json", HERE + "/state.json", HERE + "/news.json"
TEMPLATE = HERE + "/map_template.html"
TODAY = datetime.date.today()


def git(*a):
    r = subprocess.run(["git", "-c", "core.quotepath=off", "-C", ROOT] + list(a), capture_output=True)
    return r.stdout.decode("utf-8", "ignore").strip() if r.returncode == 0 else ""


def read(p):
    try:
        return open(os.path.join(ROOT, p), encoding="utf-8").read()
    except (OSError, UnicodeDecodeError):
        return ""


def load_json(p, fallback):
    try:
        return json.load(open(p, encoding="utf-8"))
    except (OSError, ValueError):
        return fallback


notes = load_json(NOTES, {})

# ---------- 어떤 파일을 지도에 올리나 ----------
SCOPE = ("src/", "scripts/", "data/lexicon/", "android/app/src/main/java/", ".github/workflows/")
SKIP = re.compile(r"(^src/components/ui/|\.generated\.|^src/data/pseudowords\.json$|^data/lexicon/[^/]+\.(txt)$)")
EXT = (".ts", ".tsx", ".mjs", ".js", ".py", ".java", ".yml", ".json", ".jsonl", ".md", ".ps1", ".sh", ".html")
TEST = re.compile(r"\.test\.(ts|tsx|mjs)$")

GROUP_ORDER = ["screens", "srs", "data", "store", "sound", "phone", "fun", "parts", "tools"]
SOUND_LIB = {"bgm.ts", "sfx.ts", "myMusic.ts", "audioTags.ts", "audioSettings.ts", "unzip.ts"}
FUN_COMP = {"KiwiStage.tsx", "clawd.ts", "plant.ts", "looks.ts", "StudyBuddy.tsx", "Confetti.tsx", "Emoji.tsx"}


def group_of(p):
    name = p.rsplit("/", 1)[-1]
    if p.startswith("src/features/") or p in ("src/App.tsx", "src/main.tsx"):
        return "screens"
    if p.startswith("src/srs/"):
        return "srs"
    if p.startswith("src/data/") or p.startswith("data/lexicon/"):
        return "data"
    if p.startswith("src/db/") or p.startswith("src/backup/"):
        return "store"
    if p.startswith("src/speech/") or (p.startswith("src/lib/") and name in SOUND_LIB):
        return "sound"
    if p.startswith("src/native/") or p.startswith("android/"):
        return "phone"
    if p.startswith("src/fun/") or (p.startswith("src/components/") and name in FUN_COMP) or p == "src/lib/weather.ts":
        return "fun"
    if p.startswith("src/components/") or p.startswith("src/lib/"):
        return "parts"
    if p.startswith("scripts/") or p.startswith(".github/"):
        return "tools"
    return "etc"


def branch_of(p, g):
    """그 모듈 안에서 묶을 갈래 이름 (지도 나무의 가운데 칸)"""
    folders = notes.get("folders", {})
    for rx, name in notes.get("branch_rules", []):  # 한 폴더에 파일이 많으면 쓰임새로 다시 나눔
        if re.search(rx, p):
            return "rule:" + name, name
    parts = p.split("/")
    if g == "screens":
        key = "/".join(parts[:3]) if p.startswith("src/features/") else "src"
    elif p.startswith("android/"):
        key = "android"
    elif g == "tools":
        key = "/".join(parts[:2]) if len(parts) > 2 else parts[0]
        if p.startswith(".github/"):
            key = ".github"
    else:
        key = "/".join(parts[:-1])
    return key, folders.get(key, key)


tracked = [p for p in git("ls-files").split("\n") if p]
files = [p for p in tracked if p.startswith(SCOPE) and p.endswith(EXT) and not SKIP.search(p)]
tests = [p for p in files if TEST.search(p)]
files = [p for p in files if not TEST.search(p)]
ui_parts = [p for p in tracked if p.startswith("src/components/ui/")]

# ---------- 파일마다 마지막 커밋 (한 번에) ----------
last = {}
week = collections.Counter()
cut7 = (TODAY - datetime.timedelta(days=7)).isoformat()
cur = None
for line in git("log", "--format=@@%h\t%cs\t%s", "--name-only", "--", *[s.rstrip("/") for s in SCOPE]).split("\n"):
    if line.startswith("@@"):
        h, d, s = (line[2:].split("\t", 2) + ["", ""])[:3]
        cur = {"h": h, "d": d, "s": s[:90]}
    elif line and cur:
        if line not in last:
            last[line] = cur
        if cur["d"] >= cut7:
            week[line] += 1


# ---------- 머리 주석 ----------
def header_of(p, text):
    lines = text.split("\n")
    if p.endswith(".py"):
        m = re.search(r'^\s*(?:#.*\n)*\s*[rub]*"""(.+?)"""', text, re.S)
        if m:
            return tidy(m.group(1))
        com = []
        for l in lines[:12]:
            if l.startswith("#!") or "coding" in l:
                continue
            if l.startswith("#"):
                com.append(l.lstrip("# "))
            elif com:
                break
        return tidy(" ".join(com))
    if p.endswith((".yml", ".sh", ".ps1")):
        com = [l.lstrip("# ") for l in lines[:12] if l.startswith("#") and not l.startswith("#!")]
        return tidy(" ".join(com))
    if not p.endswith((".ts", ".tsx", ".mjs", ".js", ".java")):
        return ""
    i, n = 0, len(lines)
    # 위쪽 // 줄 (import 앞)
    top = []
    while i < n and (lines[i].startswith("//") or not lines[i].strip()):
        if lines[i].startswith("//"):
            top.append(lines[i][2:].strip())
        i += 1
    while i < n:
        l = lines[i]
        if not l.strip():
            i += 1
            continue
        if re.match(r"^(import|package)\b", l) or re.match(r"^export (\*|\{[^}]*\}) from", l):
            if l.rstrip().endswith("{"):  # 여러 줄 import { … } from '…'
                while i < n and not re.search(r"from\s+['\"]", lines[i]):
                    i += 1
            i += 1
            continue
        break
    if i < n and lines[i].lstrip().startswith("/*"):
        j, blk = i, []
        while j < n:
            blk.append(lines[j])
            if "*/" in lines[j]:
                break
            j += 1
        single = len(blk) == 1
        nxt = lines[j + 1] if j + 1 < n else ""
        if single and nxt.strip():
            return tidy(" ".join(top))  # 한 줄짜리 /** */ 가 바로 아래 선언을 설명하면 파일 머리말이 아님
        body = " ".join(re.sub(r"^\s*(/\*\*?|\*/|\*)\s?", "", b).replace("*/", "") for b in blk)
        return tidy(body)
    if top:
        return tidy(" ".join(top))
    # 머리말이 상수 몇 줄 아래에 있는 파일: 위쪽 80줄 안의 첫 여러 줄 설명 (/* 나 /** 만 있는 줄로 시작)
    for j in range(i, min(n, 80)):
        if lines[j].strip() in ("/*", "/**") and not lines[j].startswith(" "):
            blk = []
            for k in range(j + 1, min(n, j + 30)):
                if "*/" in lines[k]:
                    break
                blk.append(re.sub(r"^\s*\*\s?", "", lines[k]))
            return tidy(" ".join(blk))
    return ""


def tidy(s):
    s = re.sub(r"\s+", " ", s or "").strip()
    if len(s) > 220:
        cut = s[:220]
        k = max(cut.rfind(". "), cut.rfind("다 "), cut.rfind(") "))
        s = (cut[: k + 1] if k > 80 else cut) + " …"
    return s


# ---------- 화면 ----------
app = read("src/App.tsx")
screen_ids = re.findall(r"case '([\w-]+)':", app)
screen_file = {}
for sid, comp in re.findall(r"case '([\w-]+)':\s*(?:\n\s*//[^\n]*)*\n\s*return\s*(?:\(\s*)?<(\w+)", app):
    screen_file[sid] = comp
comp_path = {}
for comp, path in re.findall(r"import \{ (?:[\w, ]*?)?(\w+Screen|Home|Study|Pack)(?:[\w, ]*)? \} from '@/([\w/]+)'", app):
    comp_path[comp] = "src/" + path + ".tsx"
for sid in screen_ids:
    if sid not in screen_file:
        m = re.search(r"case '%s':(.{0,200}?)<(\w+)" % re.escape(sid), app, re.S)
        if m:
            screen_file[sid] = m.group(2)
screens = [{"id": "home", "comp": "Home", "file": "src/features/home/Home.tsx"}]
seen = {"home"}
for sid in screen_ids:
    if sid in seen:
        continue
    seen.add(sid)
    comp = screen_file.get(sid, "")
    screens.append({"id": sid, "comp": comp, "file": comp_path.get(comp, "")})
for s in screens:
    s["say"] = notes.get("screens", {}).get(s["id"], "")  # 토큰은 아래 fill 뒤에 채움

# ---------- 코드에서 읽는 숫자 ----------
NUMS = [
    # 키, 파일, 정규식, 이름, 쉬운 뜻
    ("RET_M", "src/srs/scheduler.ts", r"RETENTION[^\n]*meaning: ([\d.]+)", "뜻 카드 목표 기억률", "기억날 확률이 이 아래로 떨어질 즈음 다시 낸다"),
    ("RET_S", "src/srs/scheduler.ts", r"RETENTION[^\n]*spelling: ([\d.]+)", "빈칸·듣기 카드 목표 기억률", "뜻보다 낮게 둬서 덜 자주 낸다 (시간 아끼기)"),
    ("MAX_IV", "src/srs/scheduler.ts", r"maximumInterval = (\d+)", "가장 긴 복습 간격(일)", "아무리 잘 알아도 이 날 수 안에 한 번은 본다"),
    ("STEPS", "src/srs/scheduler.ts", r"learningSteps: \[([^\]]+)\]", "새 카드 다시 보기 단계", "처음 틀리면 같은 판에서 이만큼 뒤에 또 낸다"),
    ("UNLOCK", "src/srs/session.ts", r"UNLOCK_STABILITY = (\d+)", "빈칸·듣기 카드 여는 때(뜻 안정도, 일)", "뜻이 이만큼 버티면 다음 날부터 연다"),
    ("LEECH", "src/srs/session.ts", r"LEECH_LAPSES = (\d+)", "자꾸 잊는 단어 기준(번)", "이만큼 잊으면 표시하고 빈칸·듣기는 쉰다"),
    ("MAX_REV", "src/srs/session.ts", r"MAX_REVIEWS = (\d+)", "하루 복습 상한(장)", "이보다 밀리면 기억률 높은 카드부터"),
    ("ROUND", "src/data/types.ts", r"roundSize: (\d+),", "한 바퀴 새 단어 수(기본)", "이만큼 훑은 뒤 섞어서 떠올린다"),
    ("DAILY_NEW", "src/data/types.ts", r"dailyNew: (\d+),", "하루 새 단어(기본)", "설정에서 바꿀 수 있다"),
    ("KNOWN_STAB", "src/data/types.ts", r"KNOWN_STABILITY_DAYS = (\d+)", "「안다」 기준(뜻 안정도, 일)", "일주일 뒤에도 떠올릴 수 있으면 안다고 센다"),
    ("GOAL_DATE", "src/data/types.ts", r"goalDate: '([\d-]+)'", "단기 목표 날짜", ""),
    ("GOAL_RATIO", "src/data/types.ts", r"goalRatio: ([\d.]+)", "단기 목표 비율", "목표 단어 중 이만큼 알기"),
    ("GOAL_LV", "src/data/types.ts", r"goalLevels: \[([^\]]+)\]", "목표 수준", ""),
    ("GRAD", "src/srs/graduate.ts", r"GRADUATE_DAYS = (\d+)", "「원래 앎」 다음 확인(일)", "확인을 맞힌 아는 단어는 이만큼 뒤에 다시 본다"),
    ("PULL", "src/srs/graduate.ts", r"GOAL_PULL_DAYS = (\d+)", "시험 전 당기기(일)", "목표 날짜를 넘겨 잡힌 빈칸·듣기 카드를 이 안으로 당긴다"),
    ("CHECK_BASE", "src/srs/graduate.ts", r"function checkDaysOf\([^)]*base = (\d+)", "거른 단어 확인까지(일, 기본)", "거르기에서 안다고 한 단어를 이만큼 뒤에 뜻 카드로 확인"),
    ("P_HIGH", "src/srs/model.ts", r"p > ([\d.]+) \? 2 : p >= [\d.]+", "새 단어 알 확률 위 끝", "이보다 높으면 이미 알 듯해서 뒤로"),
    ("P_LOW", "src/srs/model.ts", r"p > [\d.]+ \? 2 : p >= ([\d.]+)", "새 단어 알 확률 아래 끝", "이 사이(조금 어려운 단어)를 먼저 낸다"),
    ("REVIEW_SEC", "src/srs/pace.ts", r"reviewSec: (\d+)", "답 하나에 드는 초(기록 없을 때)", ""),
    ("NEW_SEC", "src/srs/pace.ts", r"newWordSec: (\d+)", "새 단어 하나에 드는 초(기록 없을 때)", ""),
    ("AVAIL", "src/srs/pace.ts", r"availMin: (\d+)", "하루 공부 시간(분, 기록 없을 때)", "복습 시간을 빼고 남는 만큼만 새 단어를 권한다"),
    ("WRONG_RUN", "src/features/study/Study.tsx", r"wrongRun\.current >= (\d+)", "숨 고르기(연달아 틀림, 번)", "이만큼 연달아 틀리면 쉬운 카드를 하나 끼운다"),
    ("COMBO", "src/features/study/Study.tsx", r"combo\.current >= (\d+)", "도전 카드(연달아 맞힘, 번)", "이만큼 연달아 맞히면 어려운 카드를 하나 끼운다"),
    ("MODEL_READY", "src/srs/model.ts", r"ready: n >= (\d+)", "실력 모델이 켜지는 답 수", "이만큼 관찰이 쌓이면 알 확률로 새 단어 순서를 정한다"),
    ("AUTO_MIN", "src/srs/progress.ts", r"AUTO_MIN = (\d+)", "자동 모드 하루 새 단어 최소", ""),
    ("AUTO_MAX", "src/srs/progress.ts", r"AUTO_MAX = (\d+)", "자동 모드 하루 새 단어 최대", ""),
]
nums, num_val, num_bad = [], {}, []
for key, path, rx, name, say in NUMS:
    text = read(path)
    m = re.search(rx, text)
    val = m.group(1).replace("'", "").replace('"', "").replace(" ", "") if m else None
    line = text[: m.start()].count("\n") + 1 if m else 0
    if key in ("RET_M", "RET_S", "GOAL_RATIO") and val:
        val = "%d%%" % round(float(val) * 100)
    if key in ("P_HIGH", "P_LOW") and val:
        val = "%d%%" % round(float(val) * 100)
    if key == "STEPS" and val:
        val = val.replace("m", "분").replace(",", " · ")
    if key == "GOAL_LV" and val:
        val = val.replace(",", "·")
    num_val[key] = val if val is not None else "?"
    if val is None:
        num_bad.append(key)
    nums.append({"k": key, "name": name, "v": val, "say": say, "where": "%s:%d" % (path, line) if m else path})

# DB 판·표
dbsrc = read("src/db/db.ts")
db_ver = max([int(v) for v in re.findall(r"this\.version\((\d+)\)", dbsrc)] or [0])
db_tables = sorted(set(re.findall(r"^\s+(\w+)!: Table<", dbsrc, re.M)))

# 단어 원본 통계
lex = collections.Counter()
lex_path = os.path.join(ROOT, "data/lexicon/words.jsonl")
if os.path.exists(lex_path):
    for l in open(lex_path, encoding="utf-8"):
        try:
            o = json.loads(l)
        except ValueError:
            continue
        lex["total"] += 1
        if any((s or {}).get("ko") for s in o.get("senses") or []):
            lex["ko"] += 1
        if o.get("examples"):
            lex["ex"] += 1
        if (o.get("image") or {}).get("status") == "done":
            lex["img"] += 1
        for k in ("hook", "definition", "collocations", "loan", "story", "etymology", "motion"):
            if o.get(k):
                lex[k] += 1
lex_out = {k: lex[k] for k in ("total", "ko", "ex", "img", "hook", "definition", "collocations", "loan", "story", "etymology", "motion")}
num_val["LEX_TOTAL"] = "{:,}".format(lex["total"])
num_val["DB_VER"] = str(db_ver)

def fill(o):
    """notes 글 속 {토큰} 을 코드에서 읽은 숫자로"""
    if isinstance(o, str):
        return re.sub(r"\{([A-Z_]+)\}", lambda m: num_val.get(m.group(1), m.group(0)), o)
    if isinstance(o, list):
        return [fill(x) for x in o]
    if isinstance(o, dict):
        return {k: fill(v) for k, v in o.items()}
    return o


# 업데이트 소식(앱 안 changelog)
chlog = re.findall(r"id: '([\w-]+)',\s*date: '([^']+)',\s*title: '([^']+)'", read("src/data/changelog.ts"))
changelog = [{"id": a, "date": b, "title": c} for a, b, c in chlog]

# 시험
test_count = sum(len(re.findall(r"^\s*(?:it|test)\(", read(p), re.M)) for p in tests)

# ---------- 파일 목록 + 지난 판과 비교 ----------
state = load_json(STATE, {})
prev_files = state.get("files", {})
fnotes = notes.get("files", {})
rows, now_files = [], {}
for p in sorted(files):
    text = read(p)
    n = text.count("\n") + (1 if text and not text.endswith("\n") else 0)
    g = group_of(p)
    bkey, bname = branch_of(p, g)
    lc = last.get(p, {"h": "", "d": "", "s": ""})
    note = fnotes.get(p, {})
    st = "same"
    if prev_files:
        if p not in prev_files:
            st = "new"
        elif prev_files[p].get("h") != lc["h"] or prev_files[p].get("lines") != n:
            st = "chg"
    # 데이터 파일(.json·.jsonl·.md)은 내용이 늘 바뀌어도 설명(쓰임새)은 그대로라 코드 파일만 본다
    stale = bool(note.get("say") and note.get("at") and note.get("at") != lc["h"] and not p.endswith((".json", ".jsonl", ".md")))
    rows.append({
        "p": p, "g": g, "b": bkey, "bn": bname, "name": p.rsplit("/", 1)[-1], "lines": n,
        "last": lc, "week": week.get(p, 0), "head": header_of(p, text), "say": fill(note.get("say", "")),
        "st": st, "stale": stale, "delta": n - prev_files.get(p, {}).get("lines", n),
    })
    now_files[p] = {"lines": n, "h": lc["h"]}
gone = sorted(set(prev_files) - set(now_files)) if prev_files else []

head = git("log", "-1", "--format=%h\t%cs\t%s").split("\t") + ["", "", ""]
head = {"h": head[0], "d": head[1], "s": head[2][:90]}
branch = git("rev-parse", "--abbrev-ref", "HEAD")
main_h = git("rev-parse", "--short", "origin/main")

for s in screens:
    s["say"] = fill(s["say"])

# ---------- 바뀐 게 있나 ----------
force = "--force" in sys.argv
touch = []
if "--touch" in sys.argv:
    touch = sys.argv[sys.argv.index("--touch") + 1:]
    by = {r["p"]: r for r in rows}
    for p in touch:
        if p in by:
            fnotes.setdefault(p, {})["at"] = by[p]["last"]["h"]
            print("확인 표시:", p, by[p]["last"]["h"])
        else:
            print("지도에 없는 파일:", p)
    notes["files"] = fnotes
    json.dump(notes, open(NOTES, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    sys.exit(0)

notes_mtime = os.path.getmtime(NOTES) if os.path.exists(NOTES) else 0
tmpl_mtime = os.path.getmtime(TEMPLATE)
same_code = state.get("head") == head["h"] and not gone and all(r["st"] == "same" for r in rows)
if same_code and state.get("notes_mtime") == notes_mtime and state.get("tmpl_mtime") == tmpl_mtime and not force:
    print("바뀐 것 없음 (커밋 %s). 새 판을 그리지 않음." % head["h"])
    sys.exit(0)

# ---------- 소식 ----------
news = load_json(NEWS, [])
items = []
if not prev_files:
    items.append({"k": "처음", "t": "첫 지도. 파일 %d개, 화면 %d개, 시험 %d건" % (len(rows), len(screens), test_count)})
else:
    # 지도 자체 커밋·합치기 커밋은 빼고 앱 쪽 커밋만 센다
    ncommit = git("rev-list", "--count", "--no-merges", "%s..%s" % (state.get("head", ""), head["h"]), "--", ".", ":!docs/map") if state.get("head") else ""
    if ncommit and ncommit != "0":
        items.append({"k": "커밋", "t": "지난 판(%s) 뒤로 앱 커밋 %s개" % (state.get("date", "?"), ncommit)})
    for r in rows:
        if r["st"] == "new":
            items.append({"k": "새 파일", "t": "%s — %s" % (r["p"], r["say"] or r["head"] or "설명 아직 없음"), "p": r["p"]})
    for p in gone:
        items.append({"k": "없어짐", "t": p})
    chg = sorted([r for r in rows if r["st"] == "chg"], key=lambda r: -abs(r["delta"]))
    for r in chg[:10]:
        d = r["delta"]
        items.append({"k": "바뀜", "t": "%s (%s줄) — %s" % (r["p"], ("+%d" % d) if d >= 0 else str(d), r["last"]["s"]), "p": r["p"]})
    if len(chg) > 10:
        items.append({"k": "바뀜", "t": "그 밖에 %d개 파일" % (len(chg) - 10)})
    old_nums = state.get("nums", {})
    for k, v in num_val.items():
        if k in old_nums and old_nums[k] != v:
            nm = next((x["name"] for x in nums if x["k"] == k), k)
            items.append({"k": "숫자", "t": "%s: %s → %s" % (nm, old_nums[k], v)})
    top = state.get("changelog_top")
    if top:
        for c in changelog:
            if c["id"] == top:
                break
            items.append({"k": "앱 소식", "t": "%s · %s" % (c["date"], c["title"])})
for k in num_bad:
    items.append({"k": "확인", "t": "숫자 %s 를 코드에서 못 읽음 — build_map.py NUMS 정규식 고치기" % k})
if items:
    stamp = TODAY.isoformat()
    same = next((e for e in news if e.get("date") == stamp), None)
    if same:  # 같은 날 두 번째 판: 그날 소식 위에 더한다
        old = {(i["k"], i["t"]) for i in same["items"]}
        same["items"] = [i for i in items if (i["k"], i["t"]) not in old] + same["items"]
        same["head"] = head["h"]
        news.remove(same)
        news.insert(0, same)
    else:
        news.insert(0, {"date": stamp, "head": head["h"], "items": items})
    news = news[:60]

# ---------- 모듈 묶기 ----------
RULE_NAMES = [n for _, n in notes.get("branch_rules", [])]
FOLDER_KEYS = list(notes.get("folders", {}).keys())


def branch_rank(b):
    """묶음 순서: branch_rules 순서 → folders 적은 순서 → 이름"""
    k = b["key"]
    if k.startswith("rule:") and k[5:] in RULE_NAMES:
        return (0, RULE_NAMES.index(k[5:]), "")
    if k in FOLDER_KEYS:
        return (1, FOLDER_KEYS.index(k), "")
    return (2, 0, k)


gnotes = notes.get("groups", {})
groups = []
for g in GROUP_ORDER + ["etc"]:
    gr = [r for r in rows if r["g"] == g]
    if not gr:
        continue
    bmap = collections.OrderedDict()
    for r in gr:
        bmap.setdefault(r["b"], {"key": r["b"], "name": r["bn"], "files": []})["files"].append(r)
    gn = gnotes.get(g, {"name": "갈래 미정", "say": "새로 생긴 폴더. notes.json groups 에 이름을 붙이기"})
    groups.append({
        "key": g, "name": gn.get("name", g), "say": gn.get("say", ""), "branches": sorted(bmap.values(), key=branch_rank),
        "files": len(gr), "lines": sum(r["lines"] for r in gr), "week": sum(1 for r in gr if r["week"]),
        "tests": sum(1 for t in tests if group_of(t) == g),
    })


code_lines = sum(r["lines"] for r in rows if r["p"].startswith("src/") and r["p"].endswith((".ts", ".tsx")))
D = {
    "date": TODAY.isoformat(), "head": head, "branch": branch, "main": main_h,
    "stats": {
        "screens": len(screens), "files": len(rows), "codeLines": code_lines, "tests": len(tests), "testCases": test_count,
        "words": lex["total"], "dbVer": db_ver, "changelog": len(changelog), "week": sum(1 for r in rows if r["week"]),
    },
    "groups": groups, "screens": screens, "nums": nums, "lex": lex_out, "db": db_tables, "uiParts": len(ui_parts),
    "changelog": changelog[:8], "news": news, "stale": [r["p"] for r in rows if r["stale"]],
    "nosay": [r["p"] for r in rows if not r["say"] and not r["head"]],
    "algo": fill(notes.get("algo", {})), "read": fill(notes.get("read", [])), "intro": fill(notes.get("intro", {})),
}

html = open(TEMPLATE, encoding="utf-8").read().replace("/*DATA*/null", json.dumps(D, ensure_ascii=False))
out = "duo-map-%s.html" % TODAY.strftime("%Y%m%d")
open(HERE + "/" + out, "w", encoding="utf-8").write(html)
open(HERE + "/index.html", "w", encoding="utf-8").write(
    '<!doctype html><meta charset="utf-8"><title>Duo 앱 지도</title>'
    '<meta http-equiv="refresh" content="0; url=%s"><p><a href="%s">%s</a></p>\n' % (out, out, out))
json.dump(news, open(NEWS, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
json.dump({
    "date": TODAY.isoformat(), "head": head["h"], "files": now_files, "nums": num_val,
    "changelog_top": changelog[0]["id"] if changelog else "", "notes_mtime": notes_mtime, "tmpl_mtime": tmpl_mtime,
}, open(STATE, "w", encoding="utf-8"), ensure_ascii=False, indent=0)

print("그림:", "docs/map/" + out, "(%d KB)" % (len(html.encode("utf-8")) // 1024))
print("파일 %d · 화면 %d · 코드 %s줄 · 시험 %d개(%d건) · 단어 %s" % (len(rows), len(screens), "{:,}".format(code_lines), len(tests), test_count, num_val["LEX_TOTAL"]))
print("소식 %d건" % len(items))
for it in items[:20]:
    print("  [%s] %s" % (it["k"], it["t"]))
if D["stale"]:
    print("설명 다시 볼 파일 (코드가 설명 뒤에 바뀜):")
    for p in D["stale"]:
        print("  ", p)
if D["nosay"]:
    print("설명이 없는 파일 (머리 주석도 없음) %d개:" % len(D["nosay"]))
    for p in D["nosay"]:
        print("  ", p)
unknown = [s["id"] for s in screens if not s["say"]]
if unknown:
    print("설명 없는 화면:", ", ".join(unknown))
if num_bad:
    print("못 읽은 숫자:", ", ".join(num_bad))
