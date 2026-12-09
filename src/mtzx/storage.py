"""SQLite persistence for imported MTzx store observations."""
from __future__ import annotations
import sqlite3
from pathlib import Path
from typing import Any
from src.mtzx.geo import within_radius

SCHEMA = """
CREATE TABLE IF NOT EXISTS store_observations (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 store_id TEXT NOT NULL, store_name TEXT NOT NULL, address TEXT NOT NULL,
 monthly_sales INTEGER NOT NULL CHECK(monthly_sales >= 0),
 source TEXT NOT NULL, collected_at TEXT NOT NULL,
 verified INTEGER NOT NULL CHECK(verified IN (0, 1)),
 latitude REAL, longitude REAL,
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
    columns = {row["name"] for row in conn.execute("PRAGMA table_info(store_observations)")}
    if "latitude" not in columns:
        conn.execute("ALTER TABLE store_observations ADD COLUMN latitude REAL")
    if "longitude" not in columns:
        conn.execute("ALTER TABLE store_observations ADD COLUMN longitude REAL")
    return conn

def import_rows(db_path: str | Path, rows: list[dict[str, Any]]) -> tuple[int, int]:
    inserted = skipped = 0
    with connect(db_path) as conn:
        for row in rows:
            lat, lon = row.get("latitude") or None, row.get("longitude") or None
            if (lat is None) != (lon is None):
                raise ValueError("latitude and longitude must be supplied together")
            if lat is not None:
                lat, lon = float(lat), float(lon)
                if not -90 <= lat <= 90 or not -180 <= lon <= 180:
                    raise ValueError("coordinates out of range")
            try:
                conn.execute(
                    """INSERT INTO store_observations
                    (store_id, store_name, address, monthly_sales, source, collected_at, verified, latitude, longitude)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (row["store_id"], row["store_name"], row["address"], int(row["monthly_sales"]),
                     row["source"], row["collected_at"], int(bool(row["verified"])), lat, lon)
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
            """SELECT store_id, store_name, address, monthly_sales, source, collected_at, verified,
            latitude, longitude FROM store_observations WHERE address LIKE ?
            ORDER BY monthly_sales DESC, store_id ASC LIMIT ?""",
            (f"%{area.strip()}%", limit)
        ).fetchall()
    result = [dict(row) for row in rows]
    for row in result:
        row["verified"] = bool(row["verified"])
    return result

def search_radius(db_path: str | Path, center_lat: float, center_lon: float,
                  radius_km: float = 10.0, limit: int = 10) -> list[dict[str, Any]]:
    if limit < 1:
        raise ValueError("limit must be at least 1")
    with connect(db_path) as conn:
        rows = conn.execute(
            """SELECT store_id, store_name, address, monthly_sales, source, collected_at,
            verified, latitude, longitude FROM store_observations
            WHERE latitude IS NOT NULL AND longitude IS NOT NULL"""
        ).fetchall()
    records = [dict(row) for row in rows]
    for row in records:
        row["verified"] = bool(row["verified"])
    return within_radius(records, center_lat, center_lon, radius_km)[:limit]
