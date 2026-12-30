"""GenRank API에서 서비스에 쓸 주제, 질문, 답변을 받는다.

python scripts/fetch.py             측정 주, 측정하는 AI, 주제 보기
python scripts/fetch.py questions   TOPICS에 적은 주제의 질문 목록 받기
python scripts/fetch.py answers     data/questions.csv의 질문 답변 받기 (제외는 건너뜀)
python scripts/fetch.py previous    같은 질문의 지난주 답변 받기 (새로 나온 답을 찾는 데 쓴다)
python scripts/fetch.py aliases     받은 답변에 나온 이름의 공식 별칭 받기

키는 .env 또는 환경 변수 GENRANK_API_KEY에서 읽고, 절대 출력하지 않는다.
표준 라이브러리만 쓴다.
"""
import csv
import html
import http.client
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
BASE = "https://www.genrank.com/api/v2"
TOP_TOPICS = 80  # 화면에 보여줄 주제 수. 전체는 data/raw/에 있다.
# CLAUDE.md 5번에서 쓰지 않기로 한 주제. 상위 주제가 걸리면 하위 주제도 뺀다.
BLOCKED = (
    "medical", "health", "dental", "clinic", "hospital", "pharma",
    "financ", "insurance", "loan", "bank", "invest", "legal", "lawyer",
    "politic", "adult", "gambl", "casino", "alcohol", "liquor", "tobacco", "vape",
    "crypto", "spirits", "whisky",
    "의료", "건강", "병원", "의원", "치과", "성형", "피부과", "약국", "의약",
    "금융", "보험", "대출", "은행", "투자", "증권", "법률", "변호사",
    "정치", "성인", "도박", "주류", "담배", "와인", "맥주", "소주",
    "암호화폐", "가상자산", "코인", "위스키", "증류주",
)
# 값이 나가서 사기 전에 한 번 더 확인할 만한 주제
TOPICS = (
    "products-home-vacuums",
    "products-home-air",
    "products-home-water-purifiers",
    "products-home-coffee-machines",
    "products-home-mattresses",
    "products-home-appliances-small",
    "products-home-appliances-major",
    "products-home-furniture",
    "products-electronics-audio",
    "products-electronics-phones",
    "products-electronics-computers",
    "products-electronics-tvs",
    "products-electronics-wearables",
    "products-electronics-power",
    "products-electronics-peripherals",
    "products-beauty-hair-tools",
    "products-beauty-suncare",
    "products-beauty-toothbrushes",
    "products-baby-strollers",
    "products-pets-tech",
    "products-sports-running",
    "products-sports-camping",
    "products-fashion-luggage",
    "products-electronics-cameras",
    "products-electronics-gaming",
    "products-electronics-smarthome",
    "products-electronics-projectors",
    "products-electronics-printers",
    "products-electronics-networking",
    "products-electronics-speakers",
    "products-electronics-ereaders",
    "products-electronics-storage",
    "products-home-bidets",
    "products-home-bedding",
    "products-home-cookware",
    "products-baby-nursery",
    "products-baby-carriers",
    "products-baby-safety",
    "products-sports-fitness",
    "products-sports-cycling",
    "products-sports-golf",
    "products-vehicles-accessories",
    "products-vehicles-micromobility",
    "products-beauty-devices",
    "products-electronics-drones",
    "products-electronics-phone-accessories",
    "products-fashion-backpacks",
    "products-home-tools",
    "products-home-grills",
    "products-home-lighting",
    "products-home-bath-fixtures",
    "products-home-tableware",
    "products-home-storage",
    "products-beauty-grooming",
    "products-beauty-epilators",
    "products-beauty-oral",
    "products-baby-feeding",
    "products-baby-educational-toys",
    "products-baby-toys",
    "products-pets-beds",
    "products-pets-grooming",
    "products-pets-walking",
    "products-music",
    "products-sports-racquet",
    "products-sports-winter",
    "products-sports-water",
    "products-sports-fishing",
    "products-vehicles-tires",
    "products-vehicles-cars",
    "products-vehicles-suvs",
    "products-vehicles-ev",
    "products-vehicles-kei",
    "products-vehicles-minivans",
    "products-vehicles-motorcycles",
    "products-fashion-shoes",
    "products-fashion-boots",
    "products-fashion-sandals",
    "products-fashion-dress-shoes",
    "products-fashion-outerwear",
    "products-fashion-watches",
    "products-fashion-eyewear",
    "products-fashion-bags",
    "products-fashion-wallets",
    "products-fashion-activewear",
    "products-fashion-golfwear",
    "products-fashion-denim",
    "products-fashion-suits",
    "products-beauty-fragrance",
    "products-beauty-haircare",
    "products-beauty-hair-treatments",
    "products-beauty-base-makeup",
    "products-beauty-cleansing",
    "products-beauty-moisturizer",
    "products-beauty-serum",
    "products-beauty-toner",
    "products-beauty-mens",
    "products-beauty-masks",
    "products-beauty-lip",
    "products-beauty-body-lotion",
    "products-pets-dog-food",
    "products-pets-cat-food",
    "products-baby-diapering",
    "products-baby-formula",
    "products-baby-care",
    "products-baby-boardgames",
    "products-food-coffee",
    "products-food-instant",
    "products-food-tea",
    "products-food-water",
    "products-food-dairy",
    "products-home-cleaning",
    "products-home-paper",
    "products-home-garden",
    "products-office-pens",
    "products-sports-team",
)
BATCH = 50  # /questions/results 한 번에 부를 수 있는 질문 수
MAX_TRIES = 4
MAX_WAIT = 120  # 초. 이보다 오래 기다리라고 하면 멈춘다.


