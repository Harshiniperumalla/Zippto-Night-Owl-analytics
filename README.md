# Zippto Night Owl Analytics (v1.1)

End-to-end executive data analysis answering whether Zippto's midnight-to-4 AM delivery makes or loses money, backed by 340,249 raw order rows cleaned to 316,981 delivered orders across 16 weeks (Aug 3 – Nov 22, 2026 IST).

## Executive Verdict

- **Decision:** Keep Night Owl operating, **end the ₹0 free-delivery waiver immediately** (restore the ₹25 night fee), and **consolidate Gurugram and Hyderabad from 4 to 2 night hubs each**.
- **Impact:** Flips 8-week night contribution margin from **-₹6.32 L (-₹21.52/order)** to **+₹2.73 L (+₹9.30/order)** across all 4 cities.
- **Why:** Pre-store contribution is positive (+₹48.69/order). Losses stem from fixed night store overhead (₹2,300/store-night) diluted across low-density hubs in Gurugram (23.4 orders/night) & Hyderabad (22.6 orders/night), plus a free-delivery waiver whose lift decayed from **+36.6% (Week 9)** to **0.0% (Week 16)**.

## What's Inside

- `scripts/process_data.py` — Reproducible Python pipeline cleaning raw CSV/JSON files into `data/processed/zippto_analytics.json` (228 KB).
- `sql/zippto_night_owl_analysis.sql` — PostgreSQL/DuckDB SQL queries covering cleaning (M1), unit economics (M2), and all 12 business questions (M3).
- `server.ts` — Full-stack Express server serving `/api/analytics`, `/api/export/sql`, and grounded Gemini Ask-the-Data chat (`/api/chat`).
- `src/` — Interactive React + Tailwind + Recharts analytics workspace with Overview filters, 1-page printable CFO Memo + Turnaround Simulator, Unit Economics waterfall, A/B Experiment novelty readout, 12-question SQL table, Data Quality audit, 4-week OLS forecast, M7 AI judgment, and submission guide.
- `src/utils/analytics.test.ts` — Automated `node:test` reconciliation suite.

## Reproduce Locally

```bash
# 1. Process raw dataset (place extracted CSV/JSON in data/raw/)
python3 scripts/process_data.py

# 2. Run unit tests
npx --yes tsx --test src/utils/analytics.test.ts

# 3. Install & start dashboard
npm install
npm run dev
```

Set `GEMINI_API_KEY` in `.env` (or Settings > Secrets) to enable the Ask the Data chat tab.
