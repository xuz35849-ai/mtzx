"""SQLite persistence for imported MTzx store observations."""
from __future__ import annotations
import sqlite3
from pathlib import Path
from typing import Any

SCHEMA = """
CREATE TABLE IF NOT EXISTS store_observations (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 store_id TEXT NOT NULL, store_name TEXT NOT NULL, address TEXT NOT NULL,
 monthly_sales INTEGER NOT NULL CHECK(monthly_sales >= 0),
 source TEXT NOT NULL, collected_at TEXT NOT NULL,
 verified INTEGER NOT NULL CHECK(verified IN (0, 1)),
 UNIQUE(store_id, collected_at, source)
);
CREATE INDEX IF NOT EXISTS idx_observations_address ON store_observations(address);
CREATE INDEX IF NOT EXISTS idx_observations_sales ON store_observations(monthly_sales DESC);
"""

def connect(db_path: str | Path) -> sqlite3.Connection:
    path = Path(db_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA)
    return conn

def import_rows(db_path: str | Path, rows: list[dict[str, Any]]) -> tuple[int, int]:
    inserted = skipped = 0
    with connect(db_path) as conn:
        for row in rows:
            try:
                conn.execute(
                    """INSERT INTO store_observations
                    (store_id, store_name, address, monthly_sales, source, collected_at, verified)
                    VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    (row["store_id"], row["store_name"], row["address"], int(row["monthly_sales"]),
                     row["source"], row["collected_at"], int(bool(row["verified"])))
                )
                inserted += 1
            except sqlite3.IntegrityError:
                skipped += 1
    return inserted, skipped

def search_area(db_path: str | Path, area: str, limit: int = 10) -> list[dict[str, Any]]:
    if not area.strip():
        raise ValueError("area/address query cannot be empty")
    if limit < 1:
        raise ValueError("limit must be at least 1")
    with connect(db_path) as conn:
        rows = conn.execute(
            """SELECT store_id, store_name, address, monthly_sales, source, collected_at, verified
            FROM store_observations WHERE address LIKE ?
            ORDER BY monthly_sales DESC, store_id ASC LIMIT ?""",
            (f"%{area.strip()}%", limit)
        ).fetchall()
    result = [dict(row) for row in rows]
    for row in result:
        row["verified"] = bool(row["verified"])
    return result
