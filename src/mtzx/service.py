"""Import permitted CSV data and rank shops within 10 km of an address."""
from __future__ import annotations
import argparse
import json
from pathlib import Path
from typing import Any
from src.mtzx.geocode import geocode_address
from src.mtzx.pipeline import load_stores
from src.mtzx.storage import import_rows, search_radius

def export_report(rows: list[dict[str, Any]], center: dict[str, Any], radius_km: float,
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
    query = sub.add_parser("search", help="Search shops within 10 km of an address or coordinate")
    center = query.add_mutually_exclusive_group(required=True)
    center.add_argument("--address", help="Search center address; geocoded by Gaode")
    center.add_argument("--lat", type=float, help="Center latitude (Gaode GCJ-02)")
    query.add_argument("--lon", type=float, help="Center longitude (required with --lat)")
    query.add_argument("--city", help="City hint for address geocoding")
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
        return
    if args.address:
        center_data = geocode_address(args.address, args.city)
        lat, lon = float(center_data["latitude"]), float(center_data["longitude"])
    else:
        if args.lon is None:
            parser.error("--lon is required when --lat is used")
        lat, lon = args.lat, args.lon
        center_data = {"latitude": lat, "longitude": lon, "coordinate_system": "GCJ-02"}
    rows = search_radius(args.db, lat, lon, args.radius_km, args.limit)
    export_report(rows, center_data, args.radius_km, args.output)
    print(f"Radius: {args.radius_km} km; results: {len(rows)}; report: {args.output}")

if __name__ == "__main__":
    main()
