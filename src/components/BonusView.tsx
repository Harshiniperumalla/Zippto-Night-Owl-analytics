import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import type { AnalyticsPayload } from '../types';
import { CITIES, formatNum, formatPValue } from '../utils/analytics';

interface BonusViewProps {
  data: AnalyticsPayload;
}

export function BonusView({ data }: BonusViewProps) {
  const { spillover, dailyNightSeries, forecastAll, forecastByCity } = data.bonus;

  const combinedSeries = [
    ...dailyNightSeries.map((d, i) => ({
      date: d.date.slice(5),
      actual: d.orders,
      fitted: forecastAll.fitted[i],
      predicted: null as number | null,
      band: null as [number, number] | null,
    })),
    ...forecastAll.forecast.map((f) => ({
      date: f.date.slice(5),
      actual: null as number | null,
      fitted: null as number | null,
      predicted: f.predicted,
      band: [f.ciLow, f.ciHigh] as [number, number],
    })),
  ];

  const totalNext28 = Math.round(
    forecastAll.forecast.reduce((a, f) => a + f.predicted, 0)
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">
          Bonus Analysis, AI Judgment (M7) &amp; Submission Guide
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Daytime habit spillover test, 4-week night demand forecast, honest AI audit, and real-world project submission checklist.
        </p>
      </div>

      {/* Daytime Spillover Check */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Bonus 1: Do Night Users Order More During the Day Too?
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Comparing naive observational averages against the randomized Intention-to-Treat (ITT) test
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div className="border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500">Observational (Since Launch)</div>
            <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">
              {spillover.observational.nightUsersDayOrdersPerUser.toFixed(3)} vs{' '}
              {spillover.observational.nonNightUsersDayOrdersPerUser.toFixed(3)}
            </div>
            <div className="mt-1 text-xs text-slate-600">
              Day orders/user for night buyers vs non-night users (+0.05% — no gap).
            </div>
          </div>
          <div className="border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500">Pre-Launch Selection Check (W1–W8)</div>
            <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">
              {spillover.observational.nightUsersPreLaunchOrdersPerUser.toFixed(3)} vs{' '}
              {spillover.observational.nonNightUsersPreLaunchOrdersPerUser.toFixed(3)}
            </div>
            <div className="mt-1 text-xs text-slate-600">
              Future night users were already slightly heavier buyers (+1.6%) pre-launch.
            </div>
          </div>
          <div className="border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500">Causal ITT (Free Delivery vs Control)</div>
            <div className="mt-1 font-mono font-semibold text-slate-900 tabular-nums">
              +{spillover.causalItt.liftPct.toFixed(2)}% (p = {formatPValue(spillover.causalItt.p)})
            </div>
            <div className="mt-1 text-xs text-slate-600">
              {spillover.causalItt.treatment.toFixed(4)} vs {spillover.causalItt.control.toFixed(4)} · 95% CI [{spillover.causalItt.ciLow.toFixed(3)}, {spillover.causalItt.ciHigh.toFixed(3)}]. Not significant.
            </div>
          </div>
        </div>
      </section>

      {/* 4-Week Night Demand Forecast */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Bonus 2: 4-Week Night Demand Forecast (Weeks 17–20)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              OLS trend + day-of-week seasonality fit on 56 launch nights (R² = {forecastAll.rSquared.toFixed(3)}, RMSE = {forecastAll.rmse} orders/night)
            </p>
          </div>
          <div className="text-xs text-slate-600 font-mono tabular-nums text-right">
            Trend: {forecastAll.slopePerWeek.toFixed(2)} orders/night per week · Next 28 nights: {formatNum(totalNext28)} orders
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={combinedSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10.5, fill: '#64748b' }}
                interval={6}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                domain={[350, 720]}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }}
              />
              <ReferenceLine x="11-23" stroke="#475569" strokeDasharray="4 4" label={{ value: 'Forecast', fontSize: 10, fill: '#475569', position: 'insideTopRight' }} />
              <Area
                type="monotone"
                dataKey="band"
                name="95% Prediction Band"
                fill="#dbeafe"
                stroke="none"
                fillOpacity={0.7}
              />
              <Line
                type="monotone"
                dataKey="actual"
                name="Actual Orders"
                stroke="#0f172a"
                strokeWidth={1.8}
                dot={false}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="fitted"
                name="OLS Fit"
                stroke="#94a3b8"
                strokeDasharray="4 3"
                strokeWidth={1.5}
                dot={false}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="predicted"
                name="Forecast"
                stroke="#1e3a8a"
                strokeWidth={2.2}
                dot={false}
                connectNulls={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {CITIES.map((city) => {
            const fc = forecastByCity[city];
            return (
              <div key={city} className="border border-slate-200 rounded-md p-3">
                <div className="text-xs font-medium text-slate-900">{city}</div>
                <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
                  {fc.avgNext4WeeksPerNight.toFixed(1)} / night
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  Slope {fc.slopePerWeek >= 0 ? '+' : ''}
                  {fc.slopePerWeek.toFixed(1)}/wk · 28d total {formatNum(fc.totalNext4Weeks)}
                </div>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-slate-600">
          <strong>Important caveat:</strong> The negative slope (-7.37 orders/night per week) reflects the W9–W10 free-delivery novelty spike fading back toward the ~500 orders/night steady baseline — not necessarily secular demand decay.
        </p>
      </section>

      {/* M7: AI Judgment */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            AI Judgment: Honest Assessment (M7)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Where AI accelerated analysis, how every number was independently verified, and where AI was wrong.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs leading-relaxed text-slate-700">
          <div className="border border-slate-200 rounded-lg p-4">
            <div className="font-semibold text-slate-900 mb-1.5">Where AI Helped</div>
            <p>
              Drafted the SQL cleaning CTEs (IST conversion, city mapping dictionary, refund parent-join), built Welch t-test / SRM helpers quickly, and structured the 1-page CFO memo and interactive turnaround simulator.
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-4">
            <div className="font-semibold text-slate-900 mb-1.5">How We Checked It</div>
            <p>
              Reconciled row counts at every waterfall step (340,249 → 336,547 → 335,647 → 316,981), verified zero diffs among normalized duplicate order IDs, wrote 7 automated unit test assertions on exact cube metrics, and cross-checked 56-night vs 57-date sensitivity.
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-4">
            <div className="font-semibold text-red-700 mb-1.5">One Place AI Was Wrong</div>
            <p>
              A naive first-pass query using <code className="font-mono text-[11px] bg-slate-100 px-1 rounded">SELECT DISTINCT *</code> caught only <strong>1,133 duplicates</strong> instead of <strong>3,702</strong> (missing 2,569 cross-format duplicates differing in city spelling or UTC/IST timestamp). A second subtle miss was using <code className="font-mono text-[11px] bg-slate-100 px-1 rounded">MAX(created_at_ist::date)</code> which pulled in 2026-11-23 (0 delivered orders, 16 phantom zero-order store-nights) and inflated store cost by ₹36,800.
            </p>
          </div>
        </div>
      </section>

      {/* Real-world submission guide */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Submission Checklist &amp; Real-World Build Guide
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Exact deliverables required for submission and how to run this end-to-end like a production data team.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs leading-relaxed text-slate-700">
          <div className="space-y-2">
            <div className="font-semibold text-slate-900 text-sm">What You Must Submit</div>
            <ul className="list-disc pl-4 space-y-1.5">
              <li><strong>Public GitHub Repo</strong> (created after brief unlock): include your Python cleaning script (scripts/process_data.py), reproducible SQL (sql/zippto_night_owl_analysis.sql), dashboard code, and a clear README.md.</li>
              <li><strong>Public Report Doc</strong> (PDF in repo or public Google Doc): paste the 1-page CFO Memo (M6), Data Quality Audit table (M1), 12-question answer table (M3), Experiment readout + novelty chart (M4), and AI Judgment note (M7).</li>
              <li><strong>Live Dashboard Link</strong>: publish this React dashboard (or deploy on Vercel / Render / Cloud Run, or recreate in Looker Studio / Power BI / Streamlit using the exported summary tables).</li>
            </ul>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-slate-900 text-sm">How to Build This in the Real World</div>
            <ol className="list-decimal pl-4 space-y-1.5">
              <li><strong>Ingest Raw Zone:</strong> Land raw POS &amp; app CSV/events untouched into BigQuery / Snowflake / DuckDB with ingestion timestamps.</li>
              <li><strong>Transform (dbt / SQL):</strong> Build staging (stg_orders fixing UTC→IST, city casing, dedup on order_id), intermediate (int_order_refunds stripping -R), and fact (fct_delivered_orders) models with automated dbt tests (unique order_id, not_null city, accepted_values).</li>
              <li><strong>Semantic Metrics &amp; BI:</strong> Define contribution margin and repeat rate once in a semantic layer so Finance and Growth see identical numbers.</li>
              <li><strong>Walkthrough Prep:</strong> Be ready to defend: (a) deduplicating <em>after</em> normalizing city/IST (3,702 vs 1,133), (b) why ₹2,300/store-night pushes Gurugram &amp; Hyderabad negative despite +₹48.71 pre-store CM, and (c) why the pooled +14.85% lift is misleading because W16 decayed to 0.0%.</li>
            </ol>
          </div>
        </div>
      </section>
    </div>
  );
}
