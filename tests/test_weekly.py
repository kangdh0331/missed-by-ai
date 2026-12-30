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


if __name__ == "__main__":
    unittest.main()
