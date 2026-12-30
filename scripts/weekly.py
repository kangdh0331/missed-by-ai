"""새 측정 주가 나왔으면 답을 받아 화면용 JSON을 바꾼다. 이미 최신이면 아무것도 하지 않는다.

python scripts/weekly.py    GitHub Actions(.github/workflows/weekly.yml)가 매주 실행한다.
"""
import json
import os
import sys

import build_data
import fetch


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
