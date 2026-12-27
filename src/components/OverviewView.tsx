import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
} from 'recharts';
import { ArrowRight, RotateCcw } from 'lucide-react';
import type { AnalyticsPayload, City, DashboardFilters, HourBandFilter, ExpGroupFilter, WeekRangeFilter } from '../types';
import {
  aggregateCube,
  buildWeeklyTrend,
  CITIES,
  HOUR_BAND_LABELS,
  formatINR,
  formatINRExact,
  formatNum,
} from '../utils/analytics';

interface OverviewViewProps {
  data: AnalyticsPayload;
  filters: DashboardFilters;
  onChangeFilters: (next: DashboardFilters) => void;
  onNavigate: (tab: string) => void;
}

export function OverviewView({ data, filters, onChangeFilters, onNavigate }: OverviewViewProps) {
  const agg = aggregateCube(
    data.cube,
    filters,
    data.repeatIndex,
    data.meta.costSheet.night_store_cost_per_store_per_night_inr
  );
  const weekly = buildWeeklyTrend(
    data.cube,
    filters,
    data.meta.costSheet.night_store_cost_per_store_per_night_inr
  );

  // Dynamic city breakdown under current hour/week/exp filters
  const cityBreakdown = CITIES.map((city) => {
    const m = aggregateCube(
      data.cube,
      { ...filters, city },
      data.repeatIndex,
      data.meta.costSheet.night_store_cost_per_store_per_night_inr
    );
    return {
      city,
      orders: m.orders,
      nightOrders: m.nightOrders,
      netGmv: m.netGmv,
      cmPerOrder: Number(m.cmPerOrder.toFixed(2)),
      preStoreCmPerOrder: Number(m.preStoreCmPerOrder.toFixed(2)),
      onTimePct: Number(m.onTimePct.toFixed(1)),
      aov: Number(m.aov.toFixed(0)),
      refundRatePct: Number(m.refundRatePct.toFixed(2)),
    };
  });

  const hasActiveFilter =
    filters.city !== 'ALL' ||
    filters.hourBand !== 'ALL' ||
    filters.weekFilter !== 'since_launch' ||
    filters.expGroup !== 'ALL' ||
    filters.includeNov23;

  const isFilteredNight = filters.hourBand === 'night';
  const cmIsPositive = agg.cmPerOrder >= 0;

  return (
    <div className="space-y-6">
      {/* Executive Headline Banner */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="max-w-3xl">
            <div className="text-xs font-medium text-slate-500 mb-1.5">
              Executive Verdict · Aug 3 – Nov 22, 2026 (IST) · 316,981 cleaned delivered orders
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
              Night Owl loses ₹{Math.abs(data.summary.nightCmPerOrder56).toFixed(2)}/order today — not from demand, but from free delivery and low-density hubs.
            </h1>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Pre-store unit economics are positive (<span className="font-mono font-medium text-emerald-700 whitespace-nowrap">+₹{data.summary.nightPreStoreCmPerOrder.toFixed(2)}/order</span>). Ending the ₹25 fee waiver (whose lift decayed from +36.6% in Week 9 to 0.0% in Week 16) and consolidating Gurugram &amp; Hyderabad from 4 to 2 night hubs flips 8-week profit from{' '}
              <span className="font-mono font-medium text-red-700 whitespace-nowrap">{formatINR(data.summary.nightTotalCm56, true)}</span> to{' '}
              <span className="font-mono font-medium text-emerald-700 whitespace-nowrap">+₹2.77 L</span> (₹25 fee, 2 hubs in GUR/HYD).
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => onNavigate('memo')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Read CFO Memo
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <section
        aria-label="Dashboard filters"
        className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-end gap-4"
      >
        <div className="flex flex-col gap-1 min-w-[140px]">
          <label htmlFor="filter-city" className="text-xs font-medium text-slate-600">
            City
          </label>
          <select
            id="filter-city"
            value={filters.city}
            onChange={(e) => onChangeFilters({ ...filters, city: e.target.value as 'ALL' | City })}
            className="h-9 px-2.5 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-900/20"
          >
            <option value="ALL">All 4 Cities</option>
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1 min-w-[165px]">
          <label htmlFor="filter-hour" className="text-xs font-medium text-slate-600">
            Hour Band (IST)
          </label>
          <select
            id="filter-hour"
            value={filters.hourBand}
            onChange={(e) =>
              onChangeFilters({ ...filters, hourBand: e.target.value as HourBandFilter })
            }
            className="h-9 px-2.5 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-900/20"
          >
            {(Object.keys(HOUR_BAND_LABELS) as HourBandFilter[]).map((k) => (
              <option key={k} value={k}>
                {HOUR_BAND_LABELS[k]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1 min-w-[175px]">
          <label htmlFor="filter-week" className="text-xs font-medium text-slate-600">
            Time Window
          </label>
          <select
            id="filter-week"
            value={filters.weekFilter}
            onChange={(e) =>
              onChangeFilters({ ...filters, weekFilter: e.target.value as WeekRangeFilter })
            }
            className="h-9 px-2.5 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-900/20"
          >
            <option value="since_launch">Since Launch (W9–W16)</option>
            <option value="pre_launch">Pre-Launch (W1–W8)</option>
            <option value="all_16">All 16 Weeks (W1–W16)</option>
            <optgroup label="Single Launch Week">
              {[9, 10, 11, 12, 13, 14, 15, 16].map((w) => (
                <option key={w} value={`w${w}`}>
                  Week {w}
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        <div className="flex flex-col gap-1 min-w-[160px]">
          <label htmlFor="filter-exp" className="text-xs font-medium text-slate-600">
            Experiment Group
          </label>
          <select
            id="filter-exp"
            value={filters.expGroup}
            onChange={(e) =>
              onChangeFilters({ ...filters, expGroup: e.target.value as ExpGroupFilter })
            }
            className="h-9 px-2.5 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-900/20"
          >
            <option value="ALL">All Assigned Users</option>
            <option value="free_delivery">Free Delivery (₹0)</option>
            <option value="control">Control (₹25 night fee)</option>
          </select>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <div className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-md">
            <button
              type="button"
              onClick={() => onChangeFilters({ ...filters, includeNov23: false })}
              className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                !filters.includeNov23
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              56 Complete Nights
            </button>
            <button
              type="button"
              onClick={() => onChangeFilters({ ...filters, includeNov23: true })}
              className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                filters.includeNov23
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              57 Dates (incl. Nov 23)
            </button>
          </div>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={() =>
                onChangeFilters({
                  city: 'ALL',
                  hourBand: 'ALL',
                  weekFilter: 'since_launch',
                  expGroup: 'ALL',
                  includeNov23: false,
                })
              }
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>
      </section>

      {/* 6 Primary KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Delivered Orders</div>
          <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatNum(agg.orders)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {agg.nightSharePct.toFixed(1)}% night · {formatNum(agg.nightOrders)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Net GMV</div>
          <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatINR(agg.netGmv, true)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Refund rate {agg.refundRatePct.toFixed(2)}%
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Avg Order Value</div>
          <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatINRExact(agg.aov)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Gross GMV / delivered
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">
            CM / Order {isFilteredNight ? '(post-store)' : ''}
          </div>
          <div
            className={`mt-1.5 text-2xl font-semibold font-mono tabular-nums ${
              cmIsPositive ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {agg.cmPerOrder >= 0 ? '+' : ''}
            {formatINRExact(agg.cmPerOrder)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Pre-store +{formatINRExact(agg.preStoreCmPerOrder)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Repeat Rate (≥2)</div>
          <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {agg.repeatRatePct !== null ? `${agg.repeatRatePct.toFixed(2)}%` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {agg.repeatUsers !== null && agg.uniqueUsers !== null
              ? `${formatNum(agg.repeatUsers)} / ${formatNum(agg.uniqueUsers)} users`
              : 'Select "Since Launch"'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">On-Time %</div>
          <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {agg.onTimePct.toFixed(2)}%
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Avg {agg.avgDeliveredMin.toFixed(1)} min delivery
          </div>
        </div>
      </section>

      {/* Main Charts Grid */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* 16-Week Volume & Contribution Margin */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Weekly Orders &amp; Contribution Margin</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Launch began Week 9 (Sep 28, 2026) · Respects city, hour band &amp; experiment filters
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-600 shrink-0">
              <span>Orders (bars)</span>
              <span>·</span>
              <span className="text-indigo-900 font-medium">CM / order ₹ (line)</span>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={weekly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : `${v}`)}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11, fill: '#1e3a8a' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `₹${v}`}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
                  }}
                  formatter={(value: any, name: any) => {
                    if (name === 'Orders') return [formatNum(Number(value)), 'Orders'];
                    return [formatINRExact(Number(value)), 'CM / Order'];
                  }}
                />
                <ReferenceLine x="W9" yAxisId="left" stroke="#475569" strokeDasharray="4 4" />
                <ReferenceLine y={0} yAxisId="right" stroke="#cbd5e1" />
                <Bar yAxisId="left" dataKey="orders" name="Orders" radius={[3, 3, 0, 0]} maxBarSize={28}>
                  {weekly.map((entry) => (
                    <Cell key={entry.label} fill={entry.isLaunch ? '#cbd5e1' : '#e2e8f0'} />
                  ))}
                </Bar>
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="cmPerOrder"
                  name="CM / Order"
                  stroke="#1e3a8a"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#1e3a8a' }}
                  activeDot={{ r: 5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* City CM / Order Bar Chart (click to drill down) */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">City Contribution Margin / Order</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any city bar to filter the dashboard · Currently viewing{' '}
              <span className="font-medium text-slate-700">{HOUR_BAND_LABELS[filters.hourBand]}</span>
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cityBreakdown} margin={{ top: 8, right: 16, left: 4, bottom: 0 }} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `₹${v}`}
                />
                <YAxis
                  type="category"
                  dataKey="city"
                  width={84}
                  tick={{ fontSize: 12, fill: '#0f172a', fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                  formatter={(value: any) => [formatINRExact(Number(value)), 'CM / Order']}
                />
                <ReferenceLine x={0} stroke="#64748b" />
                <Bar
                  dataKey="cmPerOrder"
                  radius={[0, 4, 4, 0]}
                  barSize={28}
                  cursor="pointer"
                  onClick={(entry) => {
                    const clickedCity = (entry?.payload as { city?: City } | undefined)?.city;
                    if (clickedCity) {
                      onChangeFilters({
                        ...filters,
                        city: filters.city === clickedCity ? 'ALL' : clickedCity,
                      });
                    }
                  }}
                >
                  {cityBreakdown.map((entry) => (
                    <Cell
                      key={entry.city}
                      fill={entry.cmPerOrder >= 0 ? '#15803d' : '#b91c1c'}
                      fillOpacity={filters.city === 'ALL' || filters.city === entry.city ? 0.88 : 0.3}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* City Drill-Down Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">City Performance Drill-Down</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select a row to focus on that city or jump to Unit Economics for store-level utilization.
            </p>
          </div>
          <button
            onClick={() => onNavigate('economics')}
            className="text-xs font-medium text-indigo-900 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Inspect 16 night stores →
          </button>
        </div>
        <div className="overflow-x-auto clean-scroll">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                <th className="text-left py-2.5 px-5">City</th>
                <th className="text-right py-2.5 px-4">Orders</th>
                <th className="text-right py-2.5 px-4">Net GMV</th>
                <th className="text-right py-2.5 px-4">AOV</th>
                <th className="text-right py-2.5 px-4">On-Time %</th>
                <th className="text-right py-2.5 px-4">Refund %</th>
                <th className="text-right py-2.5 px-4">Pre-Store CM/Ord</th>
                <th className="text-right py-2.5 px-5">CM / Order</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cityBreakdown.map((row) => {
                const isSelected = filters.city === row.city;
                return (
                  <tr
                    key={row.city}
                    onClick={() =>
                      onChangeFilters({
                        ...filters,
                        city: isSelected ? 'ALL' : row.city,
                      })
                    }
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-indigo-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3 px-5 font-medium text-slate-900">{row.city}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatNum(row.orders)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatINR(row.netGmv, true)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      ₹{row.aov}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.onTimePct.toFixed(1)}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.refundRatePct.toFixed(2)}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                      +{formatINRExact(row.preStoreCmPerOrder)}
                    </td>
                    <td
                      className={`py-3 px-5 text-right font-mono font-medium tabular-nums ${
                        row.cmPerOrder >= 0 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {row.cmPerOrder >= 0 ? '+' : ''}
                      {formatINRExact(row.cmPerOrder)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Night vs Day Snapshot Strip */}
      <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <button
          onClick={() =>
            onChangeFilters({
              ...filters,
              hourBand: 'night',
              weekFilter: 'since_launch',
            })
          }
          className="text-left bg-white border border-slate-200 rounded-lg p-4 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <div className="text-xs text-slate-500">Night Delivery Share (Q3)</div>
          <div className="mt-1 text-xl font-semibold text-slate-900 font-mono tabular-nums">16.89%</div>
          <div className="mt-1 text-xs text-indigo-900">Filter to Night (00–04 IST) →</div>
        </button>

        <button
          onClick={() => onNavigate('experiment')}
          className="text-left bg-white border border-slate-200 rounded-lg p-4 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <div className="text-xs text-slate-500">Free Delivery Lift (Q12)</div>
          <div className="mt-1 text-xl font-semibold text-amber-700 font-mono tabular-nums">+14.85% → 0.0%</div>
          <div className="mt-1 text-xs text-indigo-900">View novelty decay (W9–W16) →</div>
        </button>

        <button
          onClick={() => onNavigate('questions')}
          className="text-left bg-white border border-slate-200 rounded-lg p-4 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <div className="text-xs text-slate-500">12 Business Questions (M3)</div>
          <div className="mt-1 text-xl font-semibold text-slate-900 font-mono tabular-nums">12 / 12 SQL</div>
          <div className="mt-1 text-xs text-indigo-900">Open answer table &amp; queries →</div>
        </button>

        <button
          onClick={() => onNavigate('quality')}
          className="text-left bg-white border border-slate-200 rounded-lg p-4 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <div className="text-xs text-slate-500">Data Cleaning (M1)</div>
          <div className="mt-1 text-xl font-semibold text-slate-900 font-mono tabular-nums">3,702 dups</div>
          <div className="mt-1 text-xs text-indigo-900">102,224 UTC rows standardized →</div>
        </button>
      </section>
    </div>
  );
}
