import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import type { AnalyticsPayload } from '../types';
import { formatNum } from '../utils/analytics';

interface DataQualityViewProps {
  data: AnalyticsPayload;
}

export function DataQualityView({ data }: DataQualityViewProps) {
  const { waterfall, issues, cityVariants } = data.dataQuality;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">
          Data Quality Audit (M1)
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Every planted issue identified in <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">orders.csv</code> (340,249 raw rows), rows affected, cleaning rule, and before/after reconciliation.
        </p>
      </div>

      {/* Row Reconciliation Waterfall */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-1">Cleaning Row Waterfall</h2>
          <p className="text-xs text-slate-500 mb-4">From raw ingest to canonical delivered order fact table</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={waterfall}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[300000, 345000]}
                  tick={{ fontSize: 10.5, fill: '#64748b' }}
                  tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="stage"
                  width={165}
                  tick={{ fontSize: 11, fill: '#0f172a' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                  formatter={(v: any) => [formatNum(Number(v)), 'Rows']}
                />
                <Bar dataKey="rows" radius={[0, 4, 4, 0]} barSize={26}>
                  {waterfall.map((w, i) => (
                    <Cell key={w.stage} fill={i === waterfall.length - 1 ? '#15803d' : '#1e3a8a'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Before / After Counts</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <th className="text-left py-2.5 px-4">Pipeline Stage</th>
                  <th className="text-right py-2.5 px-3">Delta</th>
                  <th className="text-right py-2.5 px-4">Remaining</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {waterfall.map((w) => (
                  <tr key={w.stage}>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{w.stage}</div>
                      <div className="text-slate-500 mt-0.5">{w.note}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-red-700 align-top">
                      {w.delta === 0 ? '—' : formatNum(w.delta)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-medium tabular-nums text-slate-900 align-top">
                      {formatNum(w.rows)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Issues Register */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Planted Data Quality Issues &amp; Fixes</h2>
        </div>
        <div className="overflow-x-auto clean-scroll">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                <th className="text-left py-2.5 px-4">Issue</th>
                <th className="text-right py-2.5 px-3">Rows Affected</th>
                <th className="text-left py-2.5 px-3">Before</th>
                <th className="text-left py-2.5 px-3">Fix Applied</th>
                <th className="text-left py-2.5 px-4">After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 align-top">
              {issues.map((issue) => (
                <tr key={issue.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 min-w-[180px]">
                    <div className="font-semibold text-slate-900">{issue.title}</div>
                    <div
                      className={`mt-0.5 text-[11px] font-medium ${
                        issue.severity === 'High'
                          ? 'text-red-700'
                          : issue.severity === 'Medium'
                            ? 'text-amber-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {issue.severity} impact · {issue.pctOfRaw}% of raw
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-medium tabular-nums text-slate-900 whitespace-nowrap">
                    {formatNum(issue.rowsAffected)}
                  </td>
                  <td className="py-3 px-3 text-slate-600 max-w-[240px] leading-relaxed">
                    {issue.beforeState}
                  </td>
                  <td className="py-3 px-3 text-slate-700 max-w-[240px] leading-relaxed">
                    {issue.fixApplied}
                  </td>
                  <td className="py-3 px-4 text-emerald-800 max-w-[220px] leading-relaxed">
                    {issue.afterState}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* City Variants Normalization Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Raw City Spelling Mapping (13 → 4 Canonical)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Whitespace-padded, lowercased, and legacy names standardized before grouping or joining stores.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                <th className="text-left py-2.5 px-4">Raw String (exact)</th>
                <th className="text-left py-2.5 px-4">Normalized City</th>
                <th className="text-right py-2.5 px-4">Raw Row Count</th>
                <th className="text-left py-2.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cityVariants.map((cv) => (
                <tr key={cv.raw}>
                  <td className="py-2 px-4 font-mono text-slate-800">"{cv.raw}"</td>
                  <td className="py-2 px-4 font-medium text-slate-900">{cv.normalized}</td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-700">
                    {formatNum(cv.count)}
                  </td>
                  <td className="py-2 px-4">
                    {cv.wasDirty ? (
                      <span className="text-amber-700 font-medium">Remapped</span>
                    ) : (
                      <span className="text-slate-500">Canonical</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
