"""받은 답변을 모아 화면용 JSON을 만든다. API를 부르지 않는다.

python scripts/build_data.py             확정한 질문만 → web/data/items.json
python scripts/build_data.py --preview   후보까지 포함 → web/data/items.preview.json (커밋 안 함)
"""
import csv
import html
import json
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

from fetch import known_names, plain, week_before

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


def is_new(i, names, before, same):
    """지난주에 어떤 AI도 말하지 않은 답인지. 표기나 묶음만 다른 이름을 새 답으로 세지 않는다."""
    old = [(same.get(e["id"], e["id"]), plain(e["name"]))
           for r in before["responses"] if r["status"] == "ok" for e in r["entities"]]
    mine = [n for n in map(plain, names) if n]
    return bool(old) and not any(i == j or m in n or (re.search(r"\d", n) and n in m) for j, n in old for m in mine)


def match_weeks(answers, before, official, same):
    """지난주 답과 이번 주 답을 잇는다. id나 이름이 같은 것만 같은 답으로 본다.

    answers의 답마다 지난주에 말한 AI 수(was)를 붙이고, 지난주 답마다 (이름들, 그때 말한 AI, 이번 주에 말한 AI, 공식 별칭)을 돌려준다.
    """
    old = {}
    for r in before["responses"]:
        if r["status"] == "ok":
            for e in r["entities"]:
                i = same.get(e["id"], e["id"])
                if i != DROP:
                    a = old.setdefault(i, {"names": [], "by": set()})
                    a["names"].append(html.unescape(e["name"]))
                    a["by"].add(r["model_id"])
    now = [(a, a["_ids"], {plain(n) for n in [a["name"], a["_full"], *a["also"]]} - {""}) for a in answers]
    pairs = []
    for i, o in old.items():
        names = {plain(n) for n in [*o["names"], *official.get(i, [])]}
        hits = [a for a, ids, mine in now if i in ids or names & mine]
        for a in hits:
            a["_was"] = a.get("_was", set()) | o["by"]
        pairs.append((o["names"], o["by"], set().union(*(a["by"] for a in hits)), official.get(i, [])))
    for a in answers:
        if a.get("_was"):
            a["was"] = len(a["_was"])
        a.pop("_was", None)
    return pairs


def find_gone(pairs, answers):
    """지난주에는 AI 두 곳 이상이 말했는데 이번 주에는 어디에도 없는 답. 이름이 조금이라도 겹치면 사라졌다고 하지 않는다."""
    mine = [n for a in answers for n in map(plain, [a["name"], a["_full"], *a["also"]]) if n]
    gone = []
    for names, by, again, ids_official in pairs:
        old = [n for n in map(plain, names) if n]
        if len(by) > 1 and not again and not any(o in m or m in o for o in old for m in mine):
            gone.append({"name": show_name(names[0], [html.unescape(x) for x in ids_official]), "by": len(by), "also": sorted(set(names))})
    return sorted(gone, key=lambda g: (-g["by"], g["name"]))


def make_facts(compared):
    """지난주 답이 이번 주에도 나온 비율. compared: [(지난주 답변, 이번 주 답변, match_weeks의 결과)]"""
    if not compared:
        return None
    kept = [[0, 0] for _ in range(4)]  # 지난주에 1곳, 2곳, 3곳, 4곳 이상이 말한 답: [전체, 이번 주에도 나온 것]
    same_ai = [0, 0]  # 같은 AI가 두 주 모두 답했을 때: [지난주에 말한 답, 이번 주에도 말한 답]
    for before, now, asked, pairs in compared:
        for _, by, again, _ in pairs:
            k = kept[min(len(by), 4) - 1]
            k[0] += 1
            k[1] += bool(again)
            same_ai[0] += len(by & asked)
            same_ai[1] += len(by & asked & again)
    return {"before": compared[0][0], "now": compared[0][1], "items": len(compared), "kept": kept, "same_ai": same_ai}


def make_item(row, result, order, official, same, before=None, compared=None):
    """before: 지난주 답변. compared: 두 주를 견준 결과를 모으는 목록. order: AI id 순서. official: 이름 id → 공식 별칭. same: 이름 id → 합칠 id 또는 '제외'."""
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
            "_ids": {i, *a["names"]},
            "by": sorted(order.index(m) for m in a["by"]),
            "also": also(a["names"].values(), official, a["names"], shown),
            "_rank": sum(a["ranks"]) / len(a["ranks"]),
        })
        if before and len(a["by"]) > 1 and is_new(i, [shown, name, *answers[-1]["also"]], before, same):
            answers[-1]["new"] = True
    same_name = Counter(a["name"] for a in answers)
    for a in answers:
        if same_name[a["name"]] > 1:
            a["name"] = a["_full"]
    gone = []
    if before:
        # 이름 순서가 아니라 AI id로 견주려고 번호를 잠깐 되돌린다.
        named = [{**a, "by": {order[n] for n in a["by"]}} for a in answers]
        pairs = match_weeks(named, before, official, same)
        for a, n in zip(answers, named):
            if "was" in n:
                a["was"] = n["was"]
                a.pop("new", None)
        gone = find_gone(pairs, answers)
        if compared is not None and pairs:
            compared.append((before["week_start"], result["week_start"], {r["model_id"] for r in ok}, pairs))
    for a in answers:
        del a["_full"], a["_ids"]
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
        **({"gone": gone} if gone else {}),
    }


