"""Import a permitted CSV dataset and rank shops within a 10 km radius."""
from __future__ import annotations
import argparse
import json
from pathlib import Path
from typing import Any
from src.mtzx.pipeline import load_stores
from src.mtzx.storage import import_rows, search_radius

def export_report(rows: list[dict[str, Any]], center: dict[str, float], radius_km: float,
                  output: str | Path) -> None:
    path = Path(output)
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = {"center": center, "radius_km": radius_km, "statistic": "monthly_sales",
               "result_count": len(rows), "results": rows,
               "data_note": "Only imported records with coordinates are included; source and verification fields are retained."}
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", default="data/mtzx.sqlite3", help="SQLite database path")
    sub = parser.add_subparsers(dest="command", required=True)
    imp = sub.add_parser("import", help="Import a permitted CSV export")
    imp.add_argument("--input", required=True)
    query = sub.add_parser("search", help="Search shops within a radius of a coordinate")
    query.add_argument("--lat", type=float, required=True, help="Center latitude (WGS84)")
    query.add_argument("--lon", type=float, required=True, help="Center longitude (WGS84)")
    query.add_argument("--radius-km", type=float, default=10.0)
    query.add_argument("--limit", type=int, default=10)
    query.add_argument("--output", default="reports/radius_top10.json")
    args = parser.parse_args()
    if args.command == "import":
        rows, errors = load_stores(args.input)
        inserted, skipped = import_rows(args.db, rows)
        print(json.dumps({"valid_rows": len(rows), "invalid_rows": errors,
                          "inserted": inserted, "duplicate_records_skipped": skipped},
                         ensure_ascii=False, indent=2))
    else:
        rows = search_radius(args.db, args.lat, args.lon, args.radius_km, args.limit)
        export_report(rows, {"latitude": args.lat, "longitude": args.lon}, args.radius_km, args.output)
        print(f"Radius: {args.radius_km} km; results: {len(rows)}; report: {args.output}")

if __name__ == "__main__":
    main()
