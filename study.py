"""Local study. Serve a fixed set of public assets and a read-only WeRead view."""

from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
from http.client import HTTPException, HTTPSConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import subprocess
import sys
from threading import Lock
from urllib.parse import urlsplit

from weread_key import read_key


ROOT = Path(__file__).resolve().parent
ROOM = "http://127.0.0.1:8316"
BEIJING = timezone(timedelta(hours=8))
START = date(2026, 12, 30)
PERIODS = {"weekly", "monthly", "annually", "overall"}
VIEWS = PERIODS | {"shelf", "since"}
COVER_HOSTS = {"cdn.weread.qq.com", "wfqqreader-1252317822.image.myqcloud.com"}
FILES = {
    "text/html; charset=utf-8": ["index.html"],
    "text/css; charset=utf-8": ["style.css", "reading.css"],
    "text/javascript; charset=utf-8": [
        "app.js", "cases.js", "notes.js", "room-motion.js", "reading.js",
        "sql-worker.js", "vendor/sql-wasm.js",
    ],
    "application/wasm": ["vendor/sql-wasm.wasm"],
    "image/png": ["assets/room.png", "assets/paper.png", "assets/case.png"],
    "font/woff2": [p.relative_to(ROOT).as_posix() for p in (ROOT / "assets/fonts").glob("*.woff2")],
}
MIME = {"/" + name: kind for kind, names in FILES.items() for name in names}
prompt_lock = Lock()


class ReadingError(Exception):
    """Only short, fixed error codes may go to the browser."""


def gateway(key, api, **params):
    body = {"skill_version": "1.0.7", "api_name": api, **params}
    conn = HTTPSConnection("i.weread.qq.com", timeout=12)
    try:
        conn.request("POST", "/api/agent/gateway", json.dumps(body).encode(), {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {key}",
        })
        response = conn.getresponse()
        if response.status in (401, 403):
            raise ReadingError("auth")
        if response.status == 429:
            raise ReadingError("busy")
        if response.status != 200:
            raise ReadingError("unavailable")
        payload = json.loads(response.read(8 * 1024 * 1024))
    finally:
        conn.close()
    if not isinstance(payload, dict):
        raise ReadingError("unavailable")
    if payload.get("errcode") not in (None, 0, "0"):
        msg = str(payload.get("errmsg", "")).lower()
        denied = any(s in msg for s in ("auth", "key", "token", "密钥", "授权", "登录", "鉴权"))
        raise ReadingError("auth" if denied else "unavailable")
    data = payload.get("data", payload)
    if not isinstance(data, dict):
        raise ReadingError("unavailable")
    return data, bool(payload.get("upgrade_info"))


def request_view(view, key):
    if view == "since":
        return since_start(key, datetime.now(BEIJING).date())
    if view in PERIODS:
        data, upgrade = gateway(key, "/readdata/detail", mode=view, baseTime=0)
        result = totals(data)
    elif view == "shelf":
        data, upgrade = gateway(key, "/shelf/sync")
        try:
            notebooks = {str(b["bookId"]): b for b in pages(key, "/user/notebooks", "books")
                         if b.get("bookId")}
        except (ReadingError, HTTPException, OSError, ValueError):
            notebooks = None  # Books are still usable if the notes overview is unavailable.
        result = public_books(data, notebooks)
        result["notesAvailable"] = notebooks is not None
    elif re.fullmatch(r"notes/[0-9a-f]{24}", view):
        data, upgrade = gateway(key, "/shelf/sync")
        ref = view.split("/")[1]
        book_id = next((str(b["bookId"]) for b in visible_books(data)
                        if b.get("bookId") and book_ref(b["bookId"]) == ref), None)
        if not book_id:
            raise ReadingError("not_found")
        marks, _ = gateway(key, "/book/bookmarklist", bookId=book_id)
        reviews = pages(key, "/review/list/mine", "reviews", bookid=book_id)
        result = {"entries": join_notes(marks, reviews)}
    else:
        raise ReadingError("unavailable")
    result["upgrade"] = upgrade
    return result


def pages(key, api, field, **params):
    seen = set()
    for _ in range(100):
        data, _ = gateway(key, api, count=50, **params)
        items = data.get(field) or []
        yield from items
        if data.get("hasMore") not in (1, "1"):
            return
        name = "lastSort" if field == "books" else "synckey"
        cursor = items[-1].get("sort") if items and name == "lastSort" else data.get("synckey")
        if cursor is None or cursor in seen:
            raise ReadingError("unavailable")
        seen.add(cursor)
        params[name] = cursor
    raise ReadingError("unavailable")


def count(value):
    if isinstance(value, int) and not isinstance(value, bool) and value >= 0:
        return value
    if isinstance(value, str) and value.isdecimal() and len(value) <= 12:
        return int(value)
    return None


