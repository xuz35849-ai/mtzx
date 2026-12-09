"""Analyze authorized monthly SKU sales for the top 10 Meituan supermarkets."""
from __future__ import annotations
import argparse
import csv
import json
from collections import defaultdict
from decimal import Decimal, InvalidOperation
from pathlib import Path

REQUIRED = {
    "store_id", "store_name", "store_type", "platform", "period", "sku_id", "product_name",
    "spec", "category", "unit_price", "quantity", "sales_amount",
    "source", "collected_at", "verified",
}

def _decimal(value: str, field: str, line: int) -> Decimal:
    try:
        number = Decimal(value)
    except (InvalidOperation, TypeError):
        raise ValueError(f"第{line}行 {field} 不是有效数字")
    if not number.is_finite() or number < 0:
        raise ValueError(f"第{line}行 {field} 必须是非负有限数字")
    return number

def analyze(input_csv: str | Path, period: str) -> dict:
    with open(input_csv, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        fields = set(reader.fieldnames or [])
        missing = sorted(REQUIRED - fields)
        if missing:
            raise ValueError("CSV缺少字段: " + ", ".join(missing))
        rows, excluded = [], 0
        for line, row in enumerate(reader, start=2):
            if row["period"].strip() != period:
                continue
            if row["store_type"].strip().lower() not in {"supermarket", "超市", "综合超市", "生活超市", "社区超市"}:\n                excluded += 1\n                continue\n            if row["platform"].strip().lower() != "meituan" or row["verified"].strip().lower() not in {"true", "1", "yes", "是"}:
                excluded += 1
                continue
            if not row["source"].strip() or not row["collected_at"].strip():
                excluded += 1
                continue
            quantity = _decimal(row["quantity"], "quantity", line)
            amount = _decimal(row["sales_amount"], "sales_amount", line)
            price = _decimal(row["unit_price"], "unit_price", line)
            if not row["store_id"].strip() or not row["sku_id"].strip() or not row["product_name"].strip():
                raise ValueError(f"第{line}行缺少店铺ID、商品ID或商品名称")
            rows.append({**row, "_quantity": quantity, "_amount": amount, "_price": price})
    if not rows:
        return {"period": period, "store_count": 0, "stores": [], "products_by_quantity": [],
                "products_by_sales": [], "excluded_rows": excluded,
                "note": "没有符合平台、月份、来源和核验条件的SKU销售记录。"}
    stores = defaultdict(lambda: {"store_name": "", "quantity": Decimal(0), "sales_amount": Decimal(0), "skus": set()})
    products = defaultdict(lambda: {"product_name": "", "spec": "", "category": "", "quantity": Decimal(0), "sales_amount": Decimal(0), "stores": set()})
    store_products = defaultdict(lambda: {"quantity": Decimal(0), "sales_amount": Decimal(0), "unit_price_weighted": Decimal(0)})
    for r in rows:
        sid, sku = r["store_id"], r["sku_id"]
        s = stores[sid]; s["store_name"] = r["store_name"]; s["quantity"] += r["_quantity"]; s["sales_amount"] += r["_amount"]; s["skus"].add(sku)
        p = products[sku]; p["product_name"] = r["product_name"]; p["spec"] = r["spec"]; p["category"] = r["category"]; p["quantity"] += r["_quantity"]; p["sales_amount"] += r["_amount"]; p["stores"].add(sid)
        sp = store_products[(sid, sku)]; sp["quantity"] += r["_quantity"]; sp["sales_amount"] += r["_amount"]; sp["unit_price_weighted"] += r["_amount"]
    top_stores = sorted(stores.items(), key=lambda x: (-x[1]["sales_amount"], -x[1]["quantity"], x[0]))[:10]
    selected_ids = {sid for sid, _ in top_stores}
    def money(v): return round(float(v), 2)
    store_output = []
    for rank, (sid, v) in enumerate(top_stores, 1):
        item_rows = []
        for (shop, sku), stat in store_products.items():
            if shop != sid: continue
            sample = next(r for r in rows if r["store_id"] == sid and r["sku_id"] == sku)
            item_rows.append({"sku_id": sku, "product_name": sample["product_name"], "spec": sample["spec"],
                              "category": sample["category"], "unit_price": money(stat["sales_amount"] / stat["quantity"]) if stat["quantity"] else 0,
                              "quantity": float(stat["quantity"]), "sales_amount": money(stat["sales_amount"])})
        store_output.append({"rank": rank, "store_id": sid, "store_name": v["store_name"],
                             "sku_count": len(v["skus"]), "total_quantity": float(v["quantity"]),
                             "total_sales_amount": money(v["sales_amount"]),
                             "items": sorted(item_rows, key=lambda x: (-x["sales_amount"], -x["quantity"], x["product_name"]))})
    def product_rank(metric):
        out = []
        for sku, v in products.items():
            qty = sum((x["quantity"] for (sid, sk), x in store_products.items() if sk == sku and sid in selected_ids), Decimal(0))
            amt = sum((x["sales_amount"] for (sid, sk), x in store_products.items() if sk == sku and sid in selected_ids), Decimal(0))
            if qty == 0: continue
            sample = next(r for r in rows if r["sku_id"] == sku)
            out.append({"sku_id": sku, "product_name": sample["product_name"], "spec": sample["spec"],
                        "category": sample["category"], "store_count": len({sid for sid, sk in store_products if sk == sku and sid in selected_ids}),
                        "quantity": float(qty), "sales_amount": money(amt)})
        return sorted(out, key=lambda x: (-x[metric], -x["quantity" if metric == "sales_amount" else "sales_amount"], x["product_name"]))[:50]
    return {"period": period, "platform": "美团", "selection_rule": "按已核验SKU明细汇总销售额，取前10家超市",
            "store_count": len(store_output), "stores": store_output,
            "products_by_quantity": product_rank("quantity"), "products_by_sales": product_rank("sales_amount"),
            "excluded_rows": excluded, "source_rows_used": len(rows),
            "note": "只统计已核验且带来源、采集时间的美团记录；销售额优先使用实际成交行金额。"}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", default="data/sku_sales.csv")
    parser.add_argument("--period", required=True, help="月份，格式 YYYY-MM")
    parser.add_argument("--output", default="reports/top10_supermarket_sku_sales.json")
    args = parser.parse_args()
    report = analyze(args.input, args.period)
    path = Path(args.output); path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"period": args.period, "stores": report["store_count"],
                      "sku_rows": report.get("source_rows_used", 0), "output": str(path)}, ensure_ascii=False))

if __name__ == "__main__":
    main()
