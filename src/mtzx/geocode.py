"""Amap (Gaode) geocoding client. API key is read from AMAP_WEB_KEY."""
from __future__ import annotations
import json
import os
from urllib.parse import urlencode
from urllib.request import urlopen

AMAP_GEOCODE_URL = "https://restapi.amap.com/v3/geocode/geo"

class GeocodingError(RuntimeError):
    pass

def geocode_address(address: str, city: str | None = None, api_key: str | None = None) -> dict[str, object]:
    """Convert an address to Gaode GCJ-02 coordinates using the official Web API."""
    address = address.strip()
    if not address:
        raise ValueError("address cannot be empty")
    key = api_key or os.getenv("AMAP_WEB_KEY")
    if not key:
        raise GeocodingError("Missing AMAP_WEB_KEY. Configure it as an environment secret; do not commit it.")
    params = {"key": key, "address": address, "output": "JSON"}
    if city:
        params["city"] = city.strip()
    url = AMAP_GEOCODE_URL + "?" + urlencode(params)
    try:
        with urlopen(url, timeout=15) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except Exception as exc:
        raise GeocodingError(f"Gaode geocoding request failed: {exc}") from exc
    if payload.get("status") != "1" or not payload.get("geocodes"):
        raise GeocodingError(f"Gaode geocoding returned no match: {payload.get('info', 'unknown error')}")
    item = payload["geocodes"][0]
    location = item.get("location", "")
    try:
        longitude, latitude = (float(part) for part in location.split(",", 1))
    except (TypeError, ValueError) as exc:
        raise GeocodingError("Gaode response contained invalid coordinates") from exc
    return {
        "latitude": latitude,
        "longitude": longitude,
        "formatted_address": item.get("formatted_address", address),
        "level": item.get("level", ""),
        "coordinate_system": "GCJ-02",
        "provider": "Amap Gaode Geocoding API",
    }
