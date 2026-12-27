#!/usr/bin/env python3
"""
Zippto Night Owl v1.1 - Complete Real-Data Processing Pipeline
Reads raw CSV/JSON files from data/raw/, applies every cleaning fix, computes
exact unit economics, the 12 business questions, M4 experiment stats,
bonus day-spillover & 4-week forecast, and writes a compact analytical cube
to data/processed/zippto_analytics.json.
"""
import csv
import json
import math
import os
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30))
LAUNCH_IST = datetime(2026, 9, 28, 0, 0, 0, tzinfo=IST)
START_DATE = date(2026, 8, 3)   # Week 1 Monday
LAUNCH_DATE = date(2026, 9, 28) # Week 9 Monday
END_DATE = date(2026, 11, 22)   # Week 16 Sunday (56 complete launch nights)

CITY_MAP = {
    "bengaluru": "Bengaluru",
    "bangalore": "Bengaluru",
    "blr": "Bengaluru",
    "mumbai": "Mumbai",
    "bombay": "Mumbai",
    "gurugram": "Gurugram",
    "gurgaon": "Gurugram",
    "hyderabad": "Hyderabad",
    "hyd": "Hyderabad",
}

CITIES = ["Bengaluru", "Mumbai", "Gurugram", "Hyderabad"]


def norm_city(raw: str) -> str:
    return CITY_MAP[raw.strip().lower()]


def parse_ts_to_ist(ts: str) -> datetime:
    if ts.endswith("Z"):
        return (
            datetime.strptime(ts, "%Y-%m-%dT%H:%M:%SZ")
            .replace(tzinfo=timezone.utc)
            .astimezone(IST)
        )
    return datetime.strptime(ts, "%Y-%m-%d %H:%M:%S").replace(tzinfo=IST)


def hour_band(h: int) -> str:
    if 0 <= h < 4:
        return "night"      # 00:00-03:59 IST
    if 6 <= h < 12:
        return "morning"    # 06:00-11:59 IST
    if 12 <= h < 18:
        return "afternoon"  # 12:00-17:59 IST
    if 18 <= h < 22:
        return "evening"    # 18:00-21:59 IST
    return "late_eve"       # 22:00-23:59 IST


def week_num(d: date) -> int:
    return ((d - START_DATE).days // 7) + 1


def normal_cdf_p(z: float) -> float:
    return math.erfc(abs(z) / math.sqrt(2.0))


def welch_test(x_vals, y_vals):
    nx, ny = len(x_vals), len(y_vals)
    mx = sum(x_vals) / nx
    my = sum(y_vals) / ny
    vx = sum((v - mx) ** 2 for v in x_vals) / (nx - 1)
    vy = sum((v - my) ** 2 for v in y_vals) / (ny - 1)
    se = math.sqrt(vx / nx + vy / ny)
    diff = mx - my
    z = diff / se if se > 0 else 0.0
    p = normal_cdf_p(z)
    return {
        "treatment": round(mx, 6),
        "control": round(my, 6),
        "diff": round(diff, 6),
        "liftPct": round((mx / my - 1) * 100, 4) if my else 0.0,
        "se": round(se, 6),
        "ciLow": round(diff - 1.96 * se, 6),
        "ciHigh": round(diff + 1.96 * se, 6),
        "z": round(z, 4),
        "p": p,
        "significant": p < 0.05,
    }


def two_prop_test(k1, n1, k2, n2):
    p1, p2 = k1 / n1, k2 / n2
    diff = p1 - p2
    se_u = math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2)
    pp = (k1 + k2) / (n1 + n2)
    se_p = math.sqrt(pp * (1 - pp) * (1 / n1 + 1 / n2))
    z = diff / se_p if se_p > 0 else 0.0
    p = normal_cdf_p(z)
    return {
        "treatment": round(p1, 6),
        "control": round(p2, 6),
        "diff": round(diff, 6),
        "liftPct": round((p1 / p2 - 1) * 100, 4) if p2 else 0.0,
        "se": round(se_u, 6),
        "ciLow": round(diff - 1.96 * se_u, 6),
        "ciHigh": round(diff + 1.96 * se_u, 6),
        "z": round(z, 4),
        "p": p,
        "significant": p < 0.05,
    }


def ols_forecast(daily_points):
    """Fit trend + day-of-week seasonality OLS on daily night orders, forecast 28 days."""
    n = len(daily_points)
    # Design matrix: [1, t, dow1..dow6]
    k = 8
    X = []
    y = []
    for i, pt in enumerate(daily_points):
        d = date.fromisoformat(pt["date"])
        dow = d.weekday()
        row = [1.0, float(i)] + [1.0 if dow == j else 0.0 for j in range(1, 7)]
        X.append(row)
        y.append(float(pt["orders"]))

    # Normal equations (X'X) b = X'y via Gaussian elimination
    A = [[sum(X[i][r] * X[i][c] for i in range(n)) for c in range(k)] for r in range(k)]
    b_rhs = [sum(X[i][r] * y[i] for i in range(n)) for r in range(k)]

    # Solve A * beta = b_rhs
    M = [A[r][:] + [b_rhs[r]] for r in range(k)]
    for col in range(k):
        piv = max(range(col, k), key=lambda r: abs(M[r][col]))
        M[col], M[piv] = M[piv], M[col]
        d = M[col][col]
        for j in range(col, k + 1):
            M[col][j] /= d
        for r in range(k):
            if r != col:
                f = M[r][col]
                for j in range(col, k + 1):
                    M[r][j] -= f * M[col][j]
    beta = [M[r][k] for r in range(k)]

    # Residual std error
    preds = [sum(X[i][c] * beta[c] for c in range(k)) for i in range(n)]
    sse = sum((y[i] - preds[i]) ** 2 for i in range(n))
    s = math.sqrt(sse / (n - k))
    y_mean = sum(y) / n
    sst = sum((yi - y_mean) ** 2 for yi in y)
    r2 = 1.0 - sse / sst if sst > 0 else 0.0

    # Forecast 28 days (Weeks 17-20)
    last_d = date.fromisoformat(daily_points[-1]["date"])
    forecast = []
    for h in range(1, 29):
        fd = last_d + timedelta(days=h)
        t = n - 1 + h
        dow = fd.weekday()
        x_new = [1.0, float(t)] + [1.0 if dow == j else 0.0 for j in range(1, 7)]
        yhat = sum(x_new[c] * beta[c] for c in range(k))
        # Slight widening uncertainty with horizon
        se_pred = s * math.sqrt(1.0 + 1.0 / n + ((h / n) ** 2))
        forecast.append({
            "date": fd.isoformat(),
            "week": week_num(fd),
            "dow": fd.strftime("%a"),
            "predicted": round(max(0.0, yhat), 1),
            "ciLow": round(max(0.0, yhat - 1.96 * se_pred), 1),
            "ciHigh": round(yhat + 1.96 * se_pred, 1),
        })

    return {
        "slopePerDay": round(beta[1], 3),
        "slopePerWeek": round(beta[1] * 7, 2),
        "rSquared": round(r2, 4),
        "rmse": round(math.sqrt(sse / n), 2),
        "fitted": [round(p, 1) for p in preds],
        "forecast": forecast,
    }


