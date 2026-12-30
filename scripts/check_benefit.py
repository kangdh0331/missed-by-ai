"""빼놓은 답을 보여주는 것이 정말 도움이 되는지 확인한다. 지난주 답으로 만들고 이번 주 답으로 채점한다.

python scripts/check_benefit.py 2026-12-20   # 받아 둔 답만 쓴다. 지난주 답은 fetch.py previous로 먼저 받는다
"""
import json
import sys

from build_data import ROOT, read_csv


def names_by_ai(result, same):
    """이름 → 그 이름을 말한 AI들"""
    found = {}
    for r in result["responses"]:
        if r["status"] == "ok":
            for e in r["entities"]:
                i = same.get(e["id"], e["id"])
                if i != "제외":
                    found.setdefault(i, set()).add(r["model_id"])
    return found


def best_next(found, me, others):
    """web/src/pick.js와 같은 기준: 두 곳 이상이 말한 답을 많이 채워 주는 AI, 같으면 새 답이 많은 AI"""
    new = [ais for ais in found.values() if me not in ais]
    return max(others, key=lambda o: (sum(o in a for a in new if len(a) > 1), sum(o in a for a in new)))


def main(argv):
    sys.stdout.reconfigure(encoding="utf-8")
    before = argv[0]
    raw = ROOT / "data" / "raw"
    now = max(p.parent.name for p in raw.glob("*/models.json"))
    same = {e["entity_id"]: e["same_as"] for e in read_csv(ROOT / "data" / "aliases.csv") if e["same_as"]}
    rows = [r for r in read_csv(ROOT / "data" / "questions.csv") if r["status"] != "제외"]
    none = []
    total = alone = picked = anyone = listed = strong = again = used = 0
    for row in rows:
        slug = row["slug"]
        file = raw / before / "answers" / f"{slug}.json"
        old = json.loads(file.read_text(encoding="utf-8")) if file.exists() else {"from": ""}
        if "from" in old:  # 없거나, weekly.py가 화면 자료에서 되살린 것이라 이름 id가 없다
            none.append(row["item"])
            continue
        used += 1
        old = names_by_ai(old, same)
        new = names_by_ai(json.loads((raw / now / "answers" / f"{slug}.json").read_text(encoding="utf-8")), same)
        shown = {i for i, a in old.items() if len(a) > 1}
        ais = sorted(set().union(*new.values()))
        shared = {i: a for i, a in new.items() if len(a) > 1}
        for me in ais:
            others = [a for a in ais if a != me]
            choice = best_next(old, me, others)
            missed = {i: a for i, a in shared.items() if me not in a}
            sure = [i for i, a in old.items() if len(a) > 2 and me not in new.get(i, ())]
            strong += len(sure)
            again += sum(i in new for i in sure)
            listed += len(missed.keys() - shown)
            total += len(shared)
            alone += len(missed)
            picked += sum(choice not in a for a in missed.values())
            anyone += sum(sum(o not in a for o in others) / len(others) for a in missed.values())
    if not used:
        print(f"{before} 주 답이 없습니다. python scripts/fetch.py previous를 먼저 실행하세요.")
        return 1
    if none:
        print(f"지난주 답이 없어 뺀 물건 {len(none)}개: {', '.join(none)}")
    print(f"질문 {used}개. {before} 주 답으로 만들어 {now} 주 답으로 채점")
    print(f"놓친 답: 한 곳에만 묻기 {alone / total:.1%}")
    print(f"  빼놓은 답 목록 보기 {listed / total:.1%}")
    print(f"  아무 데나 한 곳 더 {anyone / total:.1%} / 화면이 권한 한 곳 더 {picked / total:.1%}")
    print(f"세 곳 이상이 말한 빼놓은 답 중 다음 주에도 나온 비율 {again / strong:.0%}")


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
