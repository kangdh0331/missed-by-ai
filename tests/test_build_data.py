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

    def test_marks_new_answers(self):
        before = {"week_start": "2026-12-20", "responses": [answer(0, "1"), answer(1, "5"), answer(2, "4"), answer(3, "3", status="failed")]}
        item = b.make_item(ROW, result(), ORDER, {}, {}, before)
        # 실패한 답변에만 있던 '셋'은 지난주에 나온 것으로 보지 않는다.
        self.assertEqual({a["name"] for a in item["answers"] if a.get("new")}, {"Two 2", "셋"})
        none = {"week_start": "2026-12-20", "responses": [answer(0, "1", status="failed")]}
        self.assertFalse(any(a.get("new") for a in b.make_item(ROW, result(), ORDER, {}, {}, none)["answers"]))
        # 지난주 '하나 시리즈'가 있었으면 '하나'는 새 답이 아니다.
        self.assertFalse(b.is_new("9", ["하나"], before, {}))

    def test_compares_weeks(self):
        before = {"week_start": "2026-12-20", "responses": [
            answer(0, "1", "4"), answer(1, "1", "4"), answer(2, "2"), answer(3, "3", status="failed")]}
        compared = []
        item = b.make_item(ROW, result(), ORDER, {}, {}, before, compared)
        was = {a["name"]: a.get("was") for a in item["answers"]}
        self.assertEqual((was["하나"], was["Two 2"], was["셋"]), (2, 1, None))
        self.assertEqual([(g["name"], g["by"]) for g in item["gone"]], [("넷", 2)])
        facts = b.make_facts(compared)
        self.assertEqual(facts["kept"], [[1, 1], [2, 1], [0, 0], [0, 0]])
        # 이번 주에 답하지 못한 AI는 '같은 AI' 계산에서 빠진다.
        self.assertEqual(facts["same_ai"], [5, 3])
        self.assertIsNone(b.make_facts([]))

    def test_reuses_known_korean_name(self):
        root = self.make_root()
        raw = root / "data" / "raw" / "2026-12-27"
        (raw / "entities").mkdir()
        file = raw / "entities" / "2.json"
        file.write_text(json.dumps({"entity": {"aliases": ["투 2"]}}), encoding="utf-8")
        self.assertIn("투 2", {a["name"] for a in b.build(root, False)[1][0]["answers"]})
        file.unlink()  # 다음 주에는 별칭을 다시 받지 않는다
        again = b.build(root, False)[1][0]["answers"]
        self.assertEqual([a["also"] for a in again if a["name"] == "투 2"], [["Two 2"]])

    def test_weekly_keeps_old_item(self):
        root = self.make_root()
        out, items = b.build(root, False)
        data = json.loads(out.read_text(encoding="utf-8"))
        data["items"] = [{**items[0], "slug": f"q-{n}"} for n in range(6)]
        data["items"][5]["answers"][0].update(new=True, was=3)
        out.write_text(json.dumps(data), encoding="utf-8")
        lines = [",".join(ROW)] + [",".join({**ROW, "slug": f"q-{n}"}.values()) for n in range(6)]
        (root / "data" / "questions.csv").write_text("\n".join(lines), encoding="utf-8-sig")
        folder = root / "data" / "raw" / "2026-12-27" / "answers"
        for n in range(5):
            (folder / f"q-{n}.json").write_text(json.dumps(result()), encoding="utf-8")
        with self.assertRaises(b.DataError):
            b.build(root, False)
        kept = b.build(root, False, keep=True)[1]
        self.assertEqual(len(kept), 6)
        self.assertNotIn("new", kept[5]["answers"][0])
        self.assertNotIn("was", kept[5]["answers"][0])
        (folder / "q-4.json").unlink()  # 6개 중 2개를 못 만들면 멈춘다
        with self.assertRaises(b.DataError):
            b.build(root, False, keep=True)


if __name__ == "__main__":
    unittest.main()
