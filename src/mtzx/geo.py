"""Geospatial helpers for radius-based store search."""
from __future__ import annotations
from math import asin, cos, radians, sin, sqrt
from typing import Any

EARTH_RADIUS_KM = 6371.0088

def distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Return great-circle distance between two WGS84 coordinate pairs."""
    for value, low, high, label in (
        (lat1, -90, 90, "latitude 1"), (lat2, -90, 90, "latitude 2"),
        (lon1, -180, 180, "longitude 1"), (lon2, -180, 180, "longitude 2"),
    ):
        if not low <= float(value) <= high:
            raise ValueError(f"{label} out of range")
    p1, p2 = radians(lat1), radians(lat2)
    dp = radians(lat2 - lat1)
    dl = radians(lon2 - lon1)
    a = sin(dp / 2) ** 2 + cos(p1) * cos(p2) * sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_KM * asin(sqrt(a))

def within_radius(rows: list[dict[str, Any]], center_lat: float, center_lon: float,
                  radius_km: float = 10.0) -> list[dict[str, Any]]:
    if radius_km <= 0:
        raise ValueError("radius_km must be positive")
    found = []
    for source in rows:
        if source.get("latitude") in (None, "") or source.get("longitude") in (None, ""):
            continue
        row = dict(source)
        distance = distance_km(center_lat, center_lon, float(row["latitude"]), float(row["longitude"]))
        if distance <= radius_km:
            row["distance_km"] = round(distance, 3)
            found.append(row)
    return sorted(found, key=lambda r: (-int(r["monthly_sales"]), r["store_id"]))
