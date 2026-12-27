-- ============================================================================
-- Zippto Night Owl (v1.1) — Reproducible SQL Analysis (PostgreSQL / DuckDB)
-- Author: Zippto Analytics | Dataset: 340,249 raw order rows (Aug 3 – Nov 22, 2026 IST)
-- Night window: 00:00–04:00 IST | Since launch: >= 2026-09-28 00:00:00 IST (56 nights)
-- ============================================================================

-- 1. CLEANING & STANDARDIZATION (M1)
CREATE OR REPLACE VIEW clean_orders_all AS
WITH normalized AS (
  SELECT
    order_id,
    customer_id,
    store_id,
    rider_id,
    CASE LOWER(TRIM(city))
      WHEN 'bengaluru' THEN 'Bengaluru'
      WHEN 'bangalore' THEN 'Bengaluru'
      WHEN 'blr'       THEN 'Bengaluru'
      WHEN 'mumbai'    THEN 'Mumbai'
      WHEN 'bombay'    THEN 'Mumbai'
      WHEN 'gurugram'  THEN 'Gurugram'
      WHEN 'gurgaon'   THEN 'Gurugram'
      WHEN 'hyderabad' THEN 'Hyderabad'
      WHEN 'hyd'       THEN 'Hyderabad'
    END AS city,
    CASE
      WHEN source_system = 'legacy_pos' OR created_at LIKE '%Z'
        THEN (CAST(created_at AS TIMESTAMPTZ) AT TIME ZONE 'Asia/Kolkata')
      ELSE CAST(created_at AS TIMESTAMP)
    END AS created_at_ist,
    source_system,
    status,
    CAST(gmv AS DOUBLE PRECISION) AS gmv,
    CAST(discount AS DOUBLE PRECISION) AS discount,
    CAST(delivery_fee AS DOUBLE PRECISION) AS delivery_fee,
    NULLIF(promo_code, '') AS promo_code,
    CAST(promised_minutes AS INTEGER) AS promised_minutes,
    NULLIF(delivered_minutes, '')::DOUBLE PRECISION AS delivered_minutes,
    (is_test = 'True' OR is_test = TRUE) AS is_test
  FROM raw_orders
),
deduped AS (
  SELECT *,
    ROW_NUMBER() OVER (
      PARTITION BY order_id
      ORDER BY CASE WHEN source_system = 'app' THEN 0 ELSE 1 END
    ) AS rn
  FROM normalized
)
SELECT
  order_id, customer_id, store_id, rider_id, city, created_at_ist,
  source_system, status, gmv, discount, delivery_fee, promo_code,
  promised_minutes, delivered_minutes, is_test
FROM deduped
WHERE rn = 1;

-- Refund lookup joined back to parent order_id (avoids night/day timestamp drift)
CREATE OR REPLACE VIEW order_refunds AS
SELECT
  REPLACE(order_id, '-R', '') AS parent_order_id,
  SUM(gmv) AS refund_gmv_neg,        -- negative INR
  SUM(-gmv) AS refund_gmv_pos        -- positive INR
FROM clean_orders_all
WHERE is_test = FALSE
  AND status = 'REFUNDED'
GROUP BY 1;

-- Canonical delivered order fact table with IST hour band & pre-store CM
CREATE OR REPLACE VIEW delivered_facts AS
SELECT
  o.order_id,
  o.customer_id,
  o.store_id,
  o.city,
  o.created_at_ist,
  EXTRACT(HOUR FROM o.created_at_ist)::INT AS order_hour,
  CASE WHEN EXTRACT(HOUR FROM o.created_at_ist) < 4 THEN 'Night' ELSE 'Day' END AS band,
  (o.created_at_ist >= TIMESTAMP '2026-09-28 00:00:00') AS since_launch,
  o.gmv,
  o.discount,
  o.delivery_fee,
  o.promo_code,
  o.promised_minutes,
  o.delivered_minutes,
  (o.delivered_minutes <= o.promised_minutes) AS is_on_time,
  COALESCE(r.refund_gmv_pos, 0.0) AS refund_gmv,
  rc.rider_cost_per_order,
  7.0 AS packaging_cost,
  (0.22 * (o.gmv - o.discount) + o.delivery_fee) AS net_revenue,
  (0.22 * (o.gmv - o.discount) + o.delivery_fee - rc.rider_cost_per_order - 7.0) AS pre_store_cm,
  ea.experiment_group
FROM clean_orders_all o
LEFT JOIN order_refunds r ON r.parent_order_id = o.order_id
JOIN cost_rider_by_hour rc ON rc.hour = EXTRACT(HOUR FROM o.created_at_ist)::INT
LEFT JOIN experiment_assignment ea ON ea.customer_id = o.customer_id
WHERE o.is_test = FALSE
  AND o.status = 'DELIVERED';

