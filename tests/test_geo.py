import unittest
from src.mtzx.geo import distance_km, within_radius

class GeoTests(unittest.TestCase):
    def test_distance_same_point_is_zero(self):
        self.assertAlmostEqual(distance_km(25.0, 121.5, 25.0, 121.5), 0.0)

    def test_radius_excludes_outside_and_ranks_sales(self):
        rows = [
            {"store_id": "far", "monthly_sales": 999, "latitude": 25.2, "longitude": 121.5},
            {"store_id": "near-low", "monthly_sales": 50, "latitude": 25.01, "longitude": 121.5},
            {"store_id": "near-high", "monthly_sales": 100, "latitude": 25.005, "longitude": 121.5},
        ]
        result = within_radius(rows, 25.0, 121.5, 10)
        self.assertEqual([r["store_id"] for r in result], ["near-high", "near-low"])
        self.assertTrue(all(r["distance_km"] <= 10 for r in result))

    def test_invalid_coordinate_rejected(self):
        with self.assertRaises(ValueError):
            distance_km(100, 0, 0, 0)

if __name__ == "__main__":
    unittest.main()
