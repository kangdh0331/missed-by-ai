"""받은 답변을 모아 화면용 JSON을 만든다. API를 부르지 않는다.

python scripts/build_data.py             확정한 질문만 → web/data/items.json
python scripts/build_data.py --preview   후보까지 포함 → web/data/items.preview.json (커밋 안 함)
"""
import csv
import html
import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DROP = "제외"
AIS = {  # model_id → 화면에서 쓰는 짧은 id와 이름
    "openai/gpt-6-luna": ("gpt", "GPT"),
    "anthropic/claude-haiku-5.5": ("claude", "Claude"),
    "google/gemini-3.5-flash-lite": ("gemini", "Gemini"),
    "serpapi/google-ai-overview": ("google", "구글 AI 개요"),
    "serpapi/naver-ai-overview": ("naver", "네이버 AI 브리핑"),
    "serpapi/naver-ai-mode": ("navertab", "네이버 AI 탭"),
}


class DataError(Exception):
    pass


def bare(name):
    """뒤에 붙은 괄호 설명을 뗀다: '이름 (브랜드)' → '이름'"""
    return re.sub(r"\s*[(\[（].*$", "", name).strip() or name


def show_name(name, aliases):
    """한글이 없으면 공식 별칭 중 가장 흔한 한글 표기를 쓴다. 모델 숫자가 다르면 쓰지 않는다."""
    if re.search("[가-힣]", name):
        return bare(name)
    digits = re.findall(r"\d+", bare(name))
    korean = Counter(
        bare(a) for a in aliases
        if re.search("[가-힣]", bare(a)) and re.findall(r"\d+", bare(a)) == digits
    )
    return max(korean, key=lambda a: (korean[a], len(a), a)) if korean else bare(name)


def also(names, official, ids, shown):
    """붙여 넣은 글에서 이 답을 찾을 때 쓸 다른 표기. 띄어쓰기와 기호만 다른 것은 뺀다."""
    out, seen = [], {re.sub(r"[\W_]", "", shown).lower()}
    for n in [*names, *(html.unescape(x) for i in ids for x in official.get(i, []))]:
        key = re.sub(r"[\W_]", "", n).lower()
        if key and key not in seen:
            seen.add(key)
            out.append(n)
    return out


def read_csv(path):
    if not path.exists():
        return []
    with path.open(encoding="utf-8-sig", newline="") as f:
        return [{k: (v or "").strip() for k, v in row.items()} for row in csv.DictReader(f)]


def make_item(row, result, order, official, same):
    """order: AI id 순서. official: 이름 id → 공식 별칭. same: 이름 id → 합칠 id 또는 '제외'."""
    ok = [r for r in result["responses"] if r["status"] == "ok"]
    found = {}
    for r in ok:
        for e in r["entities"]:
            i = same.get(e["id"], e["id"])
            if i == DROP:
                continue
            a = found.setdefault(i, {"names": {}, "by": set(), "ranks": []})
            a["names"][e["id"]] = html.unescape(e["name"])
            a["by"].add(r["model_id"])
            a["ranks"].append(e.get("rank") or 99)
    answers = []
    for i, a in found.items():
        name = a["names"].get(i) or next(iter(a["names"].values()))
        shown = show_name(name, [html.unescape(x) for x in official.get(i, [])])
        answers.append({
            "name": shown,
            "_full": name,
            "by": sorted(order.index(m) for m in a["by"]),
            "also": also(a["names"].values(), official, a["names"], shown),
            "_rank": sum(a["ranks"]) / len(a["ranks"]),
        })
    same_name = Counter(a["name"] for a in answers)
    for a in answers:
        if same_name[a["name"]] > 1:
            a["name"] = a["_full"]
    for a in answers:
        del a["_full"]
    answers.sort(key=lambda a: (-len(a["by"]), a.pop("_rank"), a["name"]))
    asked = sorted(order.index(m) for m in {r["model_id"] for r in ok})
    if len(asked) < 4 or sum(len(a["by"]) > 1 for a in answers) < 3:
        raise DataError(f"{row['slug']}: AI들의 답이 너무 적게 겹쳐서 쓸 수 없습니다.")
    return {
        "slug": row["slug"],
        "item": row["item"],
        "group": row["group"],
        "text": row["text"],
        "category": row["category"],
        "week": result["week_start"],
        "asked": asked,
        "answers": answers,
    }


def latest(raw, name):
    files = sorted(raw.glob(f"*/{name}"))
    return json.loads(files[-1].read_text(encoding="utf-8")) if files else None


def build(root, preview):
    raw = root / "data" / "raw"
    models = latest(raw, "models.json")
    if not models:
        raise DataError("먼저 python scripts/fetch.py를 실행하세요.")
    order = [m["model_id"] for m in models["models"]]
    unknown = [m for m in order if m not in AIS]
    if unknown:
        raise DataError(f"새로운 AI가 있습니다. AIS에 추가하세요: {', '.join(unknown)}")
    allowed = {"확정", "후보"} if preview else {"확정"}
    rows = [r for r in read_csv(root / "data" / "questions.csv") if r["status"] in allowed]
    unchecked = [r["item"] for r in rows if not preview and not r["checked_by"]]
    if unchecked:
        raise DataError(f"확정인데 checked_by가 비어 있습니다: {', '.join(unchecked)}")
    same = {
        e["entity_id"]: e["same_as"] for e in read_csv(root / "data" / "aliases.csv")
        if e["same_as"] and (preview or e["checked_by"])
    }
    official = {}
    for f in sorted(raw.glob("*/entities/*.json")):
        official[f.stem] = json.loads(f.read_text(encoding="utf-8"))["entity"].get("aliases") or []
    items = []
    for row in rows:
        result = latest(raw, f"answers/{row['slug']}.json")
        if not result:
            raise DataError(f"{row['slug']}: 답변이 없습니다. fetch.py answers를 실행하세요.")
        items.append(make_item(row, result, order, official, same))
    out = root / "web" / "data" / ("items.preview.json" if preview else "items.json")
    out.parent.mkdir(parents=True, exist_ok=True)
    ais = [{"id": AIS[m][0], "name": AIS[m][1]} for m in order]
    data = {"preview": preview, "ais": ais, "items": items}
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    return out, items


def main(argv):
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        out, items = build(ROOT, "--preview" in argv)
    except DataError as e:
        print(f"오류: {e}")
        return 1
    print(f"질문 {len(items)}개 → {out.relative_to(ROOT)} ({out.stat().st_size // 1024}KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
