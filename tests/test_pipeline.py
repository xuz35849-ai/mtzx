import csv
import tempfile
import unittest
from pathlib import Path

from src.mtzx.pipeline import load_stores, rank_stores


class PipelineTests(unittest.TestCase):
    def write_csv(self, directory: str, records: list[dict[str, str]]) -> Path:
        path = Path(directory) / "stores.csv"
        fields = ["store_id", "store_name", "address", "monthly_sales", "source", "collected_at", "verified"]
        with path.open("w", encoding="utf-8", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=fields)
            writer.writeheader()
            writer.writerows(records)
        return path

    def record(self, store_id: str, sales: str) -> dict[str, str]:
        return {"store_id": store_id, "store_name": "Shop " + store_id, "address": "Area",
                "monthly_sales": sales, "source": "user-authorized CSV",
                "collected_at": "2026-12-09", "verified": "true"}

    def test_ranks_descending_and_stable_ties(self):
        rows = [{"store_id": "b", "monthly_sales": 20},
                {"store_id": "a", "monthly_sales": 20},
                {"store_id": "c", "monthly_sales": 5}]
        self.assertEqual([r["store_id"] for r in rank_stores(rows)], ["a", "b", "c"])

    def test_rejects_invalid_and_duplicate_rows(self):
        with tempfile.TemporaryDirectory() as directory:
            path = self.write_csv(directory, [self.record("a", "12"), self.record("a", "9"), self.record("b", "-1")])
            rows, errors = load_stores(path)
            self.assertEqual(len(rows), 1)
            self.assertEqual(len(errors), 2)

    def test_top_ten_limit(self):
        rows = [{"store_id": str(i), "monthly_sales": i} for i in range(20)]
        self.assertEqual(len(rank_stores(rows)), 10)

    def test_rejects_bad_verified_value(self):
        with tempfile.TemporaryDirectory() as directory:
            row = self.record("a", "12")
            row["verified"] = "maybe"
            rows, errors = load_stores(self.write_csv(directory, [row]))
            self.assertEqual(rows, [])
            self.assertEqual(len(errors), 1)


if __name__ == "__main__":
    unittest.main()
