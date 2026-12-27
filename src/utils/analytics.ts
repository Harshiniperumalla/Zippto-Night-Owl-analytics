import type {
  AnalyticsPayload,
  City,
  CityEconomics,
  CubeCell,
  DashboardFilters,
  HourBandFilter,
} from '../types';

export const CITIES: City[] = ['Bengaluru', 'Mumbai', 'Gurugram', 'Hyderabad'];

export const HOUR_BAND_LABELS: Record<HourBandFilter, string> = {
  ALL: 'All Hours',
  night: 'Night (00–04)',
  day: 'Day (06–23)',
  morning: 'Morning (06–11)',
  afternoon: 'Afternoon (12–17)',
  evening: 'Evening (18–21)',
  late_eve: 'Late Eve (22–23)',
};

export interface AggregatedMetrics {
  orders: number;
  nightOrders: number;
  dayOrders: number;
  nightSharePct: number;
  gmv: number;
  netGmv: number;
  refundGmv: number;
  refundRatePct: number;
  discount: number;
  deliveryFee: number;
  netRevenue: number;
  riderCost: number;
  pkgCost: number;
  storeCost: number;
  preStoreCm: number;
  totalCm: number;
  aov: number;
  onTimePct: number;
  avgDeliveredMin: number;
  preStoreCmPerOrder: number;
  cmPerOrder: number;
  repeatRatePct: number | null;
  repeatUsers: number | null;
  uniqueUsers: number | null;
}

export function matchesWeek(week: number, filter: DashboardFilters['weekFilter']): boolean {
  if (filter === 'all_16') return true;
  if (filter === 'pre_launch') return week >= 1 && week <= 8;
  if (filter === 'since_launch') return week >= 9 && week <= 16;
  const parsed = Number(filter.slice(1));
  return Number.isFinite(parsed) && week === parsed;
}

export function countLaunchNightsForFilter(
  weekFilter: DashboardFilters['weekFilter'],
  includeNov23: boolean
): number {
  if (weekFilter === 'pre_launch') return 0;
  if (weekFilter === 'since_launch' || weekFilter === 'all_16') {
    return includeNov23 ? 57 : 56;
  }
  const w = Number(weekFilter.slice(1));
  if (w >= 9 && w <= 15) return 7;
  if (w === 16) return includeNov23 ? 8 : 7;
  return 0;
}

export function matchesHourBand(cell: CubeCell, filter: HourBandFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'night') return cell.isNight;
  if (filter === 'day') return !cell.isNight;
  return cell.hourBand === filter;
}

export function filterCube(cube: CubeCell[], filters: DashboardFilters): CubeCell[] {
  return cube.filter((cell) => {
    if (filters.city !== 'ALL' && cell.city !== filters.city) return false;
    if (!matchesHourBand(cell, filters.hourBand)) return false;
    if (!matchesWeek(cell.week, filters.weekFilter)) return false;
    if (filters.expGroup !== 'ALL' && cell.expGroup !== filters.expGroup) return false;
    return true;
  });
}

