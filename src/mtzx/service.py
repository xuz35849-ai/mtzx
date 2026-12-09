"""Import a permitted CSV dataset and rank shops matching an area/address."""
from __future__ import annotations
import argparse
import json
from pathlib import Path
from typing import Any
from src.mtzx.pipeline import load_stores
from src.mtzx.storage import import_rows, search_area

def export_report(rows: list[dict[str, Any]], area: str, output: str | Path) -> None:
    path = Path(output)
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = {"query": area, "statistic": "monthly_sales", "result_count": len(rows),
               "results": rows,
               "data_note": "Results are based only on imported records; source and verification fields are retained."}
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", default="data/mtzx.sqlite3", help="SQLite database path")
    sub = parser.add_subparsers(dest="command", required=True)
    imp = sub.add_parser("import", help="Import a permitted CSV export")
    imp.add_argument("--input", required=True)
    query = sub.add_parser("search", help="Search by address/area and rank top stores")
    query.add_argument("--area", required=True, help="Address or area text to match")
    query.add_argument("--limit", type=int, default=10)
    query.add_argument("--output", default="reports/area_top10.json")
    args = parser.parse_args()
    if args.command == "import":
        rows, errors = load_stores(args.input)
        inserted, skipped = import_rows(args.db, rows)
        print(json.dumps({"valid_rows": len(rows), "invalid_rows": errors,
                          "inserted": inserted, "duplicate_records_skipped": skipped},
                         ensure_ascii=False, indent=2))
    else:
        rows = search_area(args.db, args.area, args.limit)
        export_report(rows, args.area, args.output)
        print(f"Query: {args.area}; results: {len(rows)}; report: {args.output}")

if __name__ == "__main__":
    main()