def totals(data):
    if not any(name in data for name in ("totalReadTime", "readDays", "shareInfo", "readTimes")):
        raise ReadingError("unavailable")
    share = data.get("shareInfo") or {}
    ids = share.get("finishReadingBookIds")
    finished = len(set(map(str, ids))) if isinstance(ids, list) else None
    if share.get("finishReadingCount") in (0, "0"):
        finished = 0
    return {"seconds": count(data.get("totalReadTime")), "days": count(data.get("readDays")),
            "finished": finished}


def day_buckets(data, field, year, month=None):
    """Only use daily buckets for partial periods when they reconcile with the full total."""
    values = {}
    for raw, value in (data.get(field) or {}).items():
        stamp, seconds = count(raw), count(value)
        if stamp is None or seconds is None or stamp > 4102444800:
            return None
        day = datetime.fromtimestamp(stamp, BEIJING)
        if (day.year != year or (month and day.month != month) or day.time() != datetime.min.time()
                or day.date() in values):
            return None
        values[day.date()] = seconds
    return values if sum(values.values()) == count(data.get("totalReadTime")) else None


def since_start(key, today):
    result = {"start": START.isoformat(), "today": None, "seconds": 0, "days": 0}
    if today < START:
        raise ReadingError("unavailable")
    for year in range(START.year, today.year + 1):
        stamp = int(datetime(year, 1, 1, tzinfo=BEIJING).timestamp())
        data, _ = gateway(key, "/readdata/detail", mode="annually", baseTime=stamp)
        daily = day_buckets(data, "dailyReadTimes", year)
        if daily is None and year in (START.year, today.year):
            # The only partial starting month is December. Subsequent years use official totals.
            month = START.month if year == START.year else today.month
            stamp = int(datetime(year, month, 1, tzinfo=BEIJING).timestamp())
            monthly, _ = gateway(key, "/readdata/detail", mode="monthly", baseTime=stamp)
            daily = day_buckets(monthly, "readTimes", year, month)
        if year == today.year and daily is not None:
            result["today"] = daily.get(today, 0)
        if year == START.year:
            if daily is None:
                raise ReadingError("incomplete")
            seconds = [n for d, n in daily.items() if START <= d <= today]
            result["seconds"] += sum(seconds)
            result["days"] += sum(n >= 60 for n in seconds)
        else:
            for name, field in (("seconds", "totalReadTime"), ("days", "readDays")):
                value = count(data.get(field))
                if value is None:
                    raise ReadingError("incomplete")
                result[name] += value
    return result


def reading_link(raw):
    if not isinstance(raw, str) or len(raw) > 2048 or "\\" in raw:
        return None
    try:
        link = urlsplit(raw)
    except ValueError:
        return None
    if link.scheme == "https" and link.netloc == "weread.qq.com":
        return raw
    if link.scheme == "weread" and link.netloc:
        return raw
    return None


def visible_books(data):
    if not any(k in data for k in ("books", "albums", "mp", "bookCount")):
        raise ReadingError("unavailable")
    for book in data.get("books") or []:
        if isinstance(book, dict) and book.get("secret") in (0, "0", False) and book.get("title"):
            yield book


def book_ref(book_id):
    return sha256(str(book_id).encode()).hexdigest()[:24]


def cover_link(raw):
    if not isinstance(raw, str) or len(raw) > 2048 or "\\" in raw:
        return None
    try:
        url = urlsplit(raw)
    except ValueError:
        return None
    return raw if url.scheme == "https" and url.netloc in COVER_HOSTS else None


def local_date(value):
    stamp = count(value) or 0
    if 0 < stamp < 4102444800:
        return datetime.fromtimestamp(stamp, BEIJING).date().isoformat()
    return None


def public_books(data, notebooks=None):
    books = []
    for book in visible_books(data):
        book_id = book.get("bookId")
        notes = (notebooks or {}).get(str(book_id), {})
        timestamp = count(book.get("readUpdateTime")) or 0
        item = {"title": str(book["title"])[:120], "author": str(book.get("author") or "")[:90],
                "lastRead": local_date(timestamp), "reader": reading_link(book.get("readerLink")),
                "detail": reading_link(book.get("deepLink")), "cover": cover_link(book.get("cover")),
                "finished": book.get("finishReading") in (1, "1"),
                "ref": book_ref(book_id) if book_id else None,
                "marks": count(notes.get("noteCount")) or 0,
                "thoughts": count(notes.get("reviewCount")) or 0}
        books.append((timestamp, item))
    books.sort(key=lambda entry: entry[0], reverse=True)
    return {"books": [item for _, item in books]}