export function aggregateCube(
  cube: CubeCell[],
  filters: DashboardFilters,
  repeatIndex: Record<string, [number, number]>,
  nightStoreCostPerStoreNight = 2300
): AggregatedMetrics {
  const rows = filterCube(cube, filters);

  let orders = 0;
  let nightOrders = 0;
  let dayOrders = 0;
  let onTime = 0;
  let gmv = 0;
  let discount = 0;
  let deliveryFee = 0;
  let refundGmv = 0;
  let riderCost = 0;
  let pkgCost = 0;
  let netRevenue = 0;
  let preStoreCm = 0;
  let totalDeliveredMin = 0;

  for (const r of rows) {
    orders += r.orders;
    if (r.isNight) nightOrders += r.orders;
    else dayOrders += r.orders;
    onTime += r.onTime;
    gmv += r.gmv;
    discount += r.discount;
    deliveryFee += r.deliveryFee;
    refundGmv += r.refundGmv;
    riderCost += r.riderCost;
    pkgCost += r.pkgCost;
    netRevenue += r.netRevenue;
    preStoreCm += r.preStoreCm;
    totalDeliveredMin += r.totalDeliveredMin;
  }

  // Allocate fixed night store cost when viewing night orders (exact, not double-counted across exp groups)
  const appliesNightStoreCost =
    filters.hourBand === 'ALL' || filters.hourBand === 'night';
  const nights = countLaunchNightsForFilter(filters.weekFilter, filters.includeNov23);
  const storeCount = filters.city === 'ALL' ? 16 : 4;
  // When filtering to a single experiment arm (~50% of users), allocate half of fixed night store cost proportionally
  const expShare =
    filters.expGroup === 'ALL' ? 1.0 : filters.expGroup === 'free_delivery' ? 21098 / 42000 : 20902 / 42000;
  const storeCost =
    appliesNightStoreCost && nights > 0 && nightOrders > 0
      ? storeCount * nights * nightStoreCostPerStoreNight * expShare
      : 0;

  const totalCm = preStoreCm - storeCost;
  const netGmv = gmv - refundGmv;

  let repeatRatePct: number | null = null;
  let repeatUsers: number | null = null;
  let uniqueUsers: number | null = null;
  if (filters.weekFilter === 'since_launch') {
    const key = `${filters.city}|${filters.hourBand}|${filters.expGroup}`;
    const entry = repeatIndex[key];
    if (entry && entry[1] > 0) {
      repeatUsers = entry[0];
      uniqueUsers = entry[1];
      repeatRatePct = (entry[0] / entry[1]) * 100;
    }
  }

  return {
    orders,
    nightOrders,
    dayOrders,
    nightSharePct: orders > 0 ? (nightOrders / orders) * 100 : 0,
    gmv,
    netGmv,
    refundGmv,
    refundRatePct: gmv > 0 ? (refundGmv / gmv) * 100 : 0,
    discount,
    deliveryFee,
    netRevenue,
    riderCost,
    pkgCost,
    storeCost,
    preStoreCm,
    totalCm,
    aov: orders > 0 ? gmv / orders : 0,
    onTimePct: orders > 0 ? (onTime / orders) * 100 : 0,
    avgDeliveredMin: orders > 0 ? totalDeliveredMin / orders : 0,
    preStoreCmPerOrder: orders > 0 ? preStoreCm / orders : 0,
    cmPerOrder: orders > 0 ? totalCm / orders : 0,
    repeatRatePct,
    repeatUsers,
    uniqueUsers,
  };
}

export function buildWeeklyTrend(
  cube: CubeCell[],
  filters: DashboardFilters,
  nightStoreCostPerStoreNight = 2300
) {
  const map = new Map<
    number,
    {
      week: number;
      label: string;
      orders: number;
      nightOrders: number;
      dayOrders: number;
      gmv: number;
      preStoreCm: number;
      onTime: number;
    }
  >();

  const rows = cube.filter((c) => {
    if (filters.city !== 'ALL' && c.city !== filters.city) return false;
    if (!matchesHourBand(c, filters.hourBand)) return false;
    if (filters.expGroup !== 'ALL' && c.expGroup !== filters.expGroup) return false;
    return true;
  });

  for (const r of rows) {
    let cur = map.get(r.week);
    if (!cur) {
      cur = {
        week: r.week,
        label: `W${r.week}`,
        orders: 0,
        nightOrders: 0,
        dayOrders: 0,
        gmv: 0,
        preStoreCm: 0,
        onTime: 0,
      };
      map.set(r.week, cur);
    }
    cur.orders += r.orders;
    if (r.isNight) cur.nightOrders += r.orders;
    else cur.dayOrders += r.orders;
    cur.gmv += r.gmv;
    cur.preStoreCm += r.preStoreCm;
    cur.onTime += r.onTime;
  }

  const storeCount = filters.city === 'ALL' ? 16 : 4;
  const expShare =
    filters.expGroup === 'ALL' ? 1.0 : filters.expGroup === 'free_delivery' ? 21098 / 42000 : 20902 / 42000;
  const appliesNightStore = filters.hourBand === 'ALL' || filters.hourBand === 'night';

  return Array.from(map.values())
    .sort((a, b) => a.week - b.week)
    .map((w) => {
      const nights = w.week >= 9 ? (w.week === 16 && filters.includeNov23 ? 8 : 7) : 0;
      const storeCost =
        appliesNightStore && nights > 0 && w.nightOrders > 0
          ? storeCount * nights * nightStoreCostPerStoreNight * expShare
          : 0;
      const totalCm = w.preStoreCm - storeCost;
      return {
        ...w,
        isLaunch: w.week >= 9,
        totalCm,
        cmPerOrder: w.orders > 0 ? totalCm / w.orders : 0,
        onTimePct: w.orders > 0 ? (w.onTime / w.orders) * 100 : 0,
        aov: w.orders > 0 ? w.gmv / w.orders : 0,
      };
    });
}

