export type City = 'Bengaluru' | 'Mumbai' | 'Gurugram' | 'Hyderabad';
export type HourBand = 'night' | 'morning' | 'afternoon' | 'evening' | 'late_eve';
export type HourBandFilter = 'ALL' | 'night' | 'day' | HourBand;
export type ExpGroupFilter = 'ALL' | 'free_delivery' | 'control';
export type WeekRangeFilter = 'since_launch' | 'pre_launch' | 'all_16' | `w${number}`;

export interface DashboardFilters {
  city: 'ALL' | City;
  hourBand: HourBandFilter;
  weekFilter: WeekRangeFilter;
  expGroup: ExpGroupFilter;
  includeNov23: boolean; // 56 complete nights vs 57 sensitivity
}

export interface CubeCell {
  city: City;
  hourBand: HourBand;
  isNight: boolean;
  week: number;
  expGroup: 'free_delivery' | 'control' | 'unknown';
  orders: number;
  onTime: number;
  gmv: number;
  discount: number;
  deliveryFee: number;
  refundGmv: number;
  refundCount: number;
  riderCost: number;
  pkgCost: number;
  netRevenue: number;
  preStoreCm: number;
  totalDeliveredMin: number;
}

export interface CityEconomics {
  city: City;
  nightOrders: number;
  dayOrders: number;
  ordersPerStoreNight: number;
  nightGmv: number;
  nightRefunds: number;
  dayGmv: number;
  dayRefunds: number;
  totalNetGmv: number;
  aov: number;
  avgDiscount: number;
  avgDeliveryFee: number;
  netRevenuePerOrder: number;
  riderCostPerOrder: number;
  pkgCostPerOrder: number;
  preStoreCmPerOrder: number;
  storeCostPerOrder56: number;
  storeCostPerOrder57: number;
  cmPerOrder56: number;
  cmPerOrder57: number;
  cmPerOrderWithRefund56: number;
  totalCm56: number;
  totalCm57: number;
  controlPreCmPerOrder: number;
  repriceOnlyTotalCm56: number;
  repriceOnlyCmPerOrder: number;
  optimizedHubs: number;
  optimizedTotalCm56: number;
  optimizedCmPerOrder: number;
}

export interface HourlyEconomics {
  hour: number;
  label: string;
  isNight: boolean;
  orders: number;
  aov: number;
  avgDiscount: number;
  avgDeliveryFee: number;
  grossMarginPerOrder: number;
  netRevenuePerOrder: number;
  riderCostPerOrder: number;
  pkgCostPerOrder: number;
  storeCostPerOrder: number;
  preStoreCmPerOrder: number;
  cmPerOrder: number;
  onTimePct: number;
  refundRatePct: number;
}

export interface StoreMetric {
  storeId: string;
  city: City;
  nightOrders: number;
  ordersPerNight: number;
  gmv: number;
  aov: number;
  onTimePct: number;
  preStoreCmPerOrder: number;
  storeCostPerOrder56: number;
  cmPerOrder56: number;
  cmPerOrder57: number;
  totalCm56: number;
  controlPreCmPerOrder: number;
  freePreCmPerOrder: number;
  breakevenOrdersCtrl: number;
  breakevenOrdersBlended: number;
}

export interface ExperimentMetric {
  id: string;
  label: string;
  unit: string;
  format: 'decimal4' | 'decimal2' | 'pct' | 'inr';
  treatment: number;
  control: number;
  diff: number;
  liftPct: number;
  se: number;
  ciLow: number;
  ciHigh: number;
  z: number;
  p: number;
  significant: boolean;
}

export interface WeeklyNoveltyPoint {
  week: number;
  label: string;
  startDate: string;
  treatOrders: number;
  ctrlOrders: number;
  treatPerUser: number;
  ctrlPerUser: number;
  liftPct: number;
  liftCiLow: number;
  liftCiHigh: number;
  p: number;
  significant: boolean;
}

export interface Question12 {
  num: number;
  question: string;
  answer: string;
  detail: string;
  category: string;
  sql: string;
}

export interface DataQualityIssue {
  id: string;
  title: string;
  rowsAffected: number;
  pctOfRaw: number;
  severity: 'High' | 'Medium' | 'Low';
  beforeState: string;
  fixApplied: string;
  afterState: string;
}

