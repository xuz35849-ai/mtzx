import json
import unittest
from unittest.mock import patch
from src.mtzx.geocode import GeocodingError, geocode_address

class FakeResponse:
    def __init__(self, payload):
        self.payload = payload
    def __enter__(self):
        return self
    def __exit__(self, *args):
        return False
    def read(self):
        return json.dumps(self.payload).encode("utf-8")

class GeocodeTests(unittest.TestCase):
    def test_parses_gaode_coordinates(self):
        payload = {"status": "1", "geocodes": [{"location": "116.397,39.908",
                   "formatted_address": "北京市东城区", "level": "门牌号"}]}
        with patch("src.mtzx.geocode.urlopen", return_value=FakeResponse(payload)):
            result = geocode_address("天安门", api_key="test-key")
        self.assertAlmostEqual(result["latitude"], 39.908)
        self.assertAlmostEqual(result["longitude"], 116.397)
        self.assertEqual(result["coordinate_system"], "GCJ-02")

    def test_missing_key_fails_without_network(self):
        with patch.dict("os.environ", {}, clear=True):
            with self.assertRaises(GeocodingError):
                geocode_address("天安门", api_key="")

    def test_empty_address_rejected(self):
        with self.assertRaises(ValueError):
            geocode_address(" ", api_key="test-key")

if __name__ == "__main__":
    unittest.main()
