"""Run with python -m unittest discover -s tests. No live account needed."""

from datetime import date, datetime
from http.client import HTTPConnection
import json
from threading import Thread
import unittest
from unittest.mock import patch

import study


class ReadingTests(unittest.TestCase):
    def test_shelf_includes_finished_books_but_excludes_private_ones(self):
        first = {"title": "河流", "secret": 0, "readUpdateTime": 1750000123}
        output = study.public_books({"books": [
            dict(first, title="旧书", readUpdateTime=1670000000),
            dict(first, title="私密", secret=1),
            dict(first, title="读完", finishReading=1),
            dict(first, title="新书", bookId="internal", readerLink="https://weread.qq.com/web/reader/demo"),
            dict(first, title="未翻开", readUpdateTime=0, readerLink="https://example.org/"),
            {"title": "未知可见性"},
        ]})
        books = output["books"]
        self.assertEqual([b["title"] for b in books], ["读完", "新书", "旧书", "未翻开"])
        self.assertTrue(books[0]["finished"])
        self.assertFalse(books[1]["finished"])
        self.assertNotIn("bookId", books[1])
        self.assertEqual(books[1]["reader"], "https://weread.qq.com/web/reader/demo")
        self.assertIsNone(books[-1]["reader"])
        self.assertIsNone(books[-1]["lastRead"])
        self.assertEqual(study.public_books({"books": []}), {"books": []})

    def test_totals_use_official_fields_and_preserve_missing_values(self):
        result = study.totals({"totalReadTime": 90, "readDays": 1, "readTimes": {"0": 5},
                               "shareInfo": {"finishReadingCount": 0, "hadReadingCount": 9}})
        self.assertEqual(result, {"seconds": 90, "days": 1, "finished": 0})
        self.assertIsNone(study.totals({"totalReadTime": 0})["days"])
        self.assertEqual(study.totals({"shareInfo": {"finishReadingCount": 3,
            "finishReadingBookIds": ["one", "two"], "finishReadingAlbumIds": ["audio"]}})["finished"], 2)
        self.assertIsNone(study.totals({"shareInfo": {"finishReadingCount": 3}})["finished"])

    @patch("study.gateway")
    def test_since_start_excludes_prior_days_and_counts_following_year_once(self, gateway):
        def stamp(y, m, d):
            return str(int(datetime(y, m, d, tzinfo=study.BEIJING).timestamp()))

        start_year = {"totalReadTime": 1079, "dailyReadTimes": {
            stamp(2026, 12, 29): 900, stamp(2026, 12, 30): 120, stamp(2026, 12, 31): 59}}
        next_year = {"totalReadTime": 180, "readDays": 2, "dailyReadTimes": {
            stamp(2027, 1, 1): 120, stamp(2027, 1, 2): 60}}
        gateway.side_effect = [(start_year, False), (next_year, False)]
        result = study.since_start("sample", date(2027, 1, 2))
        self.assertEqual(result, {"start": "2026-12-30", "today": 60, "days": 3, "seconds": 359})
        self.assertEqual([c.kwargs["baseTime"] for c in gateway.call_args_list],
                         [int(stamp(y, 1, 1)) for y in (2026, 2027)])

    @patch("study.gateway")
    def test_partial_month_must_reconcile_and_missing_day_is_zero(self, gateway):
        stamp = str(int(datetime(2026, 12, 29, tzinfo=study.BEIJING).timestamp()))
        month = {"totalReadTime": 12, "readTimes": {stamp: 12}}
        gateway.side_effect = [({"totalReadTime": 100}, False), (month, False)]
        result = study.since_start("sample", study.START)
        self.assertEqual((result["seconds"], result["days"], result["today"]), (0, 0, 0))
        self.assertEqual(gateway.call_args.kwargs["mode"], "monthly")
        gateway.side_effect = [({"totalReadTime": 100}, False), (dict(month, totalReadTime=19), False)]
        with self.assertRaisesRegex(study.ReadingError, "incomplete"):
            study.since_start("sample", study.START)

    @patch("study.gateway")
    def test_notebook_pages_join_only_visible_books_and_ignore_bookmarks(self, gateway):
        books = [{"bookId": str(i), "secret": 0, "title": "示例"} for i in range(15)]
        books.append({"bookId": "15", "secret": 1, "title": "私密"})
        books[0]["cover"] = "https://cdn.weread.qq.com/image"
        books[1]["cover"] = "https://cdn.weread.qq.com.example.org/image"
        gateway.side_effect = [
            ({"books": books}, False),
            ({"books": [{"bookId": "15", "sort": 10, "noteCount": 8}], "hasMore": 1}, False),
            ({"books": [{"bookId": "0", "noteCount": 2, "reviewCount": 1, "bookmarkCount": 3}]}, False),
        ]
        result = study.request_view("shelf", "sample")["books"]
        self.assertEqual(len(result), 15)
        self.assertEqual(gateway.call_args.kwargs["lastSort"], 10)
        self.assertEqual(result[0]["cover"], books[0]["cover"])
        self.assertIsNone(result[1]["cover"])
        self.assertEqual(sum(b["marks"] for b in result), 2)
        self.assertEqual(sum(b["thoughts"] for b in result), 1)

    @patch("study.gateway")
    def test_notes_recheck_visibility_before_fetching_content(self, gateway):
        gateway.return_value = ({"books": [{"bookId": "x", "secret": 1, "title": "私密"}]}, False)
        with self.assertRaisesRegex(study.ReadingError, "not_found"):
            study.request_view("notes/" + study.book_ref("x"), "sample")
        self.assertEqual(gateway.call_count, 1)

    @patch("study.gateway")
    def test_personal_thoughts_stay_with_their_quote_across_pages(self, gateway):
        mark = {"type": 1, "chapterUid": 3, "range": "1-4", "markText": "清风"}
        review = {"reviewId": "a", "chapterUid": 3, "range": "1-4", "abstract": "清风", "content": "想法"}
        gateway.side_effect = [
            ({"books": [{"bookId": "x", "secret": 0, "title": "示例"}]}, False),
            ({"updated": [mark, dict(mark, type=0), dict(mark, chapterUid=4)],
              "chapters": [{"chapterUid": 3, "title": "第三章"}]}, False),
            ({"reviews": [{"review": review}], "synckey": 28, "hasMore": 1}, False),
            ({"reviews": [{"review": review}, {"review": {"content": "整本书评"}},
                          {"review": {"abstract": "只有书摘"}}]}, False),
        ]
        entries = study.request_view("notes/" + study.book_ref("x"), "sample")["entries"]
        self.assertEqual(gateway.call_args.kwargs["synckey"], 28)
        self.assertEqual(gateway.call_args.kwargs["bookid"], "x")
        self.assertEqual(len(entries), 4)
        self.assertEqual(entries[0]["chapter"], "第三章")
        self.assertEqual(entries[0]["thoughts"], [{"text": "想法", "date": None}])
        self.assertEqual(entries[1]["quote"], "")
        self.assertFalse(entries[2]["thoughts"])
        self.assertEqual(entries[3]["quote"], "只有书摘")
        self.assertFalse(entries[3]["thoughts"])

    @patch("study.HTTPSConnection")
    def test_gateway_is_read_only(self, remote):
        response = remote.return_value.getresponse.return_value
        response.status = 200
        response.read.return_value = b'{"data":{"totalReadTime":120,"readDays":2}}'
        self.assertEqual(study.request_view("monthly", "sample")["seconds"], 120)
        self.assertEqual(remote.call_args.args[0], "i.weread.qq.com")
        params = json.loads(remote.return_value.request.call_args.args[2])
        self.assertEqual(params["api_name"], "/readdata/detail")
        self.assertEqual(params["mode"], "monthly")
        with self.assertRaises(study.ReadingError):
            study.request_view("upload", "sample")
        self.assertEqual(remote.call_count, 1)

    @patch("study.read_key", return_value="")
    def test_server_limits_access(self, read_key):
        with study.make_server(0) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                def request(method, path, origin):
                    conn = HTTPConnection(server.address, timeout=3)
                    try:
                        conn.request(method, path, headers={"Origin": origin, "X-Savepoint": "reading"})
                        response = conn.getresponse()
                        self.assertEqual(response.getheader("Cache-Control"), "no-store")
                        return response.status
                    finally:
                        conn.close()

                local = "http://" + server.address
                self.assertEqual(request("GET", "/", local), 200)
                self.assertEqual(request("GET", "/weread_key.py", local), 404)
                self.assertEqual(request("GET", "/.git/config", local), 404)
                self.assertEqual(request("POST", "/api/reading/shelf", "https://example.org"), 403)
                self.assertEqual(request("POST", "/api/reading/other", local), 404)
                read_key.assert_not_called()
                self.assertEqual(request("POST", "/api/reading/shelf", local), 401)
                self.assertEqual(request("OPTIONS", "/api/reading/monthly", study.ROOM), 204)
                self.assertEqual(request("POST", "/api/reading/monthly", study.ROOM), 401)
            finally:
                server.shutdown()
                thread.join()
