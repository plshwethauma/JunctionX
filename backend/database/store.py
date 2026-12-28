import json
import sqlite3
from contextlib import closing
from datetime import datetime

from backend.config import RESULTS


def connection():
    return sqlite3.connect(RESULTS / "sessions.sqlite", timeout=10)


def initialize():
    RESULTS.mkdir(exist_ok=True)
    with closing(connection()) as db, db:
        db.execute("""CREATE TABLE IF NOT EXISTS summaries
                   (id TEXT PRIMARY KEY, kind TEXT, created TEXT, config TEXT, result TEXT)""")


def save(key, kind, cfg, result):
    with closing(connection()) as db, db:
        db.execute(
            "INSERT INTO summaries VALUES (?,?,?,?,?)",
            (
                key,
                kind,
                datetime.now().isoformat(timespec="seconds"),
                cfg.model_dump_json(),
                json.dumps(result),
            ),
        )


def history(key=None):
    query = "SELECT * FROM summaries "
    with closing(connection()) as db:
        rows = db.execute(
            query + ("WHERE id=?" if key else "ORDER BY rowid DESC"),
            (key,) if key else (),
        ).fetchall()
    return [
        dict(id=k, kind=kind, created=t, config=json.loads(cfg), **json.loads(result))
        for k, kind, t, cfg, result in rows
    ]
