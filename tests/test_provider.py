import unittest
from src.mtzx.provider import normalize_authorized_records

class ProviderAdapterTests(unittest.TestCase):
    def test_normalizes_provider_records_and_keeps_unverified_default(self):
        rows, errors = normalize_authorized_records(
            [{"store_id":"s1","store_name":"店铺A","address":"路1号","monthly_sales":"120",
              "latitude":"31.2","longitude":"121.4"}],
            provider="authorized_partner_export", collected_at="2026-12-09T00:00:00Z")
        self.assertEqual(errors, [])
        self.assertEqual(rows[0]["monthly_sales"], 120)
        self.assertFalse(rows[0]["verified"])
        self.assertEqual(rows[0]["source"], "authorized_partner_export")

    def test_rejects_invalid_sales_and_incomplete_coordinates(self):
        rows, errors = normalize_authorized_records([
            {"store_id":"a","store_name":"A","address":"X","monthly_sales":"-1"},
            {"store_id":"b","store_name":"B","address":"Y","monthly_sales":"2","latitude":"31.2"}
        ], provider="licensed_feed")
        self.assertEqual(rows, [])
        self.assertEqual(len(errors), 2)

    def test_provider_required(self):
        with self.assertRaises(ValueError):
            normalize_authorized_records([], provider=" ")

if __name__ == "__main__":
    unittest.main()