def latest(raw, name):
    files = sorted(raw.glob(f"*/{name}"))
    return json.loads(files[-1].read_text(encoding="utf-8")) if files else None


def last_week(raw, slug, week):
    file = raw / week_before(week) / "answers" / f"{slug}.json"
    return json.loads(file.read_text(encoding="utf-8")) if file.exists() else None


def build(root, preview, keep=False):
    """keep: 이번 주 답으로 만들 수 없는 물건은 지금 올라 있는 것을 그대로 둔다. 매주 자동 갱신에 쓴다."""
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
    out = root / "web" / "data" / ("items.preview.json" if preview else "items.json")
    old = {}
    if keep and out.exists():
        now = json.loads(out.read_text(encoding="utf-8"))
        # AI 순서가 바뀌었으면 옛 물건의 번호가 맞지 않아 쓸 수 없다.
        if [a["id"] for a in now["ais"]] == [AIS[m][0] for m in order]:
            old = {i["slug"]: i for i in now["items"]}
    known = known_names(root / "web" / "data" / "items.json")
    items, kept, compared = [], [], []
    for row in rows:
        try:
            result = latest(raw, f"answers/{row['slug']}.json")
            if not result:
                raise DataError(f"{row['slug']}: 답변이 없습니다. fetch.py answers를 실행하세요.")
            before = last_week(raw, row["slug"], result["week_start"])
            # 별칭을 새로 받지 않은 이름은 지금 화면에 있는 표기를 이어서 쓴다.
            # fetch.py가 받지 않고 넘긴 이름(AI 2곳 이상)에만 쓴다. 넓히면 표시 이름이 뒤바뀐다.
            said = Counter((e["id"], e["name"]) for r in result["responses"] for e in {x["id"]: x for x in r["entities"]}.values())
            old_names = {
                e["id"]: known[row["slug"]][plain(e["name"])]
                for r in result["responses"] for e in r["entities"]
                if e["id"] not in official and said[e["id"], e["name"]] > 1
                and plain(e["name"]) in known.get(row["slug"], {})
            }
            items.append(make_item(row, result, order, {**official, **old_names}, same, before, compared))
        except DataError as e:
            if row["slug"] not in old:
                raise
            print(f"지난 것을 그대로 둠: {e}")
            kept.append({k: v for k, v in old[row["slug"]].items()})
            # 지난주와 견준 말은 그 주에만 맞는 말이다.
            kept[-1].pop("gone", None)
            kept[-1]["answers"] = [{k: v for k, v in a.items() if k not in ("new", "was")} for a in kept[-1]["answers"]]
            items.append(kept[-1])
    if len(kept) * 5 > len(items):
        raise DataError(f"물건 {len(items)}개 중 {len(kept)}개를 새로 만들지 못해 멈춥니다.")
    out.parent.mkdir(parents=True, exist_ok=True)
    ais = [{"id": AIS[m][0], "name": AIS[m][1]} for m in order]
    # 물건마다 받은 주가 다르면 가장 새 주끼리만 견준다.
    newest = max((c[1] for c in compared), default=None)
    facts = make_facts([c for c in compared if c[1] == newest])
    data = {"preview": preview, "ais": ais, "facts": facts, "items": items}
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    return out, items


def check_new(out):
    """한글과 영어처럼 표기만 다른 이름은 웹의 이름 찾기 규칙으로 한 번 더 거른다."""
    done = subprocess.run(["node", str(ROOT / "scripts" / "check_new.mjs"), str(out)], capture_output=True)
    if done.returncode:
        raise DataError(done.stderr.decode("utf-8", "replace"))
    print(done.stdout.decode("utf-8").strip())


def main(argv):
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        out, items = build(ROOT, "--preview" in argv)
        check_new(out)
    except DataError as e:
        print(f"오류: {e}")
        return 1
    print(f"질문 {len(items)}개 → {out.relative_to(ROOT)} ({out.stat().st_size // 1024}KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