def join_notes(marks, reviews):
    """Keep personal excerpts with their own thoughts. Never guess by chapter alone."""
    chapters = {str(c.get("chapterUid")): c.get("title") for c in marks.get("chapters") or []}
    entries, positions, seen = [], {}, set()

    def entry(row, quote):
        chapter = row.get("chapterName") or row.get("chapterTitle") or chapters.get(str(row.get("chapterUid")))
        item = {"chapter": chapter or "", "date": local_date(row.get("createTime")),
                "quote": quote, "thoughts": []}
        entries.append(item)
        return item

    def position(row):
        if row.get("chapterUid") is not None and row.get("range"):
            return str(row["chapterUid"]), str(row["range"])
        return None

    for mark in marks.get("updated") or []:
        if mark.get("type") not in (1, "1") or not mark.get("markText"):
            continue
        item = entry(mark, mark["markText"])
        if pos := position(mark):
            positions[pos] = item
    for raw in reviews:
        review = raw.get("review") or {}
        review_id = review.get("reviewId")
        if review_id and review_id in seen:
            continue
        seen.add(review_id)
        quote = (review.get("abstract") or "").strip()
        thought = (review.get("content") or "").strip()
        if not quote and not thought:
            continue
        pos = position(review)
        item = positions.get(pos)
        if item is None or (quote and quote != item["quote"].strip()):
            item = entry(review, quote)
            if pos and quote:
                positions[pos] = item
        if thought:
            item["thoughts"].append({"text": thought, "date": local_date(review.get("createTime"))})
    return sorted(entries, key=lambda e: (bool(e["thoughts"]), e["date"] or ""), reverse=True)


class Study(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # No URL or personal data logs.

    def allowed_origin(self):
        return (self.headers.get("Host") == self.server.address
                and self.headers.get("Origin") in (ROOM, "http://" + self.server.address))

    def reply(self, status, mime, body):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if self.allowed_origin() and self.headers.get("Origin") == ROOM:
            self.send_header("Access-Control-Allow-Origin", ROOM)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "POST")
            self.send_header("Access-Control-Allow-Headers", "X-Savepoint")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "frame-ancestors 'none'; base-uri 'none'; "
                         "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; "
                         "style-src 'self' 'unsafe-inline'; img-src 'self' data: " +
                         " ".join("https://" + host for host in sorted(COVER_HOSTS)))
        self.end_headers()
        if self.command != "HEAD":
            try:
                self.wfile.write(body)
            except (ConnectionError, OSError):
                pass

    def respond(self, status, data):
        self.reply(status, "application/json", json.dumps(data, ensure_ascii=False).encode("utf-8"))

    def do_GET(self):
        path = self.path.partition("?")[0]
        if path == "/":
            path = "/index.html"
        if self.headers.get("Host") != self.server.address or path not in MIME:
            return self.respond(404, {"error": "not_found"})
        try:
            body = (ROOT / path[1:]).read_bytes()
        except OSError:
            return self.respond(404, {"error": "not_found"})
        self.reply(200, MIME[path], body)

    do_HEAD = do_GET

    def do_OPTIONS(self):
        if not self.allowed_origin() or not self.path.startswith("/api/reading/"):
            return self.respond(403, {"error": "denied"})
        self.reply(204, "text/plain", b"")

    def do_POST(self):
        if not self.allowed_origin() or self.headers.get("X-Savepoint") != "reading":
            return self.respond(403, {"error": "denied"})
        if self.path == "/api/reading/connect" and sys.platform == "win32":
            if not prompt_lock.acquire(blocking=False):
                return self.respond(409, {"error": "busy"})
            try:
                subprocess.run([sys.executable, "-B", str(ROOT / "weread_key.py")], check=True,
                               creationflags=subprocess.CREATE_NO_WINDOW, timeout=600)
            except (OSError, subprocess.SubprocessError):
                return self.respond(500, {"error": "setup"})
            finally:
                prompt_lock.release()
            return self.respond(200, {"done": True})
        prefix = "/api/reading/"
        view = self.path[len(prefix):]
        if not self.path.startswith(prefix) or (view not in VIEWS and not re.fullmatch(r"notes/[0-9a-f]{24}", view)):
            return self.respond(404, {"error": "not_found"})
        try:
            key = read_key()
            if not key:
                return self.respond(401, {"error": "missing"})
            result = request_view(view, key)
        except ReadingError as exc:
            return self.respond(502, {"error": str(exc)})
        except (HTTPException, OSError, ValueError, TypeError, AttributeError):
            return self.respond(502, {"error": "unavailable"})
        self.respond(200, result)


def make_server(port=8317):
    server = ThreadingHTTPServer(("127.0.0.1", port), Study)
    server.address = f"127.0.0.1:{server.server_port}"
    return server


if __name__ == "__main__":
    with make_server() as server:
        print(f"http://{server.address}/#reading", flush=True)
        server.serve_forever()
