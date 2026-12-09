"""Validate store-sales CSV data and produce a top-10 ranking."""
from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path
from typing import Any

REQUIRED = ("store_id", "store_name", "address", "monthly_sales", "source", "collected_at", "verified")


def load_stores(path: str | Path) -> tuple[list[dict[str, Any]], list[dict[str, str]]]:
    rows: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []
    seen: set[str] = set()
    with Path(path).open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        missing = [field for field in REQUIRED if field not in (reader.fieldnames or [])]
        if missing:
            raise ValueError("Missing required columns: " + ", ".join(missing))
        for line, raw in enumerate(reader, start=2):
            row = {key: (value or "").strip() for key, value in raw.items() if key}
            absent = [field for field in REQUIRED if not row.get(field)]
            if absent:
                errors.append({"line": str(line), "reason": "Missing: " + ", ".join(absent)})
                continue
            try:
                sales = int(row["monthly_sales"])
                if sales < 0:
                    raise ValueError
            except ValueError:
                errors.append({"line": str(line), "reason": "monthly_sales must be a non-negative integer"})
                continue
            if row["store_id"] in seen:
                errors.append({"line": str(line), "reason": "Duplicate store_id: " + row["store_id"]})
                continue
            seen.add(row["store_id"])
            verified = row["verified"].lower()
            if verified not in {"true", "false"}:
                errors.append({"line": str(line), "reason": "verified must be true or false"})
                continue
            row["monthly_sales"] = sales
            row["verified"] = verified == "true"
            rows.append(row)
    return rows, errors


def rank_stores(rows: list[dict[str, Any]], limit: int = 10) -> list[dict[str, Any]]:
    if limit < 1:
        raise ValueError("limit must be at least 1")
    return sorted(rows, key=lambda item: (-int(item["monthly_sales"]), str(item["store_id"])))[:limit]


def write_report(rows: list[dict[str, Any]], errors: list[dict[str, str]], output_dir: str | Path) -> None:
    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)
    ranked = rank_stores(rows)
    fields = list(REQUIRED)
    with (out / "top10.csv").open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        writer.writerows(ranked)
    summary = {
        "accepted_rows": len(rows),
        "rejected_rows": len(errors),
        "ranking_count": len(ranked),
        "ranking": ranked,
        "errors": errors,
        "note": "Only supplied CSV data is analyzed; this program does not scrape Meituan or verify source claims.",
    }
    (out / "report.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, help="Input CSV file")
    parser.add_argument("--output", default="reports", help="Output directory")
    args = parser.parse_args()
    rows, errors = load_stores(args.input)
    write_report(rows, errors, args.output)
    print(f"Accepted: {len(rows)}; rejected: {len(errors)}; report: {args.output}")


if __name__ == "__main__":
    main()