-- ============================================================================
-- THE 12 BUSINESS QUESTIONS (M3)
-- ============================================================================

-- Q1: Delivered orders after cleaning (all 16 weeks) -> 316,981
SELECT COUNT(*) AS q1_delivered_orders_all_16w
FROM delivered_facts;

-- Q2: Net GMV by city since launch, ranked
SELECT
  city,
  ROUND(SUM(gmv - refund_gmv), 2) AS net_gmv_inr,
  RANK() OVER (ORDER BY SUM(gmv - refund_gmv) DESC) AS city_rank
FROM delivered_facts
WHERE since_launch = TRUE
GROUP BY city
ORDER BY net_gmv_inr DESC;

-- Q3: Share of orders since launch that are night orders (%) -> 16.89%
SELECT
  ROUND(100.0 * SUM(CASE WHEN band = 'Night' THEN 1 ELSE 0 END) / COUNT(*), 2) AS q3_night_share_pct
FROM delivered_facts
WHERE since_launch = TRUE;

-- Q4: Average order value (GMV) of night and day orders since launch
SELECT band, ROUND(AVG(gmv), 2) AS aov_inr
FROM delivered_facts
WHERE since_launch = TRUE
GROUP BY band;

-- Q5: On-time % for night and day orders since launch
SELECT band, ROUND(100.0 * AVG(CASE WHEN is_on_time THEN 1.0 ELSE 0.0 END), 2) AS on_time_pct
FROM delivered_facts
WHERE since_launch = TRUE
GROUP BY band;

-- Q6: Contribution margin per order (56 complete nights; swap '2026-11-22' -> '2026-11-23' for 57-date sensitivity)
WITH store_nights AS (
  SELECT COUNT(*) * 2300.0 AS total_night_store_cost
  FROM (SELECT store_id FROM stores WHERE night_enabled = TRUE) s
  CROSS JOIN generate_series(DATE '2026-09-28', DATE '2026-11-22', '1 day') d
)
SELECT
  band,
  COUNT(*) AS orders,
  ROUND(SUM(pre_store_cm) / COUNT(*), 2) AS pre_store_cm_per_order,
  ROUND(
    (SUM(pre_store_cm) - CASE WHEN band = 'Night' THEN (SELECT total_night_store_cost FROM store_nights) ELSE 0 END)
    / COUNT(*), 2
  ) AS cm_per_order_inr
FROM delivered_facts
WHERE since_launch = TRUE
GROUP BY band;

-- Q7: City with most negative CM per night order -> Hyderabad (-₹52.14 / ord on 56n; -₹53.96 on 57n)
SELECT
  city,
  COUNT(*) AS night_orders,
  ROUND((SUM(pre_store_cm) - (4 * 56 * 2300.0)) / COUNT(*), 2) AS cm_per_night_order_inr
FROM delivered_facts
WHERE since_launch = TRUE AND band = 'Night'
GROUP BY city
ORDER BY cm_per_night_order_inr ASC;

-- Q8: Night repeat rate (>=2 night orders since launch) -> 85.72%
WITH cust_night AS (
  SELECT customer_id, COUNT(*) AS n_orders
  FROM delivered_facts
  WHERE since_launch = TRUE AND band = 'Night'
  GROUP BY customer_id
)
SELECT ROUND(100.0 * AVG(CASE WHEN n_orders >= 2 THEN 1.0 ELSE 0.0 END), 2) AS q8_night_repeat_rate_pct
FROM cust_night;

-- Q9: Refund rate (refunded GMV % of GMV) for night and day since launch
SELECT
  band,
  ROUND(100.0 * SUM(refund_gmv) / SUM(gmv), 2) AS refund_rate_pct
FROM delivered_facts
WHERE since_launch = TRUE
GROUP BY band;

-- Q10: Duplicate order rows removed -> 3,702
SELECT COUNT(*) - COUNT(DISTINCT order_id) AS q10_duplicate_rows_removed
FROM raw_orders;

-- Q11: Raw rows with timestamps in UTC -> 102,224
SELECT COUNT(*) AS q11_utc_raw_rows
FROM raw_orders
WHERE source_system = 'legacy_pos' OR created_at LIKE '%Z';

-- Q12: Experiment — night orders per assigned user & % lift
WITH user_night AS (
  SELECT
    ea.experiment_group,
    ea.customer_id,
    COUNT(df.order_id) AS night_orders
  FROM experiment_assignment ea
  LEFT JOIN delivered_facts df
    ON df.customer_id = ea.customer_id
   AND df.since_launch = TRUE
   AND df.band = 'Night'
  GROUP BY 1, 2
)
SELECT
  experiment_group,
  COUNT(*) AS assigned_users,
  SUM(night_orders) AS total_night_orders,
  ROUND(AVG(night_orders), 4) AS night_orders_per_user
FROM user_night
GROUP BY 1;
