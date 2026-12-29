"""GenRank API에서 서비스에 쓸 주제, 질문, 답변을 받는다.

python scripts/fetch.py             측정 주, 측정하는 AI, 주제 보기
python scripts/fetch.py questions   TOPICS에 적은 주제의 질문 목록 받기
python scripts/fetch.py answers     data/questions.csv의 질문 답변 받기 (제외는 건너뜀)
python scripts/fetch.py aliases     받은 답변에 나온 이름의 공식 별칭 받기

키는 .env 또는 환경 변수 GENRANK_API_KEY에서 읽고, 절대 출력하지 않는다.
표준 라이브러리만 쓴다.
"""
import csv
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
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
        except (urllib.error.URLError, TimeoutError) as e:
            raise ApiError(f"{path} 연결 실패: {getattr(e, 'reason', e)}") from None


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
            got.add(slug)
            if r["week_start"] != week:
                print(f"주의: {slug}는 {r['week_start']} 주 답변입니다.")
            save_raw(folder / f"{slug}.json", r)
        print(f"저장 {len(got)}개")
        lost = [s for s in part if s not in got]
        if lost:
            print(f"답변을 받지 못한 질문: {', '.join(lost)}")


def fetch_aliases(week, key):
    """이름 하나당 1회 부른다. 합쳐지거나 지워진 이름은 건너뛴다.

    지수를 많이 모으지 않도록 AI 2곳 이상이 말했는데 한글이 없는 이름만 받는다.
    """
    ids = {}
    for slug in read_slugs():
        file = RAW / week / "answers" / f"{slug}.json"
        if file.exists():
            said = {}
            for r in json.loads(file.read_text(encoding="utf-8"))["responses"]:
                for e in r["entities"]:
                    said.setdefault((e["id"], e["name"]), set()).add(r["model_id"])
            ids.update({
                i: name for (i, name), ais in said.items()
                if len(ais) > 1 and not re.search("[가-힣]", name)
            })
    todo = [i for i in ids if not (RAW / week / "entities" / f"{i}.json").exists()]
    print(f"이름 {len(ids)}개 중 새로 받을 것 {len(todo)}개", flush=True)
    for i in todo:
        try:
            cached_get(week, f"entities/{i}", f"/entities/{i}", key)
        except ApiError as e:
            if not re.search(r"HTTP (301|404|410)\b", str(e)):
                raise
            print(f"건너뜀: {clean(ids[i])}")


COMMANDS = {"topics": fetch_topics, "questions": fetch_questions, "answers": fetch_answers, "aliases": fetch_aliases}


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
        COMMANDS[name](week, key)
    except ApiError as e:
        print(f"오류: {e}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