export function simulateScenario(
  cityEconomics: CityEconomics[],
  params: {
    deliveryFee: number; // INR (0 to 40)
    hubsPerLowVolCity: number; // 1 to 4 for Gurugram & Hyderabad
    promoCutPct: number; // 0 to 100 (% reduction in NIGHT15 discounts)
    demandDropPct: number; // 0 to 25 (optional conservative elasticity)
    includeNov23: boolean;
  }
) {
  const nights = params.includeNov23 ? 57 : 56;
  const storeCostPerNight = 2300;
  const gmRate = 0.22;

  const byCity = cityEconomics.map((c) => {
    const activeHubs = c.city === 'Gurugram' || c.city === 'Hyderabad' ? params.hubsPerLowVolCity : 4;
    const adjOrders = c.nightOrders * (1 - params.demandDropPct / 100);
    // Current avg fee is blended ~₹11.58 (53.7% free delivery, 46.3% ₹25)
    const feeDelta = params.deliveryFee - c.avgDeliveryFee;
    const promoSavings = c.avgDiscount * (params.promoCutPct / 100) * gmRate;
    const newPreStoreCmPerOrder = c.preStoreCmPerOrder + feeDelta + promoSavings;
    const totalPreStoreCm = newPreStoreCmPerOrder * adjOrders;
    const totalStoreCost = activeHubs * nights * storeCostPerNight;
    const totalCm = totalPreStoreCm - totalStoreCost;
    const cmPerOrder = adjOrders > 0 ? totalCm / adjOrders : 0;
    const breakevenOrdersPerHubNight =
      newPreStoreCmPerOrder > 0 ? storeCostPerNight / newPreStoreCmPerOrder : Infinity;

    return {
      city: c.city,
      activeHubs,
      adjOrders: Math.round(adjOrders),
      preStoreCmPerOrder: newPreStoreCmPerOrder,
      totalStoreCost,
      totalCm,
      cmPerOrder,
      breakevenOrdersPerHubNight,
      actualOrdersPerHubNight: adjOrders / (activeHubs * nights),
      profitable: totalCm >= 0,
    };
  });

  const totalOrders = byCity.reduce((a, b) => a + b.adjOrders, 0);
  const totalCm = byCity.reduce((a, b) => a + b.totalCm, 0);
  const baselineCm = cityEconomics.reduce(
    (a, c) => a + (params.includeNov23 ? c.totalCm57 : c.totalCm56),
    0
  );

  return {
    byCity,
    totalOrders,
    totalCm,
    cmPerOrder: totalOrders > 0 ? totalCm / totalOrders : 0,
    deltaVsCurrent: totalCm - baselineCm,
  };
}

export function formatINR(value: number, compact = false): string {
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (compact) {
    if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
    if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
    if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}K`;
  }
  return `${sign}₹${abs.toLocaleString('en-IN', {
    minimumFractionDigits: abs < 1000 && !Number.isInteger(abs) ? 2 : 0,
    maximumFractionDigits: abs < 1000 ? 2 : 0,
  })}`;
}

export function formatINRExact(value: number): string {
  const sign = value < 0 ? '-' : '';
  return `${sign}₹${Math.abs(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatNum(value: number): string {
  return Math.round(value).toLocaleString('en-IN');
}

export function formatPValue(p: number): string {
  if (p < 0.0001) return '< 0.0001';
  return p.toFixed(4);
}

export function getCostWaterfall(data: AnalyticsPayload, city: 'ALL' | City, includeNov23: boolean) {
  const nights = includeNov23 ? 57 : 56;
  const rows =
    city === 'ALL'
      ? data.cityEconomics
      : data.cityEconomics.filter((c) => c.city === city);
  const totalOrders = rows.reduce((a, r) => a + r.nightOrders, 0);
  const avgAov = rows.reduce((a, r) => a + r.aov * r.nightOrders, 0) / totalOrders;
  const avgDisc = rows.reduce((a, r) => a + r.avgDiscount * r.nightOrders, 0) / totalOrders;
  const avgFee = rows.reduce((a, r) => a + r.avgDeliveryFee * r.nightOrders, 0) / totalOrders;
  const avgRider = rows.reduce((a, r) => a + r.riderCostPerOrder * r.nightOrders, 0) / totalOrders;
  const avgPkg = 7;
  const avgStore =
    ((city === 'ALL' ? 16 : 4) * nights * data.meta.costSheet.night_store_cost_per_store_per_night_inr) /
    totalOrders;
  const goodsMargin = 0.22 * (avgAov - avgDisc);
  const netRev = goodsMargin + avgFee;
  const preStore = netRev - avgRider - avgPkg;
  const finalCm = preStore - avgStore;

  return {
    totalOrders,
    avgAov,
    avgDisc,
    goodsMargin,
    avgFee,
    netRev,
    avgRider,
    avgPkg,
    preStore,
    avgStore,
    finalCm,
  };
}
