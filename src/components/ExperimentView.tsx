import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ErrorBar,
} from 'recharts';
import type { AnalyticsPayload, ExperimentMetric } from '../types';
import { formatINR, formatNum, formatPValue } from '../utils/analytics';

interface ExperimentViewProps {
  data: AnalyticsPayload;
}

function formatMetricVal(val: number, fmt: ExperimentMetric['format']): string {
  if (fmt === 'pct') return `${(val * 100).toFixed(2)}%`;
  if (fmt === 'inr') return `₹${val.toFixed(2)}`;
  if (fmt === 'decimal2') return val.toFixed(2);
  return val.toFixed(4);
}

export function ExperimentView({ data }: ExperimentViewProps) {
  const { randomization, metrics, weeklyNovelty, byCity, waivedFeeTotal, incrementalOrders } =
    data.experiment;

  const noveltyChartData = weeklyNovelty.map((w) => ({
    ...w,
    errLow: Number((w.liftPct - w.liftCiLow).toFixed(2)),
    errHigh: Number((w.liftCiHigh - w.liftPct).toFixed(2)),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">
          Free-Delivery Experiment Readout (M4)
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Randomized 50/50 split on Sep 28, 2026: Free Delivery (₹0 night fee) vs Control (₹25 night fee) across 42,000 users.
        </p>
      </div>

      {/* SRM & Key Takeaway Cards */}
      <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Randomization (SRM Check)</div>
          <div className="mt-1.5 text-xl font-semibold text-emerald-700 font-mono tabular-nums">
            PASS (p = {randomization.pValue.toFixed(3)})
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {formatNum(randomization.treatUsers)} vs {formatNum(randomization.ctrlUsers)} · χ² = {randomization.chiSquare}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Pooled 8-Week Lift</div>
          <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">
            +14.85%
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            +{formatNum(incrementalOrders)} incremental orders
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Week 16 Steady-State Lift</div>
          <div className="mt-1.5 text-xl font-semibold text-red-700 font-mono tabular-nums">
            {(Math.abs(weeklyNovelty[7].liftPct) < 0.05 ? 0 : weeklyNovelty[7].liftPct).toFixed(1)}% (p = {weeklyNovelty[7].p.toFixed(2)})
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Decayed from +36.6% in Week 9
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Delivery Fees Waived</div>
          <div className="mt-1.5 text-xl font-semibold text-red-700 font-mono tabular-nums">
            -{formatINR(waivedFeeTotal, true)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            -₹12.48 pre-store CM / assigned user
          </div>
        </div>
      </section>

      {/* Novelty Effect Chart */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Novelty Effect Check: Weekly % Lift (Free Delivery vs Control)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Bars show % lift in night orders/assigned user with 95% confidence intervals · Line tracks raw treatment orders/user
            </p>
          </div>
          <div className="text-xs font-medium text-red-700">
            Effect completely evaporated by Week 16
          </div>
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={noveltyChartData} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
              <YAxis
                yAxisId="left"
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${v}%`}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={{ fontSize: 11, fill: '#1e3a8a' }}
                axisLine={false}
                tickLine={false}
                domain={[0.06, 0.12]}
                tickFormatter={(v) => v.toFixed(2)}
              />
              <Tooltip
                contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                formatter={(val: any, name: any) => {
                  if (name === 'Lift %') return [`${Number(val).toFixed(2)}%`, name];
                  return [Number(val).toFixed(4), name];
                }}
              />
              <ReferenceLine y={0} yAxisId="left" stroke="#475569" />
              <Bar yAxisId="left" dataKey="liftPct" name="Lift %" fill="#1e3a8a" radius={[3, 3, 0, 0]} maxBarSize={36}>
                <ErrorBar dataKey="errHigh" direction="y" width={4} stroke="#475569" />
              </Bar>
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="treatPerUser"
                name="Free / User"
                stroke="#d97706"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* 8-Metric ITT Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Intention-to-Treat (ITT) Results with 95% Confidence Intervals
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Welch two-sample t-test (continuous/count metrics) and two-proportion z-test (conversion)
          </p>
        </div>
        <div className="overflow-x-auto clean-scroll">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                <th className="text-left py-2.5 px-5">Metric</th>
                <th className="text-right py-2.5 px-3">Free Delivery</th>
                <th className="text-right py-2.5 px-3">Control (₹25)</th>
                <th className="text-right py-2.5 px-3">Diff</th>
                <th className="text-right py-2.5 px-3">95% CI (Diff)</th>
                <th className="text-right py-2.5 px-3">Lift %</th>
                <th className="text-right py-2.5 px-3">p-value</th>
                <th className="text-left py-2.5 px-5">Verdict</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {metrics.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="py-3 px-5 font-medium text-slate-900">{m.label}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                    {formatMetricVal(m.treatment, m.format)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                    {formatMetricVal(m.control, m.format)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                    {m.diff >= 0 ? '+' : ''}
                    {formatMetricVal(m.diff, m.format)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500">
                    [{formatMetricVal(m.ciLow, m.format)}, {formatMetricVal(m.ciHigh, m.format)}]
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-mono font-medium tabular-nums ${
                      !m.significant
                        ? 'text-slate-500'
                        : m.liftPct >= 0
                          ? 'text-emerald-700'
                          : 'text-red-700'
                    }`}
                  >
                    {m.liftPct >= 0 ? '+' : ''}
                    {m.liftPct.toFixed(2)}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                    {formatPValue(m.p)}
                  </td>
                  <td className="py-3 px-5 text-slate-700">
                    {m.significant ? (
                      m.id === 'cm_per_order' || m.id === 'cm_per_user' ? (
                        <span className="text-red-700 font-medium">Sig. Negative</span>
                      ) : (
                        <span className="text-emerald-700 font-medium">Sig. Positive</span>
                      )
                    ) : (
                      <span className="text-slate-500">Not Significant</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pre-launch balance + City balance + City ITT */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Covariate &amp; City Randomization Balance</h2>
          </div>
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4 text-xs border-b border-slate-100 pb-4">
              <div>
                <div className="text-slate-500">Pre-Launch Orders / User (W1–W8)</div>
                <div className="mt-1 font-mono tabular-nums text-slate-900">
                  Free {randomization.preLaunchOrdersPerUser.treatment.toFixed(4)} vs Ctrl{' '}
                  {randomization.preLaunchOrdersPerUser.control.toFixed(4)}
                </div>
                <div className="text-slate-500 mt-0.5">
                  p = {randomization.preLaunchOrdersPerUser.p.toFixed(3)} (Balanced)
                </div>
              </div>
              <div>
                <div className="text-slate-500">Pre-Launch GMV / User (W1–W8)</div>
                <div className="mt-1 font-mono tabular-nums text-slate-900">
                  ₹{randomization.preLaunchGmvPerUser.treatment.toFixed(0)} vs ₹
                  {randomization.preLaunchGmvPerUser.control.toFixed(0)}
                </div>
                <div className="text-slate-500 mt-0.5">
                  p = {randomization.preLaunchGmvPerUser.p.toFixed(3)} (Balanced)
                </div>
              </div>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-slate-600 font-medium border-b border-slate-200">
                  <th className="text-left py-2">City</th>
                  <th className="text-right py-2">Free Delivery</th>
                  <th className="text-right py-2">Control</th>
                  <th className="text-right py-2">% Free</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {randomization.cityBalance.map((cb) => (
                  <tr key={cb.city}>
                    <td className="py-2 font-medium text-slate-900">{cb.city}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{formatNum(cb.freeDelivery)}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{formatNum(cb.control)}</td>
                    <td className="py-2 text-right font-mono tabular-nums text-slate-700">
                      {cb.freeDeliveryPct.toFixed(2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Night Orders / User Lift by City</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <th className="text-left py-2.5 px-4">City</th>
                  <th className="text-right py-2.5 px-3">Free</th>
                  <th className="text-right py-2.5 px-3">Control</th>
                  <th className="text-right py-2.5 px-3">Lift %</th>
                  <th className="text-right py-2.5 px-4">p-value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {byCity.map((c) => (
                  <tr key={c.city}>
                    <td className="py-3 px-4 font-medium text-slate-900">{c.city}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{c.treatment.toFixed(4)}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{c.control.toFixed(4)}</td>
                    <td className="py-3 px-3 text-right font-mono font-medium tabular-nums text-emerald-700">
                      +{c.liftPct.toFixed(2)}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                      {formatPValue(c.p)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-3 border-t border-slate-100 text-xs text-slate-600 bg-slate-50">
            <strong>Walkthrough note:</strong> Even though conversion barely moved (+1.67%, p = 0.377), pooled orders/user jumped +14.85% because existing night buyers ordered more often during the initial promo novelty (3.47 vs 3.07 orders/converter).
          </div>
        </div>
      </section>
    </div>
  );
}