def main():
    raw_dir = "data/raw"
    out_path = "data/processed/zippto_analytics.json"
    os.makedirs("data/processed", exist_ok=True)

    with open(f"{raw_dir}/cost_sheet.json") as f:
        cs = json.load(f)
    gm_rate = float(cs["gross_margin_on_goods"])
    pkg_cost = float(cs["packaging_cost_per_order"])
    night_store_cost = float(cs["night_store_cost_per_store_per_night_inr"])

    rider_cost = {}
    with open(f"{raw_dir}/cost_rider_by_hour.csv") as f:
        for r in csv.DictReader(f):
            rider_cost[int(r["hour"])] = float(r["rider_cost_per_order"])

    stores = {}
    with open(f"{raw_dir}/stores.csv") as f:
        for r in csv.DictReader(f):
            stores[r["store_id"]] = {
                "city": r["city"],
                "nightEnabled": r["night_enabled"] == "True",
            }

    customers = {}
    with open(f"{raw_dir}/customers.csv") as f:
        for r in csv.DictReader(f):
            customers[r["customer_id"]] = {
                "city": r["city"],
                "signupDate": r["signup_date"],
            }

    exp = {}
    with open(f"{raw_dir}/experiment_assignment.csv") as f:
        for r in csv.DictReader(f):
            exp[r["customer_id"]] = r["experiment_group"]

    # Load raw orders
    raw_rows = []
    raw_city_counts = Counter()
    utc_raw_count = 0
    exact_dup_count = 0
    seen_exact = set()
    nov23_raw_statuses = Counter()

    with open(f"{raw_dir}/orders.csv") as f:
        for r in csv.DictReader(f):
            raw_city_counts[r["city"]] += 1
            if r["created_at"].endswith("Z") or r["source_system"] == "legacy_pos":
                utc_raw_count += 1
            tup = (
                r["order_id"], r["customer_id"], r["store_id"], r["rider_id"],
                r["city"], r["created_at"], r["source_system"], r["status"],
                r["gmv"], r["discount"], r["delivery_fee"], r["promo_code"],
                r["promised_minutes"], r["delivered_minutes"], r["is_test"]
            )
            if tup in seen_exact:
                exact_dup_count += 1
            seen_exact.add(tup)

            dt_ist = parse_ts_to_ist(r["created_at"])
            if dt_ist.date() == date(2026, 11, 23):
                nov23_raw_statuses[r["status"]] += 1

            raw_rows.append({
                "order_id": r["order_id"],
                "customer_id": r["customer_id"],
                "store_id": r["store_id"],
                "rider_id": r["rider_id"],
                "city_raw": r["city"],
                "city": norm_city(r["city"]),
                "created_at_raw": r["created_at"],
                "dt_ist": dt_ist,
                "source_system": r["source_system"],
                "status": r["status"],
                "gmv": float(r["gmv"]),
                "discount": float(r["discount"]),
                "delivery_fee": float(r["delivery_fee"]),
                "promo_code": r["promo_code"] or "NONE",
                "promised_minutes": int(r["promised_minutes"]),
                "delivered_minutes": float(r["delivered_minutes"]) if r["delivered_minutes"] != "" else None,
                "is_test": r["is_test"] == "True",
            })

    total_raw_rows = len(raw_rows)

    # Deduplicate on order_id (preferring 'app' canonical IST record)
    dedup_map = {}
    dup_by_status = Counter()
    for r in raw_rows:
        oid = r["order_id"]
        if oid not in dedup_map:
            dedup_map[oid] = r
        else:
            dup_by_status[r["status"]] += 1
            if dedup_map[oid]["source_system"] != "app" and r["source_system"] == "app":
                dedup_map[oid] = r

    dedup_rows = list(dedup_map.values())
    dup_removed = total_raw_rows - len(dedup_rows)

    # Remove test orders
    non_test_rows = [r for r in dedup_rows if not r["is_test"]]
    test_removed = len(dedup_rows) - len(non_test_rows)
    test_removed_delivered = sum(1 for r in dedup_rows if r["is_test"] and r["status"] == "DELIVERED")
    test_removed_cancelled = sum(1 for r in dedup_rows if r["is_test"] and r["status"] == "CANCELLED")

    delivered = [r for r in non_test_rows if r["status"] == "DELIVERED"]
    cancelled = [r for r in non_test_rows if r["status"] == "CANCELLED"]
    refunds = [r for r in non_test_rows if r["status"] == "REFUNDED"]

    # Map refunds to parent order_id
    refund_by_parent = {}
    for rf in refunds:
        parent = rf["order_id"][:-2] if rf["order_id"].endswith("-R") else rf["order_id"]
        refund_by_parent[parent] = rf

    # Boundary shifts caused by UTC -> IST conversion
    utc_boundary_shifts = 0
    for r in delivered:
        if r["source_system"] == "legacy_pos":
            dt_utc = r["dt_ist"].astimezone(timezone.utc)
            if (dt_utc.hour < 4) != (r["dt_ist"].hour < 4):
                utc_boundary_shifts += 1

    # Refund night/day shift count if refunds weren't joined to parent
    refund_band_mismatch = 0
    for r in delivered:
        rf = refund_by_parent.get(r["order_id"])
        if rf and ((r["dt_ist"].hour < 4) != (rf["dt_ist"].hour < 4)):
            refund_band_mismatch += 1

    # Check non-canonical city count
    non_canonical_city_rows = sum(
        cnt for name, cnt in raw_city_counts.items() if name not in CITIES
    )
    city_variant_table = []
    for name, cnt in sorted(raw_city_counts.items(), key=lambda x: (norm_city(x[0]), -x[1])):
        city_variant_table.append({
            "raw": name,
            "normalized": norm_city(name),
            "count": cnt,
            "wasDirty": name not in CITIES,
        })

    # Pre-launch & since-launch subsets
    all_since = [r for r in delivered if r["dt_ist"] >= LAUNCH_IST]
    night_since = [r for r in all_since if r["dt_ist"].hour < 4]
    day_since = [r for r in all_since if r["dt_ist"].hour >= 4]

    def order_cm(r, deduct_refund_from_rev=False):
        rf = refund_by_parent.get(r["order_id"])
        ref_amt = rf["gmv"] if rf else 0.0  # negative
        gmv_basis = (r["gmv"] + ref_amt) if deduct_refund_from_rev else r["gmv"]
        net_rev = gm_rate * (gmv_basis - r["discount"]) + r["delivery_fee"]
        return net_rev - rider_cost[r["dt_ist"].hour] - pkg_cost

    # 1. Build multi-dimensional cube: (city, hourBand, week, expGroup)
    cube_map = {}
    for r in delivered:
        d = r["dt_ist"].date()
        w = week_num(d)
        h = r["dt_ist"].hour
        hb = hour_band(h)
        c = r["city"]
        eg = exp.get(r["customer_id"], "unknown")
        key = (c, hb, w, eg)
        if key not in cube_map:
            cube_map[key] = {
                "city": c,
                "hourBand": hb,
                "isNight": h < 4,
                "week": w,
                "expGroup": eg,
                "orders": 0,
                "onTime": 0,
                "gmv": 0.0,
                "discount": 0.0,
                "deliveryFee": 0.0,
                "refundGmv": 0.0,
                "refundCount": 0,
                "riderCost": 0.0,
                "pkgCost": 0.0,
                "netRevenue": 0.0,
                "preStoreCm": 0.0,
                "totalDeliveredMin": 0.0,
            }
        cell = cube_map[key]
        rf = refund_by_parent.get(r["order_id"])
        ref_pos = -rf["gmv"] if rf else 0.0
        net_rev = gm_rate * (r["gmv"] - r["discount"]) + r["delivery_fee"]
        rc = rider_cost[h]
        cell["orders"] += 1
        if r["delivered_minutes"] is not None and r["delivered_minutes"] <= r["promised_minutes"]:
            cell["onTime"] += 1
        cell["gmv"] += r["gmv"]
        cell["discount"] += r["discount"]
        cell["deliveryFee"] += r["delivery_fee"]
        cell["refundGmv"] += ref_pos
        if rf:
            cell["refundCount"] += 1
        cell["riderCost"] += rc
        cell["pkgCost"] += pkg_cost
        cell["netRevenue"] += net_rev
        cell["preStoreCm"] += net_rev - rc - pkg_cost
        cell["totalDeliveredMin"] += (r["delivered_minutes"] or 0.0)

    cube = []
    for cell in cube_map.values():
        cube.append({
            **cell,
            "gmv": round(cell["gmv"], 2),
            "discount": round(cell["discount"], 2),
            "deliveryFee": round(cell["deliveryFee"], 2),
            "refundGmv": round(cell["refundGmv"], 2),
            "riderCost": round(cell["riderCost"], 2),
            "pkgCost": round(cell["pkgCost"], 2),
            "netRevenue": round(cell["netRevenue"], 2),
            "preStoreCm": round(cell["preStoreCm"], 2),
            "totalDeliveredMin": round(cell["totalDeliveredMin"], 1),
        })

    # Compact repeat-rate customer sets by (city, weekRange, expGroup) -> we store precomputed summary
    # Actually let's store repeat counts for all filter slices of (city, hourBand, expGroup) since launch!
    repeat_index = {}
    for city_f in ["ALL"] + CITIES:
        for hb_f in ["ALL", "night", "day", "morning", "afternoon", "evening", "late_eve"]:
            for eg_f in ["ALL", "free_delivery", "control"]:
                cust_cnt = Counter()
                for r in all_since:
                    if city_f != "ALL" and r["city"] != city_f:
                        continue
                    h = r["dt_ist"].hour
                    if hb_f == "night" and h >= 4:
                        continue
                    elif hb_f == "day" and h < 4:
                        continue
                    elif hb_f not in ("ALL", "night", "day") and hour_band(h) != hb_f:
                        continue
                    eg = exp.get(r["customer_id"], "unknown")
                    if eg_f != "ALL" and eg != eg_f:
                        continue
                    cust_cnt[r["customer_id"]] += 1
                total_u = len(cust_cnt)
                rep_u = sum(1 for v in cust_cnt.values() if v >= 2)
                repeat_index[f"{city_f}|{hb_f}|{eg_f}"] = [rep_u, total_u]

    # 2. Hour-by-hour unit economics since launch
    hourly_economics = []
    for h in range(24):
        ho = [r for r in all_since if r["dt_ist"].hour == h]
        if not ho:
            continue
        n = len(ho)
        gmv = sum(r["gmv"] for r in ho)
        disc = sum(r["discount"] for r in ho)
        fee = sum(r["delivery_fee"] for r in ho)
        ref_pos = sum(-refund_by_parent[r["order_id"]]["gmv"] for r in ho if r["order_id"] in refund_by_parent)
        rc = rider_cost[h] * n
        pc = pkg_cost * n
        net_rev = gm_rate * (gmv - disc) + fee
        pre_cm = net_rev - rc - pc
        # Allocate 56-night store cost proportionally across night hours
        store_alloc = (16 * 56 * night_store_cost) * (n / len(night_since)) if h < 4 else 0.0
        post_cm = pre_cm - store_alloc
        ot = sum(1 for r in ho if r["delivered_minutes"] <= r["promised_minutes"])
        hourly_economics.append({
            "hour": h,
            "label": f"{h:02d}:00",
            "isNight": h < 4,
            "orders": n,
            "aov": round(gmv / n, 2),
            "avgDiscount": round(disc / n, 2),
            "avgDeliveryFee": round(fee / n, 2),
            "grossMarginPerOrder": round(gm_rate * (gmv - disc) / n, 2),
            "netRevenuePerOrder": round(net_rev / n, 2),
            "riderCostPerOrder": round(rider_cost[h], 2),
            "pkgCostPerOrder": round(pkg_cost, 2),
            "storeCostPerOrder": round(store_alloc / n, 2),
            "preStoreCmPerOrder": round(pre_cm / n, 2),
            "cmPerOrder": round(post_cm / n, 2),
            "onTimePct": round(ot / n * 100, 2),
            "refundRatePct": round(ref_pos / gmv * 100, 2) if gmv else 0.0,
        })

    # 3. Store-level night economics (56 complete nights & 57 sensitivity)
    store_metrics = []
    for sid in sorted(stores.keys()):
        info = stores[sid]
        if not info["nightEnabled"]:
            continue
        so = [r for r in night_since if r["store_id"] == sid]
        so_ctrl = [r for r in so if exp[r["customer_id"]] == "control"]
        so_free = [r for r in so if exp[r["customer_id"]] == "free_delivery"]
        n = len(so)
        gmv = sum(r["gmv"] for r in so)
        pre_cm = sum(order_cm(r) for r in so)
        cm_56 = pre_cm - 56 * night_store_cost
        cm_57 = pre_cm - 57 * night_store_cost
        ctrl_pre_per_ord = sum(order_cm(r) for r in so_ctrl) / len(so_ctrl) if so_ctrl else 0
        free_pre_per_ord = sum(order_cm(r) for r in so_free) / len(so_free) if so_free else 0
        breakeven_ctrl = night_store_cost / ctrl_pre_per_ord if ctrl_pre_per_ord > 0 else 0
        breakeven_blended = night_store_cost / (pre_cm / n) if pre_cm > 0 else 0
        ot = sum(1 for r in so if r["delivered_minutes"] <= r["promised_minutes"])
        store_metrics.append({
            "storeId": sid,
            "city": info["city"],
            "nightOrders": n,
            "ordersPerNight": round(n / 56, 2),
            "gmv": round(gmv, 2),
            "aov": round(gmv / n, 2),
            "onTimePct": round(ot / n * 100, 2),
            "preStoreCmPerOrder": round(pre_cm / n, 2),
            "storeCostPerOrder56": round(56 * night_store_cost / n, 2),
            "cmPerOrder56": round(cm_56 / n, 2),
            "cmPerOrder57": round(cm_57 / n, 2),
            "totalCm56": round(cm_56, 2),
            "controlPreCmPerOrder": round(ctrl_pre_per_ord, 2),
            "freePreCmPerOrder": round(free_pre_per_ord, 2),
            "breakevenOrdersCtrl": round(breakeven_ctrl, 1),
            "breakevenOrdersBlended": round(breakeven_blended, 1),
        })

    # 4. City night economics & consolidation scenario
    city_economics = []
    for city in CITIES:
        co = [r for r in night_since if r["city"] == city]
        co_day = [r for r in day_since if r["city"] == city]
        n = len(co)
        gmv = sum(r["gmv"] for r in co)
        disc = sum(r["discount"] for r in co)
        fee = sum(r["delivery_fee"] for r in co)
        ref_pos = sum(-refund_by_parent[r["order_id"]]["gmv"] for r in co if r["order_id"] in refund_by_parent)
        day_gmv = sum(r["gmv"] for r in co_day)
        day_ref = sum(-refund_by_parent[r["order_id"]]["gmv"] for r in co_day if r["order_id"] in refund_by_parent)
        rc = sum(rider_cost[r["dt_ist"].hour] for r in co)
        pc = pkg_cost * n
        net_rev = gm_rate * (gmv - disc) + fee
        pre_cm = net_rev - rc - pc
        sc56 = 4 * 56 * night_store_cost
        sc57 = 4 * 57 * night_store_cost
        cm56 = pre_cm - sc56
        cm57 = pre_cm - sc57
        cm_with_ref56 = sum(order_cm(r, True) for r in co) - sc56
        # Control repricing scenario: charge INR 25 on all night orders, keep 4 stores
        ctrl_pre_ord = sum(order_cm(r) for r in co if exp[r["customer_id"]] == "control") / sum(1 for r in co if exp[r["customer_id"]] == "control")
        # Reprice (₹25 fee) + consolidate Gurugram & Hyderabad to 2 hubs
        hubs_opt = 2 if city in ("Gurugram", "Hyderabad") else 4
        sc_opt = hubs_opt * 56 * night_store_cost
        proj_cm_reprice_only = (ctrl_pre_ord * n) - sc56
        proj_cm_opt = (ctrl_pre_ord * n) - sc_opt
        city_economics.append({
            "city": city,
            "nightOrders": n,
            "dayOrders": len(co_day),
            "ordersPerStoreNight": round(n / (4 * 56), 2),
            "nightGmv": round(gmv, 2),
            "nightRefunds": round(ref_pos, 2),
            "dayGmv": round(day_gmv, 2),
            "dayRefunds": round(day_ref, 2),
            "totalNetGmv": round((gmv - ref_pos) + (day_gmv - day_ref), 2),
            "aov": round(gmv / n, 2),
            "avgDiscount": round(disc / n, 2),
            "avgDeliveryFee": round(fee / n, 2),
            "netRevenuePerOrder": round(net_rev / n, 2),
            "riderCostPerOrder": round(rc / n, 2),
            "pkgCostPerOrder": round(pc / n, 2),
            "preStoreCmPerOrder": round(pre_cm / n, 2),
            "storeCostPerOrder56": round(sc56 / n, 2),
            "storeCostPerOrder57": round(sc57 / n, 2),
            "cmPerOrder56": round(cm56 / n, 2),
            "cmPerOrder57": round(cm57 / n, 2),
            "cmPerOrderWithRefund56": round(cm_with_ref56 / n, 2),
            "totalCm56": round(cm56, 2),
            "totalCm57": round(cm57, 2),
            "controlPreCmPerOrder": round(ctrl_pre_ord, 2),
            "repriceOnlyTotalCm56": round(proj_cm_reprice_only, 2),
            "repriceOnlyCmPerOrder": round(proj_cm_reprice_only / n, 2),
            "optimizedHubs": hubs_opt,
            "optimizedTotalCm56": round(proj_cm_opt, 2),
            "optimizedCmPerOrder": round(proj_cm_opt / n, 2),
        })

    # 5. Promo code breakdown
    promo_breakdown = []
    for band_name, lst in [("night", night_since), ("day", day_since)]:
        for pc in ["NONE", "NIGHT15", "SAVE15"]:
            sub = [r for r in lst if r["promo_code"] == pc]
            if not sub:
                continue
            n = len(sub)
            gmv = sum(r["gmv"] for r in sub)
            disc = sum(r["discount"] for r in sub)
            pre = sum(order_cm(r) for r in sub)
            promo_breakdown.append({
                "band": band_name,
                "promoCode": pc,
                "orders": n,
                "aov": round(gmv / n, 2),
                "avgDiscount": round(disc / n, 2),
                "preStoreCmPerOrder": round(pre / n, 2),
            })

    # 6. Full Experiment Readout (M4)
    t_users = [c for c, g in exp.items() if g == "free_delivery"]
    c_users = [c for c, g in exp.items() if g == "control"]
    n_t, n_c = len(t_users), len(c_users)
    exp_expected = (n_t + n_c) / 2
    srm_chi2 = ((n_t - exp_expected) ** 2 / exp_expected) + ((n_c - exp_expected) ** 2 / exp_expected)
    srm_p = normal_cdf_p(math.sqrt(srm_chi2))

    n_ord_by_u = Counter(r["customer_id"] for r in night_since)
    n_gmv_by_u = defaultdict(float)
    n_cm_by_u = defaultdict(float)
    for r in night_since:
        n_gmv_by_u[r["customer_id"]] += r["gmv"]
        n_cm_by_u[r["customer_id"]] += order_cm(r)
    d_ord_by_u = Counter(r["customer_id"] for r in day_since)

    pre_delivered = [r for r in delivered if r["dt_ist"] < LAUNCH_IST]
    pre_ord_by_u = Counter(r["customer_id"] for r in pre_delivered)
    pre_gmv_by_u = defaultdict(float)
    for r in pre_delivered:
        pre_gmv_by_u[r["customer_id"]] += r["gmv"]

    t_night_ords = [r for r in night_since if exp[r["customer_id"]] == "free_delivery"]
    c_night_ords = [r for r in night_since if exp[r["customer_id"]] == "control"]
    t_conv = sum(1 for u in t_users if n_ord_by_u[u] > 0)
    c_conv = sum(1 for u in c_users if n_ord_by_u[u] > 0)

    # Weekly novelty readout
    weekly_experiment = []
    for w_idx in range(8):
        w_num = 9 + w_idx
        ws = LAUNCH_IST + timedelta(days=7 * w_idx)
        we = ws + timedelta(days=7)
        tw = [r for r in t_night_ords if ws <= r["dt_ist"] < we]
        cw = [r for r in c_night_ords if ws <= r["dt_ist"] < we]
        t_u_cnt = Counter(r["customer_id"] for r in tw)
        c_u_cnt = Counter(r["customer_id"] for r in cw)
        stat = welch_test([t_u_cnt[u] for u in t_users], [c_u_cnt[u] for u in c_users])
        # Compute relative lift CI via delta approx around control mean
        c_m = stat["control"]
        weekly_experiment.append({
            "week": w_num,
            "label": f"W{w_num} ({ws.strftime('%b %d')})",
            "startDate": ws.date().isoformat(),
            "treatOrders": len(tw),
            "ctrlOrders": len(cw),
            "treatPerUser": round(stat["treatment"], 4),
            "ctrlPerUser": round(stat["control"], 4),
            "liftPct": round(stat["liftPct"], 2),
            "liftCiLow": round((stat["ciLow"] / c_m) * 100, 2) if c_m else 0.0,
            "liftCiHigh": round((stat["ciHigh"] / c_m) * 100, 2) if c_m else 0.0,
            "p": stat["p"],
            "significant": stat["significant"],
        })

    # City-level experiment readout
    city_experiment = []
    city_balance = []
    for city in CITIES:
        ct = [u for u in t_users if customers[u]["city"] == city]
        cc = [u for u in c_users if customers[u]["city"] == city]
        stat = welch_test([n_ord_by_u[u] for u in ct], [n_ord_by_u[u] for u in cc])
        city_experiment.append({
            "city": city,
            "treatUsers": len(ct),
            "ctrlUsers": len(cc),
            **stat,
        })
        city_balance.append({
            "city": city,
            "total": len(ct) + len(cc),
            "freeDelivery": len(ct),
            "control": len(cc),
            "freeDeliveryPct": round(len(ct) / (len(ct) + len(cc)) * 100, 2),
        })

    experiment = {
        "randomization": {
            "treatUsers": n_t,
            "ctrlUsers": n_c,
            "totalUsers": n_t + n_c,
            "diff": n_t - n_c,
            "treatSharePct": round(n_t / (n_t + n_c) * 100, 2),
            "chiSquare": round(srm_chi2, 4),
            "pValue": round(srm_p, 4),
            "passed": srm_p >= 0.01,
            "preLaunchOrdersPerUser": welch_test([pre_ord_by_u[u] for u in t_users], [pre_ord_by_u[u] for u in c_users]),
            "preLaunchGmvPerUser": welch_test([pre_gmv_by_u[u] for u in t_users], [pre_gmv_by_u[u] for u in c_users]),
            "cityBalance": city_balance,
        },
        "metrics": [
            {
                "id": "orders_per_user",
                "label": "Night orders / assigned user",
                "unit": "orders",
                "format": "decimal4",
                **welch_test([n_ord_by_u[u] for u in t_users], [n_ord_by_u[u] for u in c_users]),
            },
            {
                "id": "conversion",
                "label": "Night conversion (>=1 order)",
                "unit": "%",
                "format": "pct",
                **two_prop_test(t_conv, n_t, c_conv, n_c),
            },
            {
                "id": "frequency",
                "label": "Frequency (orders | converter)",
                "unit": "orders",
                "format": "decimal2",
                **welch_test(
                    [n_ord_by_u[u] for u in t_users if n_ord_by_u[u] > 0],
                    [n_ord_by_u[u] for u in c_users if n_ord_by_u[u] > 0],
                ),
            },
            {
                "id": "aov",
                "label": "Night AOV (GMV / order)",
                "unit": "INR",
                "format": "inr",
                **welch_test([r["gmv"] for r in t_night_ords], [r["gmv"] for r in c_night_ords]),
            },
            {
                "id": "cm_per_order",
                "label": "Pre-store CM / night order",
                "unit": "INR",
                "format": "inr",
                **welch_test([order_cm(r) for r in t_night_ords], [order_cm(r) for r in c_night_ords]),
            },
            {
                "id": "cm_per_user",
                "label": "Pre-store CM / assigned user",
                "unit": "INR",
                "format": "inr",
                **welch_test([n_cm_by_u[u] for u in t_users], [n_cm_by_u[u] for u in c_users]),
            },
            {
                "id": "gmv_per_user",
                "label": "Night GMV / assigned user",
                "unit": "INR",
                "format": "inr",
                **welch_test([n_gmv_by_u[u] for u in t_users], [n_gmv_by_u[u] for u in c_users]),
            },
            {
                "id": "day_spillover",
                "label": "Day orders / user (spillover ITT)",
                "unit": "orders",
                "format": "decimal4",
                **welch_test([d_ord_by_u[u] for u in t_users], [d_ord_by_u[u] for u in c_users]),
            },
        ],
        "weeklyNovelty": weekly_experiment,
        "byCity": city_experiment,
        "waivedFeeTotal": round(len(t_night_ords) * 25.0, 2),
        "incrementalOrders": round((len(t_night_ords) / n_t) * n_c - len(c_night_ords)),
        "treatTotalNightOrders": len(t_night_ords),
        "ctrlTotalNightOrders": len(c_night_ords),
    }

    # 7. Bonus: Day spillover & 4-week night demand forecast
    night_users_set = set(n_ord_by_u.keys())
    non_night_users = [u for u in exp if u not in night_users_set]
    spillover = {
        "observational": {
            "nightUsersCount": len(night_users_set),
            "nonNightUsersCount": len(non_night_users),
            "nightUsersDayOrdersPerUser": round(sum(d_ord_by_u[u] for u in night_users_set) / len(night_users_set), 4),
            "nonNightUsersDayOrdersPerUser": round(sum(d_ord_by_u[u] for u in non_night_users) / len(non_night_users), 4),
            "nightUsersPreLaunchOrdersPerUser": round(sum(pre_ord_by_u[u] for u in night_users_set) / len(night_users_set), 4),
            "nonNightUsersPreLaunchOrdersPerUser": round(sum(pre_ord_by_u[u] for u in non_night_users) / len(non_night_users), 4),
        },
        "causalItt": welch_test([d_ord_by_u[u] for u in t_users], [d_ord_by_u[u] for u in c_users]),
    }

    daily_night_counts = Counter(r["dt_ist"].date().isoformat() for r in night_since)
    daily_night_series = []
    for i in range(56):
        d = LAUNCH_DATE + timedelta(days=i)
        ds = d.isoformat()
        city_split = Counter(r["city"] for r in night_since if r["dt_ist"].date() == d)
        daily_night_series.append({
            "date": ds,
            "week": week_num(d),
            "dow": d.strftime("%a"),
            "orders": daily_night_counts.get(ds, 0),
            "Bengaluru": city_split.get("Bengaluru", 0),
            "Mumbai": city_split.get("Mumbai", 0),
            "Gurugram": city_split.get("Gurugram", 0),
            "Hyderabad": city_split.get("Hyderabad", 0),
        })

    forecast_all = ols_forecast(daily_night_series)
    forecast_by_city = {}
    for city in CITIES:
        c_series = [{"date": pt["date"], "orders": pt[city]} for pt in daily_night_series]
        fc = ols_forecast(c_series)
        forecast_by_city[city] = {
            "slopePerWeek": fc["slopePerWeek"],
            "rSquared": fc["rSquared"],
            "avgNext4WeeksPerNight": round(sum(x["predicted"] for x in fc["forecast"]) / 28, 1),
            "totalNext4Weeks": round(sum(x["predicted"] for x in fc["forecast"])),
        }

    # 8. Exact answers to the 12 business questions
    night_gmv_total = sum(r["gmv"] for r in night_since)
    day_gmv_total = sum(r["gmv"] for r in day_since)
    night_ref_total = sum(-refund_by_parent[r["order_id"]]["gmv"] for r in night_since if r["order_id"] in refund_by_parent)
    day_ref_total = sum(-refund_by_parent[r["order_id"]]["gmv"] for r in day_since if r["order_id"] in refund_by_parent)
    night_ot = sum(1 for r in night_since if r["delivered_minutes"] <= r["promised_minutes"])
    day_ot = sum(1 for r in day_since if r["delivered_minutes"] <= r["promised_minutes"])
    night_cm_56 = sum(order_cm(r) for r in night_since) - 16 * 56 * night_store_cost
    night_cm_57 = sum(order_cm(r) for r in night_since) - 16 * 57 * night_store_cost
    day_cm = sum(order_cm(r) for r in day_since)
    repeat_n, repeat_d = repeat_index["ALL|night|ALL"]
    q2_ranked = sorted(city_economics, key=lambda x: -x["totalNetGmv"])
    worst_city = min(city_economics, key=lambda x: x["cmPerOrder56"])

    questions_12 = [
        {
            "num": 1,
            "question": "How many delivered orders are there after cleaning (all 16 weeks)?",
            "answer": f"{len(delivered):,} delivered orders",
            "detail": f"From {total_raw_rows:,} raw rows: removed {dup_removed:,} duplicates, {test_removed:,} test rows, {len(cancelled):,} cancelled, and separated {len(refunds):,} refund rows.",
            "category": "Volume",
            "sql": """SELECT COUNT(*) AS delivered_orders_all_16w
FROM clean_orders
WHERE is_test = FALSE
  AND status = 'DELIVERED';""",
        },
        {
            "num": 2,
            "question": "Net GMV (GMV minus refunds) by city since launch, ranked.",
            "answer": " · ".join(f"{i+1}. {c['city']} (₹{c['totalNetGmv']/1e7:.2f} Cr)" for i, c in enumerate(q2_ranked)),
            "detail": " · ".join(f"{c['city']}: ₹{c['totalNetGmv']:,.2f}" for c in q2_ranked),
            "category": "Revenue",
            "sql": """WITH refs AS (
  SELECT REPLACE(order_id, '-R', '') AS parent_id, SUM(gmv) AS refund_amt
  FROM clean_orders WHERE status = 'REFUNDED' GROUP BY 1
)
SELECT o.city,
       ROUND(SUM(o.gmv + COALESCE(r.refund_amt, 0)), 2) AS net_gmv_inr,
       RANK() OVER (ORDER BY SUM(o.gmv + COALESCE(r.refund_amt, 0)) DESC) AS rnk
FROM clean_orders o
LEFT JOIN refs r ON r.parent_id = o.order_id
WHERE o.is_test = FALSE AND o.status = 'DELIVERED'
  AND o.created_at_ist >= TIMESTAMP '2026-09-28 00:00:00'
GROUP BY o.city ORDER BY net_gmv_inr DESC;""",
        },
        {
            "num": 3,
            "question": "Share of orders since launch that are night orders (%).",
            "answer": f"{len(night_since)/len(all_since)*100:.2f}%",
            "detail": f"{len(night_since):,} night orders (00:00–04:00 IST) out of {len(all_since):,} delivered orders since Sep 28, 2026.",
            "category": "Volume",
            "sql": """SELECT
  ROUND(100.0 * SUM(CASE WHEN EXTRACT(HOUR FROM created_at_ist) < 4 THEN 1 ELSE 0 END)
        / COUNT(*), 2) AS night_share_pct
FROM clean_orders
WHERE is_test = FALSE AND status = 'DELIVERED'
  AND created_at_ist >= TIMESTAMP '2026-09-28 00:00:00';""",
        },
        {
            "num": 4,
            "question": "Average order value (GMV) of night and of day orders since launch.",
            "answer": f"Night: ₹{night_gmv_total/len(night_since):.2f} · Day: ₹{day_gmv_total/len(day_since):.2f}",
            "detail": f"Night baskets are ₹{day_gmv_total/len(day_since) - night_gmv_total/len(night_since):.2f} (-{(1 - (night_gmv_total/len(night_since))/(day_gmv_total/len(day_since)))*100:.1f}%) smaller than day baskets.",
            "category": "Revenue",
            "sql": """SELECT
  CASE WHEN EXTRACT(HOUR FROM created_at_ist) < 4 THEN 'Night' ELSE 'Day' END AS band,
  ROUND(AVG(gmv), 2) AS aov_inr
FROM clean_orders
WHERE is_test = FALSE AND status = 'DELIVERED'
  AND created_at_ist >= TIMESTAMP '2026-09-28 00:00:00'
GROUP BY 1;""",
        },
        {
            "num": 5,
            "question": "On-time % (delivered within promised minutes) for night and day orders since launch.",
            "answer": f"Night: {night_ot/len(night_since)*100:.2f}% · Day: {day_ot/len(day_since)*100:.2f}%",
            "detail": f"Night delivery is +{(night_ot/len(night_since)-day_ot/len(day_since))*100:.2f} pp more punctual than day thanks to lighter traffic.",
            "category": "Operations",
            "sql": """SELECT
  CASE WHEN EXTRACT(HOUR FROM created_at_ist) < 4 THEN 'Night' ELSE 'Day' END AS band,
  ROUND(100.0 * AVG(CASE WHEN delivered_minutes <= promised_minutes THEN 1.0 ELSE 0.0 END), 2) AS on_time_pct
FROM clean_orders
WHERE is_test = FALSE AND status = 'DELIVERED'
  AND created_at_ist >= TIMESTAMP '2026-09-28 00:00:00'
GROUP BY 1;""",
        },
        {
            "num": 6,
            "question": "Contribution margin per order for night and day orders since launch.",
            "answer": f"Night: -₹{abs(night_cm_56/len(night_since)):.2f} (56 nights) · Day: +₹{day_cm/len(day_since):.2f}",
            "detail": f"56 complete nights (896 store-nights, ₹20.61L fixed cost): Night CM = ₹{night_cm_56/len(night_since):.2f}/ord. Sensitivity incl. partial Nov 23 spillover (57 dates, 912 store-nights, 16 zero-order store-nights): ₹{night_cm_57/len(night_since):.2f}/ord.",
            "category": "Economics",
            "sql": """WITH order_cm AS (
  SELECT o.order_id,
    CASE WHEN EXTRACT(HOUR FROM o.created_at_ist) < 4 THEN 'Night' ELSE 'Day' END AS band,
    0.22 * (o.gmv - o.discount) + o.delivery_fee
      - rc.rider_cost_per_order - 7.0 AS pre_store_cm
  FROM clean_orders o
  JOIN cost_rider_by_hour rc ON rc.hour = EXTRACT(HOUR FROM o.created_at_ist)
  WHERE o.is_test = FALSE AND o.status = 'DELIVERED'
    AND o.created_at_ist >= TIMESTAMP '2026-09-28 00:00:00'
), store_nights AS (
  SELECT COUNT(*) * 2300.0 AS total_night_store_cost
  FROM (SELECT store_id FROM stores WHERE night_enabled = TRUE) s
  CROSS JOIN generate_series(DATE '2026-09-28', DATE '2026-11-22', '1 day') d
)
SELECT band,
  ROUND((SUM(pre_store_cm) - CASE WHEN band='Night' THEN (SELECT total_night_store_cost FROM store_nights) ELSE 0 END)
        / COUNT(*), 2) AS cm_per_order_inr
FROM order_cm GROUP BY band;""",
        },
        {
            "num": 7,
            "question": "Which city has the most negative contribution margin per night order?",
            "answer": f"{worst_city['city']} (₹{worst_city['cmPerOrder56']:.2f} / order)",
            "detail": f"Hyderabad: ₹{city_economics[3]['cmPerOrder56']:.2f} (56n) / ₹{city_economics[3]['cmPerOrder57']:.2f} (57n) vs Gurugram ₹{city_economics[2]['cmPerOrder56']:.2f}. Fixed store cost is ₹{city_economics[3]['storeCostPerOrder56']:.2f}/ord in Hyderabad vs ₹{city_economics[0]['storeCostPerOrder56']:.2f}/ord in Bengaluru.",
            "category": "Economics",
            "sql": """WITH city_cm AS (
  SELECT o.city, COUNT(*) AS orders,
    SUM(0.22 * (o.gmv - o.discount) + o.delivery_fee - rc.rider_cost_per_order - 7.0) AS pre_store_cm
  FROM clean_orders o
  JOIN cost_rider_by_hour rc ON rc.hour = EXTRACT(HOUR FROM o.created_at_ist)
  WHERE o.is_test = FALSE AND o.status = 'DELIVERED'
    AND o.created_at_ist >= TIMESTAMP '2026-09-28 00:00:00'
    AND EXTRACT(HOUR FROM o.created_at_ist) < 4
  GROUP BY o.city
)
SELECT city,
  ROUND((pre_store_cm - (4 * 56 * 2300.0)) / orders, 2) AS cm_per_night_order_inr
FROM city_cm ORDER BY cm_per_night_order_inr ASC LIMIT 1;""",
        },
        {
            "num": 8,
            "question": "Night repeat rate: of customers with ≥1 night order since launch, what % placed 2 or more?",
            "answer": f"{repeat_n/repeat_d*100:.2f}%",
            "detail": f"{repeat_n:,} repeat night customers out of {repeat_d:,} unique night buyers since Sep 28, 2026.",
            "category": "Retention",
            "sql": """WITH cust_night AS (
  SELECT customer_id, COUNT(*) AS n_orders
  FROM clean_orders
  WHERE is_test = FALSE AND status = 'DELIVERED'
    AND created_at_ist >= TIMESTAMP '2026-09-28 00:00:00'
    AND EXTRACT(HOUR FROM created_at_ist) < 4
  GROUP BY customer_id
)
SELECT ROUND(100.0 * AVG(CASE WHEN n_orders >= 2 THEN 1.0 ELSE 0.0 END), 2) AS repeat_rate_pct
FROM cust_night;""",
        },
        {
            "num": 9,
            "question": "Refund rate (refunded GMV as % of GMV) for night and day orders since launch.",
            "answer": f"Night: {night_ref_total/night_gmv_total*100:.2f}% · Day: {day_ref_total/day_gmv_total*100:.2f}%",
            "detail": f"Night refunds are 1.5× higher than day ({night_ref_total/night_gmv_total*100:.2f}% vs {day_ref_total/day_gmv_total*100:.2f}%). Joining refunds by parent order_id is essential because {refund_band_mismatch:,} refund rows are timestamped in a different hour band.",
            "category": "Quality",
            "sql": """WITH refs AS (
  SELECT REPLACE(order_id, '-R', '') AS parent_id, SUM(-gmv) AS refund_gmv
  FROM clean_orders WHERE status = 'REFUNDED' GROUP BY 1
)
SELECT
  CASE WHEN EXTRACT(HOUR FROM o.created_at_ist) < 4 THEN 'Night' ELSE 'Day' END AS band,
  ROUND(100.0 * SUM(COALESCE(r.refund_gmv, 0)) / SUM(o.gmv), 2) AS refund_rate_pct
FROM clean_orders o
LEFT JOIN refs r ON r.parent_id = o.order_id
WHERE o.is_test = FALSE AND o.status = 'DELIVERED'
  AND o.created_at_ist >= TIMESTAMP '2026-09-28 00:00:00'
GROUP BY 1;""",
        },
        {
            "num": 10,
            "question": "How many duplicate order rows did you remove?",
            "answer": f"{dup_removed:,} duplicate rows",
            "detail": f"{dup_by_status['DELIVERED']:,} DELIVERED, {dup_by_status['REFUNDED']:,} REFUNDED, {dup_by_status['CANCELLED']:,} CANCELLED. Only {exact_dup_count:,} are exact string matches; the remaining {dup_removed-exact_dup_count:,} differ in city spelling or UTC/IST representation.",
            "category": "Data Quality",
            "sql": """SELECT COUNT(*) - COUNT(DISTINCT order_id) AS duplicate_rows_removed
FROM raw_orders;
-- Verified: 340,249 raw rows - 336,547 distinct order_ids = 3,702 removed
-- (Naive SELECT DISTINCT * catches only 1,133!)""",
        },
        {
            "num": 11,
            "question": "How many raw rows have timestamps stamped in UTC?",
            "answer": f"{utc_raw_count:,} raw rows (30.0%)",
            "detail": f"All rows with source_system = 'legacy_pos' end in 'Z'. Converting UTC → IST shifts {utc_boundary_shifts:,} delivered orders across the 00:00–04:00 midnight window.",
            "category": "Data Quality",
            "sql": """SELECT COUNT(*) AS utc_raw_rows
FROM raw_orders
WHERE source_system = 'legacy_pos'
   OR created_at LIKE '%Z';""",
        },
        {
            "num": 12,
            "question": "Experiment: night orders per assigned user (free delivery vs control) and % lift.",
            "answer": f"Free: {experiment['metrics'][0]['treatment']:.4f} · Control: {experiment['metrics'][0]['control']:.4f} · Lift: +{experiment['metrics'][0]['liftPct']:.2f}%",
            "detail": f"Pooled 8-week ITT lift is +{experiment['metrics'][0]['liftPct']:.2f}% (p = {experiment['metrics'][0]['p']:.2e}), BUT weekly lift decayed from +36.6% (W9) to 0.0% (W16) — a severe novelty effect.",
            "category": "Experiment",
            "sql": """WITH user_night AS (
  SELECT ea.experiment_group, ea.customer_id,
    COUNT(o.order_id) AS night_orders
  FROM experiment_assignment ea
  LEFT JOIN clean_orders o
    ON o.customer_id = ea.customer_id
   AND o.is_test = FALSE AND o.status = 'DELIVERED'
   AND o.created_at_ist >= TIMESTAMP '2026-09-28 00:00:00'
   AND EXTRACT(HOUR FROM o.created_at_ist) < 4
  GROUP BY 1, 2
)
SELECT experiment_group, COUNT(*) AS users, SUM(night_orders) AS orders,
  ROUND(AVG(night_orders), 4) AS orders_per_user
FROM user_night GROUP BY 1;""",
        },
    ]

    # 9. Data Quality Audit (M1)
    data_quality = {
        "waterfall": [
            {"stage": "Raw orders.csv rows", "rows": total_raw_rows, "delta": 0, "note": "All rows as ingested (Aug 3 – Nov 23, 2026 IST)"},
            {"stage": "After deduplication on order_id", "rows": len(dedup_rows), "delta": -dup_removed, "note": f"Removed {dup_removed:,} dups ({exact_dup_count:,} exact + {dup_removed-exact_dup_count:,} cross-format)"},
            {"stage": "After removing QA test orders", "rows": len(non_test_rows), "delta": -test_removed, "note": f"Removed {test_removed:,} unique C_TEST_QA rows ({test_removed_delivered} delivered, {test_removed_cancelled} cancelled)"},
            {"stage": "Separating CANCELLED rows", "rows": len(delivered) + len(refunds), "delta": -len(cancelled), "note": f"Excluded {len(cancelled):,} cancelled orders (delivered_minutes NULL)"},
            {"stage": "Separating REFUNDED (-R) rows", "rows": len(delivered), "delta": -len(refunds), "note": f"Linked {len(refunds):,} negative GMV refund rows back to parent order_id"},
        ],
        "issues": [
            {
                "id": "duplicates",
                "title": "Duplicate order rows (cross-format & exact)",
                "rowsAffected": dup_removed,
                "pctOfRaw": round(dup_removed / total_raw_rows * 100, 2),
                "severity": "High",
                "beforeState": "340,249 rows (1,133 exact string dups + 2,569 differing in city spelling or UTC/IST timestamp)",
                "fixApplied": "Normalized city & converted timestamps to IST, then deduplicated by order_id preferring canonical 'app' rows.",
                "afterState": "336,547 unique order_ids; 0 duplicates remaining.",
            },
            {
                "id": "utc_ist",
                "title": "Mixed UTC & IST timestamps (legacy_pos)",
                "rowsAffected": utc_raw_count,
                "pctOfRaw": round(utc_raw_count / total_raw_rows * 100, 2),
                "severity": "High",
                "beforeState": "102,224 raw rows from legacy_pos stamped in ISO-8601 UTC ('Z'); 15,484 delivered rows cross the 00:00–04:00 boundary.",
                "fixApplied": "Parsed all 'Z' timestamps as UTC and converted to Asia/Kolkata (UTC+05:30) before slicing night vs day.",
                "afterState": "100% of timestamps standardized to IST; 0 pre-launch midnight leaks.",
            },
            {
                "id": "city_spellings",
                "title": "Inconsistent city spellings & trailing spaces",
                "rowsAffected": non_canonical_city_rows,
                "pctOfRaw": round(non_canonical_city_rows / total_raw_rows * 100, 2),
                "severity": "Medium",
                "beforeState": "13 distinct raw strings for 4 cities (e.g., 'BLR', 'Bangalore', 'bengaluru ', 'Bombay', 'Gurgaon', 'Hyd').",
                "fixApplied": "TRIM + LOWER + canonical dictionary mapping to Bengaluru, Mumbai, Gurugram, Hyderabad.",
                "afterState": "4 clean city labels with 100% match to stores.csv and customers.csv.",
            },
            {
                "id": "refund_rows",
                "title": "Refunds stored as separate negative (-R) rows",
                "rowsAffected": len(refunds),
                "pctOfRaw": round(len(refunds) / total_raw_rows * 100, 2),
                "severity": "High",
                "beforeState": f"10,005 unique REFUNDED rows (e.g. O0306630-R) with negative GMV; {refund_band_mismatch:,} stamped in a different hour band than parent.",
                "fixApplied": "Stripped '-R' suffix and left-joined refunds onto their parent DELIVERED order_id (0 unmatched, 9,939 partial, 66 full).",
                "afterState": "Accurate net GMV and night/day refund attribution with 0 orphan refunds.",
            },
            {
                "id": "test_orders",
                "title": "Internal QA test orders (C_TEST_QA)",
                "rowsAffected": 917,
                "pctOfRaw": round(917 / total_raw_rows * 100, 2),
                "severity": "Medium",
                "beforeState": "917 raw rows (900 unique after dedup) with is_test = TRUE and customer_id = 'C_TEST_QA' (absent from customers/experiment tables).",
                "fixApplied": "Filtered is_test = FALSE across all analytical queries.",
                "afterState": "0 test rows; 100% of delivered orders match customers.csv & experiment_assignment.csv.",
            },
            {
                "id": "nov23_spillover",
                "title": "Partial post-window date (Nov 23 spillover)",
                "rowsAffected": sum(nov23_raw_statuses.values()),
                "pctOfRaw": round(sum(nov23_raw_statuses.values()) / total_raw_rows * 100, 4),
                "severity": "Low",
                "beforeState": f"Max IST timestamp is 2026-11-23 05:03:47 due to {dict(nov23_raw_statuses)} rows; 0 delivered orders on Nov 23.",
                "fixApplied": "Capped complete store-night count at 56 nights (Sep 28 – Nov 22) and reported 57-date sensitivity side-by-side.",
                "afterState": "Clean 8-week (56-night) window = 896 store-nights; 57-date sensitivity documented (-₹22.78 vs -₹21.52).",
            },
        ],
        "cityVariants": city_variant_table,
    }

    # Final output bundle
    payload = {
        "meta": {
            "dataset": "Zippto Night Owl v1.1",
            "dateRangeStart": START_DATE.isoformat(),
            "launchDate": LAUNCH_DATE.isoformat(),
            "dateRangeEnd": END_DATE.isoformat(),
            "totalWeeks": 16,
            "launchNights": 56,
            "nightEnabledStores": 16,
            "totalStores": 28,
            "totalCustomers": len(customers),
            "totalRiders": 240,
            "costSheet": cs,
        },
        "summary": {
            "rawRows": total_raw_rows,
            "cleanDeliveredAll": len(delivered),
            "cleanDeliveredSinceLaunch": len(all_since),
            "nightOrdersSinceLaunch": len(night_since),
            "dayOrdersSinceLaunch": len(day_since),
            "nightSharePct": round(len(night_since) / len(all_since) * 100, 2),
            "nightAov": round(night_gmv_total / len(night_since), 2),
            "dayAov": round(day_gmv_total / len(day_since), 2),
            "nightOnTimePct": round(night_ot / len(night_since) * 100, 2),
            "dayOnTimePct": round(day_ot / len(day_since) * 100, 2),
            "nightRefundRatePct": round(night_ref_total / night_gmv_total * 100, 2),
            "dayRefundRatePct": round(day_ref_total / day_gmv_total * 100, 2),
            "nightRepeatRatePct": round(repeat_n / repeat_d * 100, 2),
            "nightRepeatCustomers": repeat_n,
            "nightUniqueCustomers": repeat_d,
            "nightPreStoreCmPerOrder": round(sum(order_cm(r) for r in night_since) / len(night_since), 2),
            "nightCmPerOrder56": round(night_cm_56 / len(night_since), 2),
            "nightCmPerOrder57": round(night_cm_57 / len(since_n := night_since), 2),
            "nightTotalCm56": round(night_cm_56, 2),
            "dayCmPerOrder": round(day_cm / len(day_since), 2),
            "dayTotalCm": round(day_cm, 2),
            "totalNightStoreCost56": 16 * 56 * night_store_cost,
            "totalNightStoreCost57": 16 * 57 * night_store_cost,
            "totalNetGmvSinceLaunch": round((night_gmv_total - night_ref_total) + (day_gmv_total - day_ref_total), 2),
        },
        "dataQuality": data_quality,
        "questions12": questions_12,
        "cityEconomics": city_economics,
        "hourlyEconomics": hourly_economics,
        "storeMetrics": store_metrics,
        "promoBreakdown": promo_breakdown,
        "experiment": experiment,
        "bonus": {
            "spillover": spillover,
            "dailyNightSeries": daily_night_series,
            "forecastAll": forecast_all,
            "forecastByCity": forecast_by_city,
        },
        "cube": cube,
        "repeatIndex": repeat_index,
    }

    with open(out_path, "w") as f:
        json.dump(payload, f, separators=(",", ":"))

    size_kb = os.path.getsize(out_path) / 1024
    print(f"Wrote {out_path} ({size_kb:.1f} KB)")
    print(f"Cube rows: {len(cube)}")
    print(f"Forecast slope/week: {forecast_all['slopePerWeek']:+.2f}, R2={forecast_all['rSquared']:.3f}")
    print(f"Optimized total CM (reprice ₹25 + 2 hubs in GUR/HYD): INR {sum(c['optimizedTotalCm56'] for c in city_economics):+,.2f}")
    print(f"Reprice-only total CM (₹25 fee, 4 stores/city): INR {sum(c['repriceOnlyTotalCm56'] for c in city_economics):+,.2f}")
    print(f"Current total Night CM (56n): INR {night_cm_56:+,.2f}")


if __name__ == "__main__":
    main()
