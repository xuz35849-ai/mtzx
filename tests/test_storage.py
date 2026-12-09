import tempfile
import unittest
from pathlib import Path
from src.mtzx.storage import import_rows, search_area

class StorageTests(unittest.TestCase):
    def row(self, store_id, address, sales):
        return {"store_id": store_id, "store_name": "Shop " + store_id,
                "address": address, "monthly_sales": sales, "source": "authorized-test-fixture",
                "collected_at": "2026-12-09", "verified": False}

    def test_import_and_search_by_area(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Path(tmp) / "mtzx.sqlite3"
            inserted, skipped = import_rows(db, [self.row("a", "Taipei Zhongshan", 90),
                                                  self.row("b", "Taipei Da'an", 120),
                                                  self.row("c", "Taichung", 200)])
            self.assertEqual((inserted, skipped), (3, 0))
            result = search_area(db, "Taipei", 10)
            self.assertEqual([r["store_id"] for r in result], ["b", "a"])

    def test_duplicate_source_record_is_skipped(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Path(tmp) / "mtzx.sqlite3"
            row = self.row("a", "Area", 10)
            self.assertEqual(import_rows(db, [row]), (1, 0))
            self.assertEqual(import_rows(db, [row]), (0, 1))

    def test_empty_area_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                search_area(Path(tmp) / "mtzx.sqlite3", "  ")

if __name__ == "__main__":
    unittest.main()
