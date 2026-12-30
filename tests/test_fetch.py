"""fetch.py 시험. 모두 테스트용 가짜 데이터이며 실제 API를 부르지 않는다.

실행: python -m unittest discover tests
"""
import contextlib
import io
import json
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import fetch

KEY = "grk_test_fake"
RUNS = {"runs": [
    {"week_start": "2026-12-27", "status": "running"},
    {"week_start": "2026-12-20", "status": "completed"},
    {"week_start": "2026-12-13", "status": "completed"},
]}
MODELS = {"models": [{"model_id": "test-ai", "name": "테스트 AI", "provider": "테스트"}]}
CATEGORIES = {"total": 6, "categories": [
    {"key": "test-food", "name_ko": "테스트 음식", "parent_key": None, "questions": 9},
    {"key": "test-ramen", "name_ko": "테스트 라면", "parent_key": "test-food", "questions": 4},
    {"key": "test-snack", "name_ko": "테스트 과자", "parent_key": "test-food", "questions": 5},
    {"key": "test-empty", "name_ko": "테스트 빈 주제", "parent_key": "test-food", "questions": 0},
    {"key": "services-health", "name_ko": "테스트 상위", "parent_key": None, "questions": 2},
    {"key": "test-child", "name_ko": "테스트 하위", "parent_key": "services-health", "questions": 2},
]}


