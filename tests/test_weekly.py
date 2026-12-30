import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parents[1] / "scripts"))
import build_data
import fetch
import weekly


class WeeklyTest(unittest.TestCase):
    def test_다른_표기를_못_받아도_새_답은_올린다(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            (root / "web" / "data").mkdir(parents=True)
            (root / "web" / "data" / "items.json").write_text(json.dumps({"items": [{"week": "2026-12-27"}]}), encoding="utf-8")
            runs = {"runs": [{"week_start": "2027-01-03", "status": "completed"}]}
            with mock.patch.object(fetch, "ROOT", root), mock.patch.object(fetch, "load_key", return_value="k"), \
                    mock.patch.object(fetch, "api_get", return_value=runs), mock.patch.object(fetch, "cached_get"), \
                    mock.patch.object(fetch, "fetch_answers"), mock.patch.object(fetch, "fetch_previous"), \
                    mock.patch.object(fetch, "fetch_aliases", side_effect=fetch.ApiError("QUOTA_EXCEEDED")), \
                    mock.patch.object(build_data, "build", return_value=("out", [1])) as build, \
                    mock.patch.object(build_data, "check_new"), mock.patch.object(sys, "stdout", mock.MagicMock()), \
                    mock.patch.dict("os.environ", {"GITHUB_OUTPUT": ""}):
                self.assertEqual(weekly.main(), 0)
                build.assert_called_once()

    def test_지난주_답을_화면_자료에서_되살린다(self):
        ais = [{"id": "gpt", "name": "GPT"}, {"id": "claude", "name": "Claude"}]
        answers = [{"name": "가 1", "by": [0, 1], "also": ["A 1"]}, {"name": "나", "by": [1], "also": []}]
        old = {"slug": "old", "week": "2026-12-20", "asked": [0], "answers": answers}
        item = {"slug": "it", "week": "2026-12-27", "asked": [0, 1], "answers": answers}
        have = {**item, "slug": "have"}
        with tempfile.TemporaryDirectory() as d, mock.patch.object(fetch, "RAW", Path(d)):
            folder = Path(d) / "2026-12-27" / "answers"
            folder.mkdir(parents=True)
            (folder / "have.json").write_text("{}", encoding="utf-8")
            shown = {"ais": ais, "items": [old, item, have]}
            self.assertEqual(weekly.reuse_last_week("2027-01-03", shown), 1)
            self.assertFalse((folder / "old.json").exists())  # 더 오래된 물건은 API로 받는다
            self.assertEqual((folder / "have.json").read_text(encoding="utf-8"), "{}")  # 받아 둔 진짜 답은 덮어쓰지 않는다
            made = json.loads((folder / "it.json").read_text(encoding="utf-8"))
            self.assertEqual([[e["name"] for e in r["entities"]] for r in made["responses"]], [["가 1", "A 1"], ["가 1", "A 1", "나"]])
            self.assertEqual(made["responses"][0]["model_id"], "openai/gpt-6-luna")
            # 모르는 AI가 있으면 번호를 믿을 수 없어 되살리지 않는다
            self.assertEqual(weekly.reuse_last_week("2027-01-03", {"ais": [{"id": "x"}], "items": [item]}), 0)


if __name__ == "__main__":
    unittest.main()