export interface AnalyticsPayload {
  meta: {
    dataset: string;
    dateRangeStart: string;
    launchDate: string;
    dateRangeEnd: string;
    totalWeeks: number;
    launchNights: number;
    nightEnabledStores: number;
    totalStores: number;
    totalCustomers: number;
    totalRiders: number;
    costSheet: {
      gross_margin_on_goods: number;
      packaging_cost_per_order: number;
      night_store_cost_per_store_per_night_inr: number;
      notes: string;
    };
  };
  summary: {
    rawRows: number;
    cleanDeliveredAll: number;
    cleanDeliveredSinceLaunch: number;
    nightOrdersSinceLaunch: number;
    dayOrdersSinceLaunch: number;
    nightSharePct: number;
    nightAov: number;
    dayAov: number;
    nightOnTimePct: number;
    dayOnTimePct: number;
    nightRefundRatePct: number;
    dayRefundRatePct: number;
    nightRepeatRatePct: number;
    nightRepeatCustomers: number;
    nightUniqueCustomers: number;
    nightPreStoreCmPerOrder: number;
    nightCmPerOrder56: number;
    nightCmPerOrder57: number;
    nightTotalCm56: number;
    dayCmPerOrder: number;
    dayTotalCm: number;
    totalNightStoreCost56: number;
    totalNightStoreCost57: number;
    totalNetGmvSinceLaunch: number;
  };
  dataQuality: {
    waterfall: Array<{ stage: string; rows: number; delta: number; note: string }>;
    issues: DataQualityIssue[];
    cityVariants: Array<{ raw: string; normalized: string; count: number; wasDirty: boolean }>;
  };
  questions12: Question12[];
  cityEconomics: CityEconomics[];
  hourlyEconomics: HourlyEconomics[];
  storeMetrics: StoreMetric[];
  promoBreakdown: Array<{
    band: 'night' | 'day';
    promoCode: string;
    orders: number;
    aov: number;
    avgDiscount: number;
    preStoreCmPerOrder: number;
  }>;
  experiment: {
    randomization: {
      treatUsers: number;
      ctrlUsers: number;
      totalUsers: number;
      diff: number;
      treatSharePct: number;
      chiSquare: number;
      pValue: number;
      passed: boolean;
      preLaunchOrdersPerUser: ExperimentMetric;
      preLaunchGmvPerUser: ExperimentMetric;
      cityBalance: Array<{
        city: City;
        total: number;
        freeDelivery: number;
        control: number;
        freeDeliveryPct: number;
      }>;
    };
    metrics: ExperimentMetric[];
    weeklyNovelty: WeeklyNoveltyPoint[];
    byCity: Array<{
      city: City;
      treatUsers: number;
      ctrlUsers: number;
      treatment: number;
      control: number;
      diff: number;
      liftPct: number;
      ciLow: number;
      ciHigh: number;
      p: number;
      significant: boolean;
    }>;
    waivedFeeTotal: number;
    incrementalOrders: number;
    treatTotalNightOrders: number;
    ctrlTotalNightOrders: number;
  };
  bonus: {
    spillover: {
      observational: {
        nightUsersCount: number;
        nonNightUsersCount: number;
        nightUsersDayOrdersPerUser: number;
        nonNightUsersDayOrdersPerUser: number;
        nightUsersPreLaunchOrdersPerUser: number;
        nonNightUsersPreLaunchOrdersPerUser: number;
      };
      causalItt: Omit<ExperimentMetric, 'id' | 'label' | 'unit' | 'format'>;
    };
    dailyNightSeries: Array<{
      date: string;
      week: number;
      dow: string;
      orders: number;
      Bengaluru: number;
      Mumbai: number;
      Gurugram: number;
      Hyderabad: number;
    }>;
    forecastAll: {
      slopePerDay: number;
      slopePerWeek: number;
      rSquared: number;
      rmse: number;
      fitted: number[];
      forecast: Array<{
        date: string;
        week: number;
        dow: string;
        predicted: number;
        ciLow: number;
        ciHigh: number;
      }>;
    };
    forecastByCity: Record<
      City,
      {
        slopePerWeek: number;
        rSquared: number;
        avgNext4WeeksPerNight: number;
        totalNext4Weeks: number;
      }
    >;
  };
  cube: CubeCell[];
  repeatIndex: Record<string, [number, number]>;
}
