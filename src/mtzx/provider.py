"""Normalize records received from an explicitly authorized data provider.

This module deliberately does not call private Meituan endpoints. A provider adapter
must be implemented only after the provider grants documented API/data permission.
"""
from __future__ import annotations
from datetime import datetime, timezone
from typing import Any

REQUIRED_FIELDS = ("store_id", "store_name", "address", "monthly_sales")

def normalize_authorized_records(records: list[dict[str, Any]], provider: str,
                                 collected_at: str | None = None) -> tuple[list[dict[str, Any]], list[dict[str, str]]]:
    provider = provider.strip()
    if not provider:
        raise ValueError("provider name is required")
    timestamp = collected_at or datetime.now(timezone.utc).isoformat()
    accepted: list[dict[str, Any]] = []
    rejected: list[dict[str, str]] = []
    for index, item in enumerate(records):
        missing = [field for field in REQUIRED_FIELDS if item.get(field) in (None, "")]
        if missing:
            rejected.append({"record": str(index), "reason": "Missing: " + ", ".join(missing)})
            continue
        try:
            sales = int(item["monthly_sales"])
            if sales < 0:
                raise ValueError
        except (TypeError, ValueError):
            rejected.append({"record": str(index), "reason": "monthly_sales must be a non-negative integer"})
            continue
        lat, lon = item.get("latitude"), item.get("longitude")
        if (lat in (None, "")) != (lon in (None, "")):
            rejected.append({"record": str(index), "reason": "latitude and longitude must be supplied together"})
            continue
        if lat not in (None, ""):
            try:
                lat, lon = float(lat), float(lon)
                if not -90 <= lat <= 90 or not -180 <= lon <= 180:
                    raise ValueError
            except (TypeError, ValueError):
                rejected.append({"record": str(index), "reason": "invalid latitude/longitude"})
                continue
        accepted.append({
            "store_id": str(item["store_id"]).strip(),
            "store_name": str(item["store_name"]).strip(),
            "address": str(item["address"]).strip(),
            "monthly_sales": sales,
            "source": provider,
            "collected_at": timestamp,
            "verified": bool(item.get("provider_verified", False)),
            "latitude": lat if lat not in (None, "") else None,
            "longitude": lon if lon not in (None, "") else None,
        })
    return accepted, rejected
