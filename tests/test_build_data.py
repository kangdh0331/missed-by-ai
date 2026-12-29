"""build_data.py 시험. 모두 테스트용 가짜 데이터다."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import build_data as b

ORDER = list(b.AIS)
ROW = {"slug": "test-q", "text": "테스트 질문", "category": "test", "group": "테스트", "item": "테스트 물건",
       "status": "확정", "checked_by": "테스트"}


def answer(n, *ids, status="ok"):
    names = {"1": "하나 (브랜드)", "2": "Two 2", "3": "셋", "4": "넷", "5": "하나 시리즈"}
    return {"model_id": ORDER[n], "status": status,
            "entities": [{"id": i, "name": names[i], "rank": k} for k, i in enumerate(ids, 1)]}


def result():
    return {"week_start": "2026-12-27", "responses": [
        answer(0, "1", "1", "2"), answer(1, "1", "3"), answer(2, "3", "2"),
        answer(3, "5"), answer(4, "4", status="failed")]}


class BuildTest(unittest.TestCase):
    def test_show_name(self):
        self.assertEqual(b.show_name("Hill", ["힐 (Hill)", "힐", "힐레", "Hill"]), "힐")
        self.assertEqual(b.show_name("Buds 4", ["버즈", "버즈 4", "버즈 3"]), "버즈 4")
        self.assertEqual(b.show_name("Two", []), "Two")

    def test_counts_and_merges(self):
        item = b.make_item(ROW, result(), ORDER, {"2": ["투 2"]}, {"5": "1"})
        by = {a["name"]: a["by"] for a in item["answers"]}
        self.assertEqual(by, {"하나": [0, 1, 3], "투 2": [0, 2], "셋": [1, 2]})
        self.assertEqual(item["asked"], [0, 1, 2, 3])  # 실패한 답변은 세지 않는다

    def test_drops_and_rejects(self):
        with self.assertRaises(b.DataError):
            b.make_item(ROW, result(), ORDER, {}, {"3": "제외"})

    def make_root(self, **change):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        week = root / "data" / "raw" / "2026-12-27"
        (week / "answers").mkdir(parents=True)
        (week / "models.json").write_text(json.dumps({"models": [{"model_id": m} for m in ORDER]}))
        (week / "answers" / "test-q.json").write_text(json.dumps(result()), encoding="utf-8")
        row = {**ROW, **change}
        (root / "data" / "questions.csv").write_text(
            ",".join(row) + "\n" + ",".join(row.values()) + "\n", encoding="utf-8-sig")
        return root

    def test_only_confirmed_unless_preview(self):
        root = self.make_root(status="후보", checked_by="")
        self.assertEqual(b.build(root, False)[1], [])
        self.assertEqual(len(b.build(root, True)[1]), 1)

    def test_confirmed_needs_checker(self):
        with self.assertRaises(b.DataError):
            b.build(self.make_root(checked_by=""), False)


if __name__ == "__main__":
    unittest.main()
