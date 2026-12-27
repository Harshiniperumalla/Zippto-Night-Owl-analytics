import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AnalyticsPayload } from '../types';
import {
  aggregateCube,
  buildWeeklyTrend,
  countLaunchNightsForFilter,
  simulateScenario,
  formatINR,
} from './analytics';

const payloadPath = path.resolve(process.cwd(), 'data/processed/zippto_analytics.json');
const data: AnalyticsPayload = JSON.parse(fs.readFileSync(payloadPath, 'utf-8'));

test('since-launch totals reconcile exactly with summary facts', () => {
  const res = aggregateCube(
    data.cube,
    {
      city: 'ALL',
      hourBand: 'ALL',
      weekFilter: 'since_launch',
      expGroup: 'ALL',
      includeNov23: false,
    },
    data.repeatIndex
  );
  assert.equal(res.orders, 173726);
  assert.equal(res.nightOrders, 29343);
  assert.equal(res.dayOrders, 144383);
  assert.ok(Math.abs(res.nightSharePct - 16.89) < 0.01);
});

test('night contribution margin matches 56-night (-₹21.52) and 57-night (-₹22.78) values', () => {
  const n56 = aggregateCube(
    data.cube,
    {
      city: 'ALL',
      hourBand: 'night',
      weekFilter: 'since_launch',
      expGroup: 'ALL',
      includeNov23: false,
    },
    data.repeatIndex
  );
  assert.ok(Math.abs(n56.cmPerOrder - -21.52) < 0.02, `expected -21.52, got ${n56.cmPerOrder}`);
  assert.ok(Math.abs((n56.repeatRatePct ?? 0) - 85.72) < 0.05);

  const n57 = aggregateCube(
    data.cube,
    {
      city: 'ALL',
      hourBand: 'night',
      weekFilter: 'since_launch',
      expGroup: 'ALL',
      includeNov23: true,
    },
    data.repeatIndex
  );
  assert.ok(Math.abs(n57.cmPerOrder - -22.78) < 0.02, `expected -22.78, got ${n57.cmPerOrder}`);
});

test('city filtering isolates Bengaluru night orders accurately', () => {
  const blr = aggregateCube(
    data.cube,
    {
      city: 'Bengaluru',
      hourBand: 'night',
      weekFilter: 'since_launch',
      expGroup: 'ALL',
      includeNov23: false,
    },
    data.repeatIndex
  );
  assert.equal(blr.orders, 10070);
  assert.ok(Math.abs(blr.cmPerOrder - -1.77) < 0.05);
});

test('countLaunchNightsForFilter handles pre-launch, full, and single-week views', () => {
  assert.equal(countLaunchNightsForFilter('pre_launch', false), 0);
  assert.equal(countLaunchNightsForFilter('since_launch', false), 56);
  assert.equal(countLaunchNightsForFilter('since_launch', true), 57);
  assert.equal(countLaunchNightsForFilter('w10', false), 7);
  assert.equal(countLaunchNightsForFilter('w16', true), 8);
});

test('buildWeeklyTrend returns 16 sorted weeks with launch flag starting at week 9', () => {
  const trend = buildWeeklyTrend(data.cube, {
    city: 'ALL',
    hourBand: 'ALL',
    weekFilter: 'all_16',
    expGroup: 'ALL',
    includeNov23: false,
  });
  assert.equal(trend.length, 16);
  assert.equal(trend[0].week, 1);
  assert.equal(trend[7].isLaunch, false);
  assert.equal(trend[8].isLaunch, true);
  assert.equal(trend[15].week, 16);
});

test('CFO repricing + hub consolidation scenario flips Night Owl profitable', () => {
  const opt = simulateScenario(data.cityEconomics, {
    deliveryFee: 25,
    hubsPerLowVolCity: 2,
    promoCutPct: 0,
    demandDropPct: 0,
    includeNov23: false,
  });
  assert.ok(opt.totalCm > 200000, `expected positive profit, got ${opt.totalCm}`);
  assert.ok(opt.byCity.every((c) => c.profitable), 'all 4 cities should be profitable under plan');
});

test('formatINR renders Indian compact units cleanly', () => {
  assert.equal(formatINR(32123771, true), '₹3.21 Cr');
  assert.equal(formatINR(-631513, true), '-₹6.32 L');
});
