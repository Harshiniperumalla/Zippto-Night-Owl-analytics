import { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
} from 'recharts';
import type { AnalyticsPayload, City } from '../types';
import { CITIES, formatINRExact, formatNum, getCostWaterfall } from '../utils/analytics';

interface UnitEconomicsViewProps {
  data: AnalyticsPayload;
}

export function UnitEconomicsView({ data }: UnitEconomicsViewProps) {
  const [selectedCity, setSelectedCity] = useState<'ALL' | City>('ALL');
  const [includeNov23, setIncludeNov23] = useState(false);

  const wf = getCostWaterfall(data, selectedCity, includeNov23);

  const waterfallData = [
    { label: '22% Goods Margin', value: Number(wf.goodsMargin.toFixed(2)), fill: '#15803d' },
    { label: '+ Delivery Fee', value: Number(wf.avgFee.toFixed(2)), fill: '#16a34a' },
    { label: '= Net Revenue', value: Number(wf.netRev.toFixed(2)), fill: '#1e3a8a' },
    { label: '- Rider (Night)', value: -Number(wf.avgRider.toFixed(2)), fill: '#d97706' },
    { label: '- Packaging', value: -Number(wf.avgPkg.toFixed(2)), fill: '#d97706' },
    { label: '= Pre-Store CM', value: Number(wf.preStore.toFixed(2)), fill: '#0284c7' },
    { label: '- Store Fixed Cost', value: -Number(wf.avgStore.toFixed(2)), fill: '#b91c1c' },
    {
      label: '= Net Night CM',
      value: Number(wf.finalCm.toFixed(2)),
      fill: wf.finalCm >= 0 ? '#15803d' : '#991b1b',
    },
  ];

  const filteredStores =
    selectedCity === 'ALL'
      ? data.storeMetrics
      : data.storeMetrics.filter((s) => s.city === selectedCity);

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Unit Economics Build-Up (M2)
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            GMV → Net revenue (22% after discount + fee) → Rider, packaging &amp; fixed store cost (₹2,300/store-night).
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex p-0.5 bg-slate-100 border border-slate-200 rounded-md whitespace-nowrap">
            <button
              onClick={() => setSelectedCity('ALL')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                selectedCity === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              All
            </button>
            {CITIES.map((c) => (
              <button
                key={c}
                onClick={() => setSelectedCity(c)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                  selectedCity === c ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="inline-flex p-0.5 bg-slate-100 border border-slate-200 rounded-md whitespace-nowrap">
            <button
              onClick={() => setIncludeNov23(false)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                !includeNov23 ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              56 Nights
            </button>
            <button
              onClick={() => setIncludeNov23(true)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                includeNov23 ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              57 Dates
            </button>
          </div>
        </div>
      </div>

      {/* Margin Bridge Summary + Waterfall */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Night Order Contribution Margin Bridge ({selectedCity === 'ALL' ? 'All Cities' : selectedCity})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Per delivered night order (INR) across {formatNum(wf.totalOrders)} orders · AVG GMV ₹{wf.avgAov.toFixed(2)} · AVG Discount ₹{wf.avgDisc.toFixed(2)}
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={waterfallData} margin={{ top: 10, right: 12, left: 0, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10.5, fill: '#475569' }}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={48}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `₹${v}`}
                />
                <Tooltip
                  contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                  formatter={(v: any) => [formatINRExact(Number(v)), 'Per Night Order']}
                />
                <ReferenceLine y={0} stroke="#475569" />
                <Bar dataKey="value" radius={[3, 3, 0, 0]} maxBarSize={44}>
                  {waterfallData.map((entry) => (
                    <Cell key={entry.label} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 mb-3">Exact Line-Item Breakdown</h2>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-2 flex justify-between">
                <dt className="text-slate-600">Gross GMV (AOV)</dt>
                <dd className="font-mono tabular-nums text-slate-900">{formatINRExact(wf.avgAov)}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-600">Less: Promo Discounts</dt>
                <dd className="font-mono tabular-nums text-slate-700">-{formatINRExact(wf.avgDisc)}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-600">Goods Margin (22%)</dt>
                <dd className="font-mono tabular-nums text-emerald-700">+{formatINRExact(wf.goodsMargin)}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-600">Delivery Fee Collected</dt>
                <dd className="font-mono tabular-nums text-emerald-700">+{formatINRExact(wf.avgFee)}</dd>
              </div>
              <div className="py-2 flex justify-between font-medium">
                <dt className="text-slate-900">Net Revenue</dt>
                <dd className="font-mono tabular-nums text-slate-900">{formatINRExact(wf.netRev)}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-600">Less: Rider Cost (00–04)</dt>
                <dd className="font-mono tabular-nums text-amber-700">-{formatINRExact(wf.avgRider)}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-600">Less: Packaging</dt>
                <dd className="font-mono tabular-nums text-amber-700">-{formatINRExact(wf.avgPkg)}</dd>
              </div>
              <div className="py-2 flex justify-between font-medium">
                <dt className="text-slate-900">Pre-Store CM</dt>
                <dd className="font-mono tabular-nums text-emerald-700">+{formatINRExact(wf.preStore)}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-600">Less: Night Store Fixed Cost</dt>
                <dd className="font-mono tabular-nums text-red-700">-{formatINRExact(wf.avgStore)}</dd>
              </div>
              <div className="pt-2.5 flex justify-between font-semibold text-base">
                <dt className="text-slate-900">Contribution Margin</dt>
                <dd className={`font-mono tabular-nums ${wf.finalCm >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                  {wf.finalCm >= 0 ? '+' : ''}
                  {formatINRExact(wf.finalCm)}
                </dd>
              </div>
            </dl>
          </div>
          <p className="mt-4 text-[11px] text-slate-500 leading-relaxed">
            Note: Per cost_sheet.json, net revenue is 22% of (GMV − discount) + delivery fee. Deducting refunds from GMV lowers night CM by ~₹2.84/order across all cities.
          </p>
        </div>
      </section>

      {/* 24-Hour CM Curve */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Contribution Margin by Hour of Day (IST)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Rider cost spikes from ₹34 (06–21) → ₹42 (22–23) → ₹58 (00–03), plus night fixed store overhead
            </p>
          </div>
          <div className="text-xs text-slate-500">No orders placed 04:00–05:59 IST</div>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.hourlyEconomics} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v}`} />
              <Tooltip
                contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                formatter={(v: any, name: any) => [formatINRExact(Number(v)), name]}
              />
              <ReferenceLine y={0} stroke="#475569" />
              <Bar dataKey="cmPerOrder" name="Post-Store CM / Order" radius={[3, 3, 0, 0]} maxBarSize={24}>
                {data.hourlyEconomics.map((h) => (
                  <Cell key={h.hour} fill={h.cmPerOrder >= 0 ? '#1e3a8a' : '#b91c1c'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* City Comparison + Promo Breakdown */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">City Night Economics &amp; Break-Even</h2>
          </div>
          <div className="overflow-x-auto clean-scroll">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <th className="text-left py-2.5 px-4">City</th>
                  <th className="text-right py-2.5 px-3">Orders</th>
                  <th className="text-right py-2.5 px-3">Ord/Store/Nt</th>
                  <th className="text-right py-2.5 px-3">Pre-Store</th>
                  <th className="text-right py-2.5 px-3">Store/Ord</th>
                  <th className="text-right py-2.5 px-3">CM (56n)</th>
                  <th className="text-right py-2.5 px-3">CM (57n)</th>
                  <th className="text-right py-2.5 px-4">CM (w/ Refund)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.cityEconomics.map((c) => (
                  <tr key={c.city} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{c.city}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatNum(c.nightOrders)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{c.ordersPerStoreNight.toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                      +{formatINRExact(c.preStoreCmPerOrder)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      -{formatINRExact(includeNov23 ? c.storeCostPerOrder57 : c.storeCostPerOrder56)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-medium tabular-nums text-red-700">
                      {formatINRExact(c.cmPerOrder56)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-700">
                      {formatINRExact(c.cmPerOrder57)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-red-700">
                      {formatINRExact(c.cmPerOrderWithRefund56)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Promo Code Impact</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <th className="text-left py-2.5 px-4">Band / Code</th>
                  <th className="text-right py-2.5 px-3">Orders</th>
                  <th className="text-right py-2.5 px-3">Avg Disc</th>
                  <th className="text-right py-2.5 px-4">Pre-Store</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.promoBreakdown.map((p) => (
                  <tr key={`${p.band}-${p.promoCode}`}>
                    <td className="py-2.5 px-4 font-medium text-slate-900 capitalize">
                      {p.band} · {p.promoCode}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatNum(p.orders)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">₹{p.avgDiscount.toFixed(2)}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                      +{formatINRExact(p.preStoreCmPerOrder)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Store-Level Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Store-Level Night Performance ({filteredStores.length} night-enabled stores)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            At ₹25 control fee (break-even ~37.1 orders/night), all 8 stores in Bengaluru &amp; Mumbai are profitable; all 8 in Gurugram &amp; Hyderabad are below break-even.
          </p>
        </div>
        <div className="overflow-x-auto clean-scroll">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                <th className="text-left py-2.5 px-4">Store ID</th>
                <th className="text-left py-2.5 px-3">City</th>
                <th className="text-right py-2.5 px-3">Night Orders</th>
                <th className="text-right py-2.5 px-3">Ord / Night</th>
                <th className="text-right py-2.5 px-3">Break-Even (₹25)</th>
                <th className="text-right py-2.5 px-3">Break-Even (Blended)</th>
                <th className="text-right py-2.5 px-3">On-Time %</th>
                <th className="text-right py-2.5 px-3">Pre-Store (₹25)</th>
                <th className="text-right py-2.5 px-4">CM / Ord (Current)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStores.map((st) => {
                const cm = includeNov23 ? st.cmPerOrder57 : st.cmPerOrder56;
                return (
                  <tr key={st.storeId} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono font-medium text-slate-900">{st.storeId}</td>
                    <td className="py-2.5 px-3 text-slate-700">{st.city}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatNum(st.nightOrders)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{st.ordersPerNight.toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {st.breakevenOrdersCtrl.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                      {st.breakevenOrdersBlended.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{st.onTimePct.toFixed(1)}%</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                      +{formatINRExact(st.controlPreCmPerOrder)}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono font-medium tabular-nums ${
                        cm >= 0 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {cm >= 0 ? '+' : ''}
                      {formatINRExact(cm)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