class ApiError(Exception):
    pass


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """다른 주소로 키가 따라가지 않도록 자동 이동을 막는다."""

    def redirect_request(self, *args, **kwargs):
        return None


_opener = urllib.request.build_opener(_NoRedirect)


def load_key():
    key = os.environ.get("GENRANK_API_KEY", "").strip()
    env = ROOT / ".env"
    if not key and env.exists():
        for line in env.read_text(encoding="utf-8-sig").splitlines():
            name, sep, value = line.partition("=")
            if sep and name.strip() == "GENRANK_API_KEY":
                key = value.strip().strip("\"'")
    if not key:
        raise ApiError(".env에 GENRANK_API_KEY가 없습니다.")
    if not key.isascii() or any(c.isspace() for c in key):
        raise ApiError("GENRANK_API_KEY 형식이 이상합니다. 공백이나 한글이 섞였는지 확인하세요.")
    return key


def _wait_seconds(headers):
    try:
        return max(1, int(headers.get("Retry-After", "")))
    except ValueError:
        return 10


def api_get(path, key, **params):
    """GET 요청 하나. 429(분당 한도)와 503은 Retry-After만큼 기다렸다 다시 부른다."""
    url = f"{BASE}{path}?{urllib.parse.urlencode({'language': 'ko', **params})}"
    req = urllib.request.Request(
        url, headers={"Authorization": f"Bearer {key}", "Accept": "application/json"}
    )
    for attempt in range(1, MAX_TRIES + 1):
        try:
            with _opener.open(req, timeout=30) as res:
                body = json.loads(res.read().decode("utf-8"))
                day = res.headers.get("X-Quota-Remaining", "?")
                month = res.headers.get("X-Quota-Month-Remaining", "?")
                print(f"[API] {path} 성공. 남은 횟수: 오늘 {day}, 이번 달 {month}")
                return body
        except urllib.error.HTTPError as e:
            try:
                info = json.loads(e.read().decode("utf-8"))
            except ValueError:
                info = {}
            code = info.get("code", "") if isinstance(info, dict) else ""
            wait = _wait_seconds(e.headers)
            retry = e.code == 503 or (e.code == 429 and code != "QUOTA_EXCEEDED")
            if not retry or attempt == MAX_TRIES or wait > MAX_WAIT:
                raise ApiError(f"{path} 실패: HTTP {e.code} {code}") from None
            print(f"[API] {path} HTTP {e.code}. {wait}초 기다립니다.")
            time.sleep(wait)
        except (OSError, http.client.HTTPException, ValueError) as e:
            # 연결이 끊기거나 응답이 잘린 경우. 잠깐 뒤에 다시 부른다.
            if attempt == MAX_TRIES:
                raise ApiError(f"{path} 연결 실패: {getattr(e, 'reason', e)}") from None
            print(f"[API] {path} 연결이 끊겼습니다. 다시 부릅니다.")
            time.sleep(attempt * 2)


def cached_get(week, name, path, key, /, **params):
    """같은 주에 받은 응답이 data/raw/에 있으면 다시 받지 않는다."""
    file = RAW / week / f"{name}.json"
    if file.exists():
        print(f"[저장본] {path} 다시 받지 않음")
        return json.loads(file.read_text(encoding="utf-8"))
    body = api_get(path, key, **params)
    save_raw(file, body)
    return body


