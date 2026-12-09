import csv
import tempfile
import unittest
from pathlib import Path
from src.mtzx.sku_analysis import analyze

class TestSkuAnalysis(unittest.TestCase):
    def test_top_stores_and_product_totals(self):
        rows = [
            ["s1","超市甲","超市","meituan","2026-11","p1","矿泉水","550ml","饮料","2","10","18","授权导出","2026-12-01","true"],
            ["s1","超市甲","meituan","2026-11","p2","纸巾","1提","日用","10","2","18","授权导出","2026-12-01","true"],
            ["s2","超市乙","超市","meituan","2026-11","p1","矿泉水","550ml","饮料","2","20","36","授权导出","2026-12-01","true"],
            ["s3","未核验店","超市","meituan","2026-11","p3","未知商品","1件","其他","1","99","99","页面猜测","2026-12-01","false"],
        ]
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "sku.csv"
            with path.open("w", newline="", encoding="utf-8") as f:
                w = csv.writer(f); w.writerow(["store_id","store_name","store_type","platform","period","sku_id","product_name","spec","category","unit_price","quantity","sales_amount","source","collected_at","verified"]); w.writerows(rows)
            result = analyze(path, "2026-11")
        self.assertEqual(result["store_count"], 2)
        self.assertEqual(result["stores"][0]["store_id"], "s2")
        self.assertEqual(result["products_by_quantity"][0]["sku_id"], "p1")
        self.assertEqual(result["products_by_quantity"][0]["quantity"], 30.0)
        self.assertEqual(result["excluded_rows"], 1)

if __name__ == "__main__":
    unittest.main()
