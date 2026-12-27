import { useState } from 'react';
import { Printer, Download, Copy, Check } from 'lucide-react';
import type { AnalyticsPayload } from '../types';
import { formatINR, formatINRExact, formatNum, simulateScenario } from '../utils/analytics';

interface CfoMemoViewProps {
  data: AnalyticsPayload;
}

export function CfoMemoView({ data }: CfoMemoViewProps) {
  const [deliveryFee, setDeliveryFee] = useState(25);
  const [hubsPerLowVolCity, setHubsPerLowVolCity] = useState(2);
  const [promoCutPct, setPromoCutPct] = useState(0);
  const [demandDropPct, setDemandDropPct] = useState(0);
  const [includeNov23, setIncludeNov23] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [copiedMemo, setCopiedMemo] = useState(false);

  const sim = simulateScenario(data.cityEconomics, {
    deliveryFee,
    hubsPerLowVolCity,
    promoCutPct,
    demandDropPct,
    includeNov23,
  });

  const baselineCm = data.cityEconomics.reduce(
    (a, c) => a + (includeNov23 ? c.totalCm57 : c.totalCm56),
    0
  );

  const showNotice = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4500);
  };

  const buildPrintableHtml = () => {
    const cityRows = sim.byCity
      .map(
        (c) => `<tr>
          <td>${c.city}</td>
          <td style="text-align:right">${c.activeHubs}</td>
          <td style="text-align:right">${c.actualOrdersPerHubNight.toFixed(1)}</td>
          <td style="text-align:right">${Number.isFinite(c.breakevenOrdersPerHubNight) ? c.breakevenOrdersPerHubNight.toFixed(1) : '∞'}</td>
          <td style="text-align:right;color:${c.profitable ? '#15803d' : '#b91c1c'};font-weight:600">${c.cmPerOrder >= 0 ? '+' : ''}${formatINRExact(c.cmPerOrder)}</td>
          <td style="text-align:right;color:${c.profitable ? '#15803d' : '#b91c1c'};font-weight:600">${c.totalCm >= 0 ? '+' : ''}${formatINR(c.totalCm, true)}</td>
        </tr>`
      )
      .join('');

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Zippto Night Owl — CFO Memo</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; max-width: 820px; margin: 32px auto; padding: 0 24px; line-height: 1.5; }
    h1 { font-size: 22px; margin: 4px 0 8px; }
    h2 { font-size: 14px; margin: 22px 0 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    .meta { font-size: 12px; color: #64748b; }
    .box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 14px 16px; margin-top: 14px; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 8px; }
    .card { border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; font-size: 12px; }
    .kpi { font-size: 18px; font-weight: 700; font-family: ui-monospace, monospace; margin: 4px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
    th, td { border: 1px solid #e2e8f0; padding: 7px 10px; text-align: left; }
    th { background: #f1f5f9; }
    .print-bar { margin-bottom: 16px; }
    @media print { .print-bar { display: none; } body { margin: 16px auto; } }
  </style>
</head>
<body>
  <div class="print-bar"><button onclick="window.print()">Print / Save as PDF</button></div>
  <div class="meta">Internal Memorandum · Decision Request · M6</div>
  <h1>Zippto Night Owl: Keep Operating, Re-price &amp; Consolidate</h1>
  <div class="meta">To: Chief Financial Officer · From: Data Analytics Team · Period: Sep 28 – Nov 22, 2026 (56 Nights)</div>

  <div class="box">
    <strong>Recommended Decision:</strong> Do not shut down Night Owl. Immediately end the ₹0 free-delivery waiver (restore the ₹25 night fee), and consolidate Gurugram and Hyderabad from 4 night-enabled stores to 2 night hubs each. This flips 8-week night contribution margin from <strong style="color:#b91c1c">${formatINR(data.summary.nightTotalCm56, true)}</strong> (₹${data.summary.nightCmPerOrder56.toFixed(2)}/order) to <strong style="color:#15803d">+${formatINR(sim.totalCm, true)}</strong> (+₹${sim.cmPerOrder.toFixed(2)}/order) — a <strong>+${formatINR(sim.deltaVsCurrent, true)} swing</strong>.
  </div>

  <h2>Three Pieces of Evidence</h2>
  <div class="grid">
    <div class="card"><div>01. Unit Economics</div><div class="kpi">+₹${data.summary.nightPreStoreCmPerOrder.toFixed(2)}/ord</div>Pre-store CM is positive (+₹61.99 at ₹25 fee; +₹37.26 free). Losses come from ₹2,300/store-night fixed cost spread across low-density hubs in Gurugram (23.4/night) &amp; Hyderabad (22.6/night).</div>
    <div class="card"><div>02. Experiment Readout</div><div class="kpi" style="color:#b91c1c">+36.6% → 0.0%</div>Pooled +14.85% lift decayed completely by Week 16 (p = 0.99). Waiver cost ₹3.94 L in foregone fees and cut pre-store CM/user by ₹12.48 (-31.0%).</div>
    <div class="card"><div>03. Day Spillover</div><div class="kpi">+0.95% (n.s.)</div>Free-delivery users placed 3.454 day orders/user vs 3.421 control (p = 0.275). Night must stand on its own P&amp;L.</div>
  </div>

  <h2>Projected Turnaround by City (Fee ₹${deliveryFee}, ${hubsPerLowVolCity} Hubs in GUR/HYD, Promo Cut ${promoCutPct}%, Stress -${demandDropPct}%)</h2>
  <table>
    <thead><tr><th>City</th><th style="text-align:right">Hubs</th><th style="text-align:right">Ord/Hub/Night</th><th style="text-align:right">Break-Even</th><th style="text-align:right">CM/Order</th><th style="text-align:right">8-Week CM</th></tr></thead>
    <tbody>${cityRows}</tbody>
  </table>

  <h2>Key Risks &amp; Mitigations</h2>
  <table>
    <thead><tr><th>Risk</th><th>Exposure</th><th>Mitigation</th></tr></thead>
    <tbody>
      <tr><td>SLA slippage after consolidation</td><td>Longer rider radii in GUR &amp; HYD could erode 80.3% on-time rate.</td><td>Close overlapping stores only; add 1–2 night riders at remaining hubs; cap radius at 3 km.</td></tr>
      <tr><td>Order drop from removing ₹0 fee</td><td>Price-sensitive repeat buyers may churn or shift to daytime.</td><td>Keep 10% holdback monitor; even a 10% drop remains profitable.</td></tr>
      <tr><td>Elevated night refund rate</td><td>Night refunds are 2.72% vs 1.81% day (1.5× higher).</td><td>Audit night picking accuracy and set ₹500 minimum basket on NIGHT15.</td></tr>
    </tbody>
  </table>
</body>
</html>`;
  };

  const handleDownloadMemo = () => {
    const html = buildPrintableHtml();
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Zippto_Night_Owl_CFO_Memo.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showNotice('Downloaded Zippto_Night_Owl_CFO_Memo.html — open it in any browser to Print / Save as PDF.');
  };

  const handlePrint = () => {
    let inIframe = false;
    try {
      inIframe = window.self !== window.top;
    } catch {
      inIframe = true;
    }

    if (inIframe) {
      handleDownloadMemo();
      return;
    }

    try {
      window.print();
      showNotice('Print dialog opened. If blocked by your browser, use Download Memo.');
    } catch {
      handleDownloadMemo();
    }
  };

  const handleCopyMemo = async () => {
    const text = `ZIPPTO NIGHT OWL — CFO MEMORANDUM
Decision: Do not shut down Night Owl. End the ₹0 free-delivery waiver (restore ₹25 night fee), and consolidate Gurugram & Hyderabad from 4 to 2 night hubs each.
Impact: Flips 8-week CM from ${formatINR(data.summary.nightTotalCm56, true)} (₹${data.summary.nightCmPerOrder56.toFixed(2)}/order) to +${formatINR(sim.totalCm, true)} (+₹${sim.cmPerOrder.toFixed(2)}/order), a +${formatINR(sim.deltaVsCurrent, true)} swing.

Evidence:
1. Unit Economics: Pre-store CM is +₹${data.summary.nightPreStoreCmPerOrder.toFixed(2)}/order (+₹61.99 at ₹25 fee; +₹37.26 when free). Losses come from ₹2,300/store-night fixed cost in Gurugram (23.4/night) & Hyderabad (22.6/night).
2. Experiment: Pooled +14.85% lift decayed from +36.6% (W9) to 0.0% (W16). Waiver cost ₹3.94 L and cut pre-store CM/user by ₹12.48 (-31.0%).
3. Day Spillover: +0.95% ITT (p = 0.275, not significant). Night must stand on its own P&L.`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMemo(true);
      setTimeout(() => setCopiedMemo(false), 2000);
    } catch {
      showNotice('Clipboard blocked — use Download Memo instead.');
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* 1-Page Executive CFO Memo */}
      <article className="bg-white border border-slate-200 rounded-lg p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <div className="text-xs font-medium text-slate-500">
              Internal Memorandum · Decision Request · M6
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
              Zippto Night Owl: Keep Operating, Re-price &amp; Consolidate
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
              <span>To: Chief Financial Officer</span>
              <span aria-hidden="true">·</span>
              <span>From: Data Analytics Team</span>
              <span aria-hidden="true">·</span>
              <span>Period: Sep 28 – Nov 22, 2026 (8 Weeks / 56 Nights)</span>
            </div>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Memo
            </button>
            <button
              type="button"
              onClick={handleDownloadMemo}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download HTML
            </button>
            <button
              type="button"
              onClick={handleCopyMemo}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedMemo ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Summary
                </>
              )}
            </button>
          </div>
        </div>
        {actionNotice && (
          <div className="no-print px-4 py-2.5 rounded-md bg-indigo-50 border border-indigo-200 text-xs text-indigo-900">
            {actionNotice}
          </div>
        )}

        {/* Decision */}
        <section className="bg-slate-50 border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-semibold text-indigo-900 mb-1">Recommended Decision</div>
          <p className="text-base font-medium text-slate-900 leading-snug">
            Do not shut down Night Owl. Immediately end the ₹0 free-delivery waiver (restore the ₹25 night fee), and consolidate Gurugram and Hyderabad from 4 night-enabled stores to 2 night hubs each.
          </p>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            This plan turns Night Owl from an 8-week loss of{' '}
            <span className="font-mono font-medium text-red-700 whitespace-nowrap">
              {formatINR(data.summary.nightTotalCm56, true)}
            </span>{' '}
            (₹{data.summary.nightCmPerOrder56.toFixed(2)}/order) into a projected{' '}
            <span className="font-mono font-medium text-emerald-700 whitespace-nowrap">
              +{formatINR(sim.totalCm, true)}
            </span>{' '}
            contribution profit (+₹{sim.cmPerOrder.toFixed(2)}/order) — a{' '}
            <span className="font-mono font-medium text-slate-900 whitespace-nowrap">
              +{formatINR(sim.deltaVsCurrent, true)} swing
            </span>{' '}
            — across all four cities while preserving 10-minute SLA reliability ({data.summary.nightOnTimePct}% on-time at night vs {data.summary.dayOnTimePct}% during the day).
          </p>
        </section>

        {/* 3 Pieces of Evidence */}
        <section>
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Three Pieces of Evidence</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="border border-slate-200 rounded-lg p-4">
              <div className="text-xs font-medium text-slate-500">01. Unit Economics</div>
              <div className="mt-1 text-xl font-semibold text-slate-900 font-mono tabular-nums">
                +₹{data.summary.nightPreStoreCmPerOrder.toFixed(2)} / order
              </div>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                Every night order earns positive pre-store contribution (+₹61.99 at the ₹25 fee; +₹37.26 when free). Losses come purely from ₹2,300/store-night fixed overhead spread too thinly in Gurugram (23.4 orders/night) and Hyderabad (22.6 orders/night).
              </p>
            </div>

            <div className="border border-slate-200 rounded-lg p-4">
              <div className="text-xs font-medium text-slate-500">02. Free-Delivery Experiment</div>
              <div className="mt-1 text-xl font-semibold text-red-700 font-mono tabular-nums">
                +36.6% → 0.0%
              </div>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                Pooled lift of +14.85% hides a sharp novelty decay: lift vanished by Week 16 (p = 0.99). The waiver cost ₹3.94 L in foregone fees and cut pre-store CM per assigned user by ₹12.48 (-31.0%, p &lt; 0.0001).
              </p>
            </div>

            <div className="border border-slate-200 rounded-lg p-4">
              <div className="text-xs font-medium text-slate-500">03. Day Habit Spillover</div>
              <div className="mt-1 text-xl font-semibold text-slate-900 font-mono tabular-nums">
                +0.95% (n.s.)
              </div>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                Growth's habit hypothesis is not yet proven causally. Free-delivery users placed 3.454 day orders/user vs 3.421 in control (95% CI [-0.026, +0.091], p = 0.275). Night must stand on its own P&amp;L.
              </p>
            </div>
          </div>
        </section>

        {/* Risks & Mitigations */}
        <section>
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Key Risks &amp; Mitigations</h2>
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <th className="text-left py-2.5 px-4">Risk</th>
                  <th className="text-left py-2.5 px-4">Exposure</th>
                  <th className="text-left py-2.5 px-4">Mitigation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr>
                  <td className="py-2.5 px-4 font-medium text-slate-900">SLA slippage after hub consolidation</td>
                  <td className="py-2.5 px-4">Longer rider radii in Gurugram &amp; Hyderabad could erode night's 80.3% on-time rate.</td>
                  <td className="py-2.5 px-4">Close only overlapping stores; retain 1–2 extra night riders at remaining hubs; cap radius at 3 km.</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-slate-900">Order drop from removing ₹0 fee</td>
                  <td className="py-2.5 px-4">High-frequency users may churn or shift orders back to daytime if sensitive to ₹25.</td>
                  <td className="py-2.5 px-4">Step down gradually or test ₹25 on a 10% holdback cohort. Even a 10% volume drop stays net-positive (use simulator below).</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-medium text-slate-900">Elevated night refund rate</td>
                  <td className="py-2.5 px-4">Night refund rate is 2.72% vs 1.81% day (1.5× higher), costing ₹3.79 L in 8 weeks.</td>
                  <td className="py-2.5 px-4">Audit night picking/cold-chain accuracy and restrict NIGHT15 to baskets ≥ ₹500 to lift AOV above ₹475.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Action Plan Timeline */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-200 text-xs text-slate-600">
          <div>
            <div className="font-semibold text-slate-900">Week 1–2 (Immediate)</div>
            <p className="mt-1">End ₹0 free-delivery waiver across all 4 cities; restore ₹25 fee (keep 10% control monitor).</p>
          </div>
          <div>
            <div className="font-semibold text-slate-900">Week 3–4 (Operations)</div>
            <p className="mt-1">Consolidate Gurugram &amp; Hyderabad from 4 to 2 night hubs each; rebalance night riders.</p>
          </div>
          <div>
            <div className="font-semibold text-slate-900">Week 5–8 (Optimization)</div>
            <p className="mt-1">Set NIGHT15 minimum basket ₹500; audit top SKU refund causes during 00:00–04:00 IST.</p>
          </div>
        </section>
      </article>

      {/* Interactive Repricing & Consolidation Simulator */}
      <section className="no-print bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Interactive Turnaround Simulator</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Stress-test the CFO decision against fee elasticity, hub count, and promo cuts (8-week window)
            </p>
          </div>
          <button
            onClick={() => {
              setDeliveryFee(25);
              setHubsPerLowVolCity(2);
              setPromoCutPct(0);
              setDemandDropPct(0);
              setIncludeNov23(false);
            }}
            className="text-xs font-medium text-indigo-900 hover:underline self-start sm:self-auto cursor-pointer"
          >
            Reset to CFO plan
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <label htmlFor="sim-fee" className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
              <span>Night Delivery Fee</span>
              <span className="font-mono">₹{deliveryFee}</span>
            </label>
            <input
              id="sim-fee"
              type="range"
              min={0}
              max={40}
              step={5}
              value={deliveryFee}
              onChange={(e) => setDeliveryFee(Number(e.target.value))}
              className="w-full accent-indigo-900"
            />
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>₹0 (Free)</span>
              <span>₹25 (Ctrl)</span>
              <span>₹40</span>
            </div>
          </div>

          <div>
            <label htmlFor="sim-hubs" className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
              <span>GUR &amp; HYD Night Hubs</span>
              <span className="font-mono">{hubsPerLowVolCity} each</span>
            </label>
            <input
              id="sim-hubs"
              type="range"
              min={1}
              max={4}
              step={1}
              value={hubsPerLowVolCity}
              onChange={(e) => setHubsPerLowVolCity(Number(e.target.value))}
              className="w-full accent-indigo-900"
            />
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>1 hub</span>
              <span>2 hubs</span>
              <span>4 (now)</span>
            </div>
          </div>

          <div>
            <label htmlFor="sim-promo" className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
              <span>NIGHT15 Promo Cut</span>
              <span className="font-mono">{promoCutPct}%</span>
            </label>
            <input
              id="sim-promo"
              type="range"
              min={0}
              max={100}
              step={25}
              value={promoCutPct}
              onChange={(e) => setPromoCutPct(Number(e.target.value))}
              className="w-full accent-indigo-900"
            />
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Keep</span>
              <span>50%</span>
              <span>Remove</span>
            </div>
          </div>

          <div>
            <label htmlFor="sim-drop" className="flex justify-between text-xs font-medium text-slate-700 mb-1.5">
              <span>Order Drop Stress Test</span>
              <span className="font-mono">-{demandDropPct}%</span>
            </label>
            <input
              id="sim-drop"
              type="range"
              min={0}
              max={25}
              step={5}
              value={demandDropPct}
              onChange={(e) => setDemandDropPct(Number(e.target.value))}
              className="w-full accent-indigo-900"
            />
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>0%</span>
              <span>-15%</span>
              <span>-25%</span>
            </div>
          </div>
        </div>

        {/* Result Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
          <div>
            <div className="text-xs text-slate-500">Current 8-Week Night CM</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-red-700">
              {formatINR(baselineCm, true)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Projected 8-Week Night CM</div>
            <div
              className={`text-xl font-semibold font-mono tabular-nums ${
                sim.totalCm >= 0 ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {sim.totalCm >= 0 ? '+' : ''}
              {formatINR(sim.totalCm, true)}
            </div>
            <div className="text-xs text-slate-500 font-mono tabular-nums">
              {sim.cmPerOrder >= 0 ? '+' : ''}
              {formatINRExact(sim.cmPerOrder)} / order
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Impact vs Status Quo</div>
            <div
              className={`text-xl font-semibold font-mono tabular-nums ${
                sim.deltaVsCurrent >= 0 ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {sim.deltaVsCurrent >= 0 ? '+' : ''}
              {formatINR(sim.deltaVsCurrent, true)}
            </div>
            <div className="text-xs text-slate-500 tabular-nums">
              Across {formatNum(sim.totalOrders)} projected night orders
            </div>
          </div>
        </div>

        {/* City breakdown */}
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                <th className="text-left py-2 px-4">City</th>
                <th className="text-right py-2 px-3">Hubs</th>
                <th className="text-right py-2 px-3">Orders / Hub / Night</th>
                <th className="text-right py-2 px-3">Break-Even / Hub / Night</th>
                <th className="text-right py-2 px-3">CM / Order</th>
                <th className="text-right py-2 px-4">8-Week CM</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sim.byCity.map((c) => (
                <tr key={c.city}>
                  <td className="py-2.5 px-4 font-medium text-slate-900">{c.city}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{c.activeHubs}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                    {c.actualOrdersPerHubNight.toFixed(1)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                    {Number.isFinite(c.breakevenOrdersPerHubNight)
                      ? c.breakevenOrdersPerHubNight.toFixed(1)
                      : '∞'}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono font-medium tabular-nums ${
                      c.profitable ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {c.cmPerOrder >= 0 ? '+' : ''}
                    {formatINRExact(c.cmPerOrder)}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono font-medium tabular-nums ${
                      c.profitable ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {c.totalCm >= 0 ? '+' : ''}
                    {formatINR(c.totalCm, true)}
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