def save_raw(file, body):
    file.parent.mkdir(parents=True, exist_ok=True)
    tmp = file.with_suffix(".tmp")
    tmp.write_text(json.dumps(body, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(file)


def latest_week(runs):
    weeks = [r["week_start"] for r in runs if r.get("status") == "completed"]
    if not weeks:
        raise ApiError("완료된 전국 측정 주가 없습니다.")
    return max(weeks)


def week_before(week):
    return (date.fromisoformat(week) - timedelta(days=7)).isoformat()


def clean(text):
    return html.unescape(text or "")


def is_blocked(text):
    return any(w in text.lower() for w in BLOCKED)


def usable_topics(categories):
    """질문이 있는 가장 아래 주제를 (쓸 만한 것, 뺀 것)으로 나눈다."""
    by_key = {c["key"]: c for c in categories}
    parents = {c.get("parent_key") for c in categories}

    def blocked(c):
        seen = set()
        while c and c["key"] not in seen:
            seen.add(c["key"])
            if is_blocked(f"{c['key']} {clean(c.get('name_ko'))}"):
                return True
            c = by_key.get(c.get("parent_key"))
        return False

    leaves = [c for c in categories if c["key"] not in parents and (c.get("questions") or 0) > 0]
    leaves.sort(key=lambda c: (-c["questions"], c["key"]))
    return [c for c in leaves if not blocked(c)], [c for c in leaves if blocked(c)]


def report(models, body):
    print(f"\n## 측정하는 AI: {len(models)}곳")
    for m in models:
        print(f"- {m.get('name')} ({m.get('provider')}, {m['model_id']})")

    categories = body["categories"]
    names = {c["key"]: clean(c.get("name_ko")) for c in categories}
    good, bad = usable_topics(categories)
    print(f"\n## 주제: 쓸 만한 것 {len(good)}개, 민감해서 뺀 것 {len(bad)}개")
    if body.get("total", 0) > len(categories):
        print(f"주의: 전체 {body['total']}개 중 {len(categories)}개만 받았습니다.")
    if len(good) > TOP_TOPICS:
        print(f"질문이 많은 {TOP_TOPICS}개만 표시합니다.")
    print("\n| 상위 주제 | 주제 | key | 질문 수 |")
    print("|---|---|---|---|")
    for c in good[:TOP_TOPICS]:
        parent = names.get(c.get("parent_key")) or "-"
        print(f"| {parent} | {clean(c.get('name_ko'))} | {c['key']} | {c['questions']} |")


def fetch_topics(week, key):
    models = cached_get(week, "models", "/models", key)["models"]
    report(models, cached_get(week, "categories", "/categories", key, limit=1000))


def fetch_questions(week, key):
    """주제마다 1회 부른다. 실패한 주제는 알리고 다음으로 넘어간다."""
    failed = []
    for topic in TOPICS:
        try:
            body = cached_get(week, f"questions/{topic}", f"/categories/{topic}/questions", key, limit=200)
        except ApiError as e:
            if "NOT_FOUND" not in str(e):
                raise
            failed.append(topic)
            continue
        rows = [
            q for q in body["questions"]
            if q.get("status") == "active" and not q.get("region_id") and not is_blocked(q["text"])
        ]
        print(f"\n## {topic}: {len(rows)}개")
        for q in rows:
            print(f"- {clean(q['text'])}  [{q['slug']}]")
    if failed:
        print(f"\n없는 주제: {', '.join(failed)}")


def read_slugs():
    file = ROOT / "data" / "questions.csv"
    if not file.exists():
        raise ApiError("data/questions.csv가 없습니다.")
    with file.open(encoding="utf-8-sig", newline="") as f:
        slugs = [r["slug"].strip() for r in csv.DictReader(f) if r["status"].strip() != "제외"]
    bad = [s for s in slugs if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", s)]
    if bad:
        raise ApiError(f"slug 형식이 이상합니다: {', '.join(bad)}")
    return list(dict.fromkeys(slugs))


def fetch_answers(week, key):
    """받지 않은 질문만 부른다. 반환된 질문 1개마다 1회로 센다."""
    folder = RAW / week / "answers"
    slugs = read_slugs()
    todo = [s for s in slugs if not (folder / f"{s}.json").exists()]
    print(f"질문 {len(slugs)}개 중 새로 받을 것 {len(todo)}개")
    for i in range(0, len(todo), BATCH):
        part = todo[i:i + BATCH]
        body = api_get("/questions/results", key, slugs=",".join(part))
        got = set()
        for r in body["results"]:
            slug = r["question"]["slug"]
            if slug not in part:
                continue
            # 아직 측정하지 않은 질문은 저장하지 않는다. 저장하면 같은 주에 다시 받지 않는다.
            if not r.get("week_start"):
                continue
            got.add(slug)
            if r["week_start"] != week:
                print(f"주의: {slug}는 {r['week_start']} 주 답변입니다.")
            save_raw(folder / f"{slug}.json", r)
        print(f"저장 {len(got)}개")
        lost = [s for s in part if s not in got]
        if lost:
            print(f"답변을 받지 못한 질문: {', '.join(lost)}")


def fetch_previous(week, key):
    """질문 하나당 1회 부른다. 지난주에 측정하지 않은 질문은 건너뛴다."""
    before = week_before(week)
    for slug in read_slugs():
        try:
            cached_get(before, f"answers/{slug}", f"/questions/{slug}/results", key, week=before)
        except ApiError as e:
            if "NOT_FOUND" not in str(e) and "WEEK_NOT_MEASURED" not in str(e):
                raise
            print(f"지난주 답 없음: {slug}")


def plain(name):
    """띄어쓰기와 기호를 뺀 이름"""
    return re.sub(r"[\W_]", "", html.unescape(name)).lower()


def known_names(file):
    """지금 화면 자료에 있는 이름들. 질문 → {이름: 그 제품의 모든 표기}. 화면에 쓰는 이름을 맨 앞에 둔다."""
    out = {}
    if file.exists():
        for item in json.loads(file.read_text(encoding="utf-8"))["items"]:
            names = out.setdefault(item.get("slug"), {})
            for a in item.get("answers", []):
                every = [a["name"], *a.get("also", [])]
                for n in every:
                    names.setdefault(plain(n), every)
            # '그랜드 세이코'의 다른 표기에 '세이코'가 있어도 '세이코'는 그 답의 것이다.
            for a in item.get("answers", []):
                names[plain(a["name"])] = [a["name"], *a.get("also", [])]
    return out


# 하루 한도 1,000회에서 물건마다 많으면 2회씩 쓰고 남는 만큼. 다 못 받은 이름은 다음에 이어서 받는다.
MAX_ALIASES = 300


def fetch_aliases(week, key, most=None):
    """이름 하나당 1회 부른다. 합쳐지거나 지워진 이름은 건너뛴다.

    AI 2곳 이상이 말한 이름만, 한글이 없는 이름과 여러 AI가 말한 이름부터 받는다.
    화면 자료에 다른 표기가 이미 있는 이름은 다시 받지 않는다(build_data.py의 known_names가 그대로 쓴다).
    """
    ids, votes = {}, {}
    known = known_names(ROOT / "web" / "data" / "items.json")
    for slug in read_slugs():
        file = RAW / week / "answers" / f"{slug}.json"
        if file.exists():
            said = {}
            for r in json.loads(file.read_text(encoding="utf-8"))["responses"]:
                for e in r["entities"]:
                    said.setdefault((e["id"], e["name"]), set()).add(r["model_id"])
            for (i, name), ais in said.items():
                spellings = known.get(slug, {}).get(plain(name), [])
                if len(ais) > 1 and len(spellings) < (2 if re.search("[가-힣]", name) else 1):
                    ids[i] = name
                    votes[i] = max(votes.get(i, 0), len(ais))
    have = {f.stem for f in RAW.glob("*/entities/*.json")}
    left = sorted((i for i in ids if i not in have), key=lambda i: (bool(re.search("[가-힣]", ids[i])), -votes[i]))
    todo = left[:most or MAX_ALIASES]
    print(f"이름 {len(ids)}개 중 새로 받을 것 {len(todo)}개, 다음으로 미룬 것 {len(left) - len(todo)}개", flush=True)
    for i in todo:
        try:
            cached_get(week, f"entities/{i}", f"/entities/{i}", key)
        except ApiError as e:
            if not re.search(r"HTTP (301|404|410)\b", str(e)):
                raise
            print(f"건너뜀: {clean(ids[i])}")


COMMANDS = {"topics": fetch_topics, "questions": fetch_questions, "answers": fetch_answers,
            "previous": fetch_previous, "aliases": fetch_aliases}


def main(argv=()):
    sys.stdout.reconfigure(encoding="utf-8")
    name = argv[0] if argv else "topics"
    if name not in COMMANDS:
        print(f"모르는 명령입니다. 쓸 수 있는 명령: {', '.join(COMMANDS)}")
        return 2
    try:
        key = load_key()
        # 새 주가 완료됐는지 알아야 하므로 /runs만은 매번 부른다.
        week = latest_week(api_get("/runs", key, scope="national")["runs"])
        print(f"최신 전국 측정 주: {week}")
        COMMANDS[name](week, key, *map(int, argv[1:2]))
    except ApiError as e:
        print(f"오류: {e}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
