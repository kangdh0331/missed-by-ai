"""새 측정 주가 나왔으면 답을 받아 화면용 JSON을 바꾼다. 이미 최신이면 아무것도 하지 않는다.

python scripts/weekly.py    GitHub Actions(.github/workflows/weekly.yml)가 매주 실행한다.
"""
import json
import os
import sys

import build_data
import fetch


def reuse_last_week(week, shown):
    """지난주 답을 다시 받지 않으려고, 지금 화면 자료를 API 답변과 같은 모양으로 data/raw/에 되살린다.

    화면 자료가 바로 지난주 것인 물건만 되살린다. 나머지는 fetch_previous가 받는다.
    """
    before = fetch.week_before(week)
    models = {short: model for model, (short, _) in build_data.AIS.items()}
    order = [models.get(a["id"]) for a in shown.get("ais", [])]
    if not order or None in order:
        return 0
    made = 0
    for item in shown["items"]:
        file = fetch.RAW / before / "answers" / f"{item['slug']}.json"
        if item["week"] != before or file.exists():
            continue
        # 표기마다 이름을 하나씩 적고 번호를 같게 해서, 어느 표기로 나와도 같은 답으로 이어지게 한다.
        fetch.save_raw(file, {"week_start": before, "from": "items.json", "responses": [
            {"model_id": order[n], "status": "ok", "entities": [
                {"id": f"{item['slug']}#{k}", "name": name}
                for k, a in enumerate(item["answers"]) if n in a["by"] for name in [a["name"], *a.get("also", [])]
            ]} for n in item["asked"]
        ]})
        made += 1
    return made


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        key = fetch.load_key()
        week = fetch.latest_week(fetch.api_get("/runs", key, scope="national")["runs"])
        now = json.loads((fetch.ROOT / "web" / "data" / "items.json").read_text(encoding="utf-8"))
        shown = max((i["week"] for i in now["items"]), default="")
        print(f"최신 측정 주 {week}, 지금 화면 {shown or '없음'}")
        if week <= shown:
            print("이미 최신입니다.")
            return 0
        fetch.cached_get(week, "models", "/models", key)
        fetch.fetch_answers(week, key)
        print(f"지난주 답 {reuse_last_week(week, now)}개는 화면 자료를 다시 씁니다.")
        fetch.fetch_previous(week, key)
        try:
            fetch.fetch_aliases(week, key)
        except fetch.ApiError as e:
            # 다른 표기는 있으면 더 잘 찾는 것뿐이다. 하루 한도가 모자라도 새 답은 올린다.
            print(f"다른 표기를 다 받지 못했습니다: {e}")
        out, items = build_data.build(fetch.ROOT, False, keep=True)
        build_data.check_new(out)
    except (fetch.ApiError, build_data.DataError) as e:
        print(f"오류: {e}")
        return 1
    print(f"물건 {len(items)}개를 바꿨습니다.")
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
            f.write(f"week={week}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