class FetchTest(unittest.TestCase):
    def setUp(self):
        self.replies, self.seen = [], []
        test = self

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                test.seen.append((self.path, self.headers.get("Authorization")))
                status, headers, body = test.replies.pop(0)
                self.send_response(status)
                for k, v in headers.items():
                    self.send_header(k, v)
                self.end_headers()
                self.wfile.write(json.dumps(body).encode())

            def log_message(self, *a):
                pass

        self.server = HTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.sleep = mock.Mock()
        for p in (
            mock.patch.object(fetch, "BASE", f"http://127.0.0.1:{self.server.server_port}"),
            mock.patch.object(fetch, "ROOT", Path(tmp.name)),
            mock.patch.object(fetch, "RAW", Path(tmp.name) / "raw"),
            mock.patch.object(fetch.time, "sleep", self.sleep),
            mock.patch.dict(fetch.os.environ, {"GENRANK_API_KEY": KEY}),
        ):
            p.start()
            self.addCleanup(p.stop)

    def run_main(self, *argv):
        out = io.TextIOWrapper(io.BytesIO(), encoding="utf-8")
        with contextlib.redirect_stdout(out):
            code = fetch.main(argv)
        out.flush()
        return code, out.buffer.getvalue().decode("utf-8")

    def test_full_run_then_cache(self):
        self.replies += [(200, {"X-Quota-Remaining": "99"}, RUNS), (200, {}, MODELS), (200, {}, CATEGORIES), (200, {}, RUNS)]
        code, out = self.run_main()
        self.assertEqual(code, 0)
        self.assertIn("최신 전국 측정 주: 2026-12-20", out)
        self.assertIn("측정하는 AI: 1곳", out)
        self.assertIn("| 테스트 음식 | 테스트 과자 | test-snack | 5 |", out)
        self.assertIn("오늘 99", out)
        self.assertNotIn(KEY, out)
        self.assertIn("scope=national", self.seen[0][0])
        self.assertIn("language=ko", self.seen[1][0])
        self.assertEqual(self.seen[0][1], f"Bearer {KEY}")
        self.assertEqual(self.run_main()[0], 0)
        self.assertEqual(len(self.seen), 4)  # 두 번째 실행은 /runs만 부른다

    def test_waits_on_rate_limit(self):
        self.replies += [(429, {"Retry-After": "7"}, {"code": "RATE_LIMITED"}), (200, {}, RUNS), (200, {}, MODELS), (200, {}, CATEGORIES)]
        self.assertEqual(self.run_main()[0], 0)
        self.sleep.assert_called_once_with(7)

    def test_stops_on_quota_and_bad_key(self):
        for status, name in ((429, "QUOTA_EXCEEDED"), (401, "UNAUTHORIZED")):
            self.replies.append((status, {"Retry-After": "5"}, {"code": name}))
            code, out = self.run_main()
            self.assertEqual(code, 1)
            self.assertIn(name, out)
            self.assertNotIn(KEY, out)
        self.sleep.assert_not_called()

    def test_does_not_follow_redirect(self):
        self.replies.append((302, {"Location": "/elsewhere"}, {}))
        self.assertEqual(self.run_main()[0], 1)
        self.assertEqual(len(self.seen), 1)

    def test_missing_key(self):
        with mock.patch.dict(fetch.os.environ, {"GENRANK_API_KEY": ""}):
            self.assertEqual(self.run_main()[0], 1)
        self.assertEqual(self.seen, [])

    def test_questions(self):
        rows = [
            {"slug": "test-q1", "text": "테스트 A&amp;B 질문", "status": "active", "region_id": None},
            {"slug": "test-q2", "text": "테스트 지난 질문", "status": "retired", "region_id": None},
            {"slug": "test-q3", "text": "테스트 지역 질문", "status": "active", "region_id": "1"},
            {"slug": "test-q4", "text": "테스트 위스키 질문", "status": "active", "region_id": None},
        ]
        self.replies += [(200, {}, RUNS), (404, {}, {"code": "NOT_FOUND"}), (200, {}, {"questions": rows})]
        with mock.patch.object(fetch, "TOPICS", ("test-none", "test-topic")):
            code, out = self.run_main("questions")
        self.assertEqual(code, 0)
        self.assertIn("없는 주제: test-none", out)
        self.assertIn("테스트 A&B 질문  [test-q1]", out)
        for slug in ("test-q2", "test-q3", "test-q4"):
            self.assertNotIn(slug, out)

    def test_answers(self):
        data = fetch.ROOT / "data"
        data.mkdir()
        (data / "questions.csv").write_text(
            "slug,status\ntest-q1,후보\ntest-q2,제외\ntest-q3,확정\n", encoding="utf-8-sig")
        body = {"results": [{"question": {"slug": "test-q1"}, "week_start": "2026-12-20"}], "missing": ["test-q3"]}
        self.replies += [(200, {}, RUNS), (200, {}, body), (200, {}, RUNS), (200, {}, {"results": []})]
        code, out = self.run_main("answers")
        self.assertEqual(code, 0)
        self.assertIn("slugs=test-q1%2Ctest-q3", self.seen[1][0])
        self.assertIn("받지 못한 질문: test-q3", out)
        self.run_main("answers")
        self.assertIn("slugs=test-q3&", self.seen[3][0] + "&")  # 받은 질문은 다시 부르지 않는다

    def test_does_not_save_unmeasured_answers(self):
        data = fetch.ROOT / "data"
        data.mkdir()
        (data / "questions.csv").write_text("slug,status\ntest-q1,후보\n", encoding="utf-8-sig")
        self.replies += [(200, {}, RUNS), (200, {}, {"results": [{"question": {"slug": "test-q1"}, "week_start": None}]})]
        code, out = self.run_main("answers")
        self.assertEqual(code, 0)
        self.assertIn("받지 못한 질문: test-q1", out)
        self.assertFalse((fetch.RAW / "2026-12-20" / "answers" / "test-q1.json").exists())

    def test_retries_when_connection_drops(self):
        good = mock.MagicMock()
        good.__enter__.return_value = mock.Mock(read=lambda: b'{"ok": 1}', headers={})
        cut = mock.MagicMock()
        cut.__enter__.return_value = mock.Mock(read=lambda: b'{"ok"', headers={})
        with mock.patch.object(fetch, "_opener") as opener, contextlib.redirect_stdout(io.StringIO()):
            opener.open.side_effect = [ConnectionResetError("끊김"), cut, good]
            self.assertEqual(fetch.api_get("/x", KEY), {"ok": 1})
            opener.open.side_effect = ConnectionResetError("끊김")
            with self.assertRaises(fetch.ApiError):
                fetch.api_get("/x", KEY)

    def test_aliases(self):
        folder = fetch.RAW / "2026-12-20" / "answers"
        folder.mkdir(parents=True)
        (fetch.ROOT / "data").mkdir()
        (fetch.ROOT / "data" / "questions.csv").write_text("slug,status\ntest-q1,후보\n", encoding="utf-8-sig")
        names = [{"id": "e1", "name": "Test1"}, {"id": "e2", "name": "Test2"}, {"id": "e3", "name": "테스트3"}]
        body = {"responses": [
            {"model_id": "a", "entities": names + [{"id": "e4", "name": "Test4"}]},
            {"model_id": "b", "entities": names},
        ]}
        (folder / "test-q1.json").write_text(json.dumps(body), encoding="utf-8")
        self.replies += [(200, {}, RUNS), (301, {"Location": "/x"}, {}), (200, {}, {"entity": {"aliases": []}}),
                         (200, {}, {"entity": {"aliases": ["Test3"]}})]
        code, out = self.run_main("aliases")
        self.assertEqual(code, 0)
        self.assertIn("건너뜀: Test1", out)
        self.assertEqual(len(self.seen), 4)  # 한 곳만 말한 e4는 받지 않는다
        self.assertIn("/entities/e3", self.seen[3][0])  # 한글 이름은 나중에 받는다
        self.assertTrue((fetch.RAW / "2026-12-20" / "entities" / "e2.json").exists())

    def test_previous_week(self):
        with mock.patch.object(fetch, "read_slugs", return_value=["a", "b"]):
            self.replies = [(200, {}, RUNS), (200, {}, {"week_start": "2026-12-13"}),
                            (404, {}, {"code": "WEEK_NOT_MEASURED"})]
            code, out = self.run_main("previous")
        self.assertEqual(code, 0)
        self.assertIn("week=2026-12-13", self.seen[1][0])
        self.assertTrue((fetch.RAW / "2026-12-13" / "answers" / "a.json").exists())
        self.assertIn("지난주 답 없음: b", out)

    def test_weekly_stops_when_current(self):
        import weekly
        data = fetch.ROOT / "web" / "data"
        data.mkdir(parents=True)
        (data / "items.json").write_text('{"items": [{"week": "2026-12-20"}]}')
        self.replies = [(200, {}, RUNS)]
        with contextlib.redirect_stdout(io.TextIOWrapper(io.BytesIO(), encoding="utf-8")):
            self.assertEqual(weekly.main(), 0)
        self.assertEqual(len(self.seen), 1)

    def test_usable_topics(self):
        good, bad = fetch.usable_topics(CATEGORIES["categories"])
        self.assertEqual([c["key"] for c in good], ["test-snack", "test-ramen"])
        self.assertEqual([c["key"] for c in bad], ["test-child"])  # 상위 주제 때문에 빠진다


if __name__ == "__main__":
    unittest.main()
