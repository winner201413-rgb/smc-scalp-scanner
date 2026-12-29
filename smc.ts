import type { Candle } from './binance';

export type Direction = 'bull' | 'bear' | 'range';

export type ChartTF = '1m' | '5m' | '15m' | '1h' | '4h';

export type DeltaTF = '1m' | '5m';

export interface SwingPoint {
  index: number;
  price: number;
  type: 'high' | 'low';
  time: number;
}

export interface KeyLevel {
  price: number;
  type: 'support' | 'resistance';
  tf: ChartTF;
  source: 'swing';
  strength: number;
  time: number;
}

export interface TrendInfo {
  bias: Direction;
  slope: number;
  startPrice: number;
  endPrice: number;
  startIdx: number;
  endIdx: number;
}

export interface OrderBlock {
  high: number;
  low: number;
  open: number;
  close: number;
  direction: 'bull' | 'bear';
  tf: ChartTF;
  index: number;
  time: number;
  active: boolean;
  mitigationIndex: number | null;
}

export interface FairValueGap {
  high: number;
  low: number;
  direction: 'bull' | 'bear';
  tf: ChartTF;
  index: number;
  time: number;
  active: boolean;
  mitigated: boolean;
  inverted: boolean; // iFVG: broken FVG whose role is now inverted
}

export type ZoneKind = 'fvg' | 'ifvg' | 'ob' | 'support' | 'resistance' | 'trendline';

// A tradable zone: price must be INSIDE it (or at its edge) for a signal
export interface SMCZone {
  kind: ZoneKind;
  direction: 'bull' | 'bear';
  high: number;
  low: number;
  tf: ChartTF;
  time: number;
  label: string;
}

export interface VolumeDeltaBar {
  delta: number;
  buy: number;
  sell: number;
  total: number;
  bullish: boolean;
  tf: DeltaTF;
}

export interface DeltaSummary {
  tf: DeltaTF;
  current: number;
  previous: number;
  avgRecent: number;
  buyCurrent: number;
  sellCurrent: number;
  totalCurrent: number;
  rising: 'long' | 'short' | 'none';
  direction: 'comprador' | 'vendedor' | 'neutro';
}

export interface ConfluenceMatch {
  ob?: OrderBlock;
  fvg?: FairValueGap;
  zone?: SMCZone;
  keyLevel?: KeyLevel;
  trend?: TrendInfo;
  tf: ChartTF;
  distancePct: number;
  inside: boolean;
}

export interface Signal {
  active: boolean;
  direction: 'long' | 'short';
  entry: number;
  stop: number;
  takeProfit: number;
  rr: number;
  confluence: ConfluenceMatch | null;
  missing: string[];
  reason: string;
  weakPoint: number | null;
  weakPointType: 'low' | 'high' | null;
  weakPointTf: string | null;
  tpReason: string;
  isCounterTrend: boolean;
  macroAligned: boolean;
}

const NEUTRAL_SIGNAL: Signal = {
  active: false,
  direction: 'long',
  entry: 0,
  stop: 0,
  takeProfit: 0,
  rr: 0,
  confluence: null,
  missing: ['Inicializando análisis…'],
  reason: 'Esperando datos suficientes para evaluar la confluencia.',
  weakPoint: null,
  weakPointType: null,
  weakPointTf: null,
  tpReason: '',
  isCounterTrend: false,
  macroAligned: false,
};

export interface AnalysisResult {
  price: number;
  fetchedAt: number;
  keyLevels: KeyLevel[];
  trends: Record<ChartTF, TrendInfo>;
  macroBias: Direction;
  orderBlocks: OrderBlock[];
  fvgs: FairValueGap[];
  zones: SMCZone[];
  highConfluence: (OrderBlock | FairValueGap)[];
  confluenceMatches: ConfluenceMatch[];
  delta: VolumeDeltaBar[];
  deltaSummary: { m1: DeltaSummary | null; m5: DeltaSummary | null };
  deltaRisingBull: boolean;
  deltaRisingBear: boolean;
  inConfluence: ConfluenceMatch | null;
  signal: Signal;
}

export interface AnalysisOptions {
  tolerancePct: number;
  swingLookback: number;
  obMinDisplacement: number;
  fvgMinSizePct: number;
}

const DEFAULT_OPTS: AnalysisOptions = {
  tolerancePct: 0.35,
  swingLookback: 3,
  obMinDisplacement: 1.6,
  fvgMinSizePct: 0.04,
};

// ---- Rule constants (rule 5: symmetric LONG/SHORT, single R:R) ----
const MIN_RR = 1.2; // single minimum R:R for ALL signals
const STOP_DIST_MIN_PCT = 0.12;
const STOP_DIST_MAX_PCT = 1.25;
const ZONE_EDGE_PCT = 0.35;
const EXHAUSTION_PCT = 0.85; // anti-exhaustion: price too far above/below the zone
const DOMINANCE_MIN = 0.58; // min taker dominance
const ACCEL_MIN = 1.15; // acceleration vs 8-candle lookback
const DELTA_LOOKBACK = 8;
const BODY_MIN_RATIO = 0.35; // candle body >= 35% of range (anti-wick sweep)
const OPPOSITE_WICK_MAX = 0.55; // opposite wick < 55%

const near = (a: number, b: number, tolPct: number) => {
  const mid = (a + b) / 2;
  if (mid === 0) return false;
  return Math.abs(a - b) / mid * 100 <= tolPct;
};

export function findSwings(candles: Candle[], lookback = 3): SwingPoint[] {
  const swings: SwingPoint[] = [];
  for (let i = lookback; i < candles.length - lookback; i++) {
    let isHigh = true;
    let isLow = true;
    for (let j = 1; j <= lookback; j++) {
      // Ties with the LEFT neighbor keep the swing; ties with the RIGHT neighbor discard it
      // so double tops/bottoms (equal highs/lows) still register exactly one swing
      if (candles[i].high < candles[i - j].high || candles[i].high <= candles[i + j].high) isHigh = false;
      if (candles[i].low > candles[i - j].low || candles[i].low >= candles[i + j].low) isLow = false;
    }
    if (isHigh) swings.push({ index: i, price: candles[i].high, type: 'high', time: candles[i].openTime });
    if (isLow) swings.push({ index: i, price: candles[i].low, type: 'low', time: candles[i].openTime });
  }
  return swings;
}

export function computeKeyLevels(candles: Candle[], tf: ChartTF, lookback = 3): KeyLevel[] {
  const swings = findSwings(candles, lookback);
  const levels: KeyLevel[] = [];
  const clusters: { price: number; type: 'support' | 'resistance'; count: number; time: number }[] = [];
  const touchTol = 0.12;
  for (const s of swings) {
    const type = s.type === 'high' ? 'resistance' : 'support';
    let found = clusters.find(
      (c) => c.type === type && near(c.price, s.price, touchTol),
    );
    if (!found) {
      found = { price: s.price, type, count: 0, time: s.time };
      clusters.push(found);
    }
    found.count += 1;
    found.price = (found.price + s.price) / 2;
    if (s.time > found.time) found.time = s.time;
  }
  for (const c of clusters) {
    levels.push({ price: c.price, type: c.type, tf, source: 'swing', strength: c.count, time: c.time });
  }
  levels.sort((a, b) => b.strength - a.strength);
  return levels.slice(0, 6);
}

export function computeTrend(candles: Candle[]): TrendInfo {
  if (candles.length < 20) {
    return { bias: 'range', slope: 0, startPrice: 0, endPrice: 0, startIdx: 0, endIdx: 0 };
  }
  const n = candles.length;
  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
  for (let i = 0; i < n; i++) {
    const x = i;
    const y = candles[i].close;
    sumX += x; sumY += y; sumXY += x * y; sumX2 += x * x;
  }
  const denom = n * sumX2 - sumX * sumX || 1;
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  const startPrice = intercept;
  const endPrice = slope * (n - 1) + intercept;
  const priceRange = candles.reduce((mx, c) => Math.max(mx, c.high), 0) - candles.reduce((mn, c) => Math.min(mn, c.low), Infinity);
  const drift = endPrice - startPrice;
  let bias: Direction = 'range';
  if (Math.abs(drift) > priceRange * 0.06) {
    bias = drift > 0 ? 'bull' : 'bear';
  }
  return { bias, slope, startPrice, endPrice, startIdx: 0, endIdx: n - 1 };
}

function displacement(c: Candle, prev: Candle[]): number {
  if (prev.length === 0) return 0;
  const avgBody = prev.reduce((s, p) => s + Math.abs(p.close - p.open), 0) / prev.length || 1;
  return Math.abs(c.close - c.open) / avgBody;
}

export function findOrderBlocks(candles: Candle[], tf: ChartTF, opts = DEFAULT_OPTS): OrderBlock[] {
  const obs: OrderBlock[] = [];
  for (let i = 5; i < candles.length - 1; i++) {
    const c = candles[i];
    const dir: 'bull' | 'bear' = c.close > c.open ? 'bull' : 'bear';
    const disp = displacement(c, candles.slice(Math.max(0, i - 10), i));
    if (disp < opts.obMinDisplacement) continue;
    let obIdx = -1;
    for (let j = i - 1; j >= Math.max(0, i - 6); j--) {
      const p = candles[j];
      const pDir: 'bull' | 'bear' = p.close > p.open ? 'bull' : 'bear';
      if (pDir !== dir) {
        obIdx = j;
        break;
      }
    }
    if (obIdx < 0) continue;
    const ob = candles[obIdx];
    let mitigationIndex: number | null = null;
    for (let k = i + 1; k < candles.length; k++) {
      if (dir === 'bull' && candles[k].low <= ob.high) {
        mitigationIndex = k;
        break;
      }
      if (dir === 'bear' && candles[k].high >= ob.low) {
        mitigationIndex = k;
        break;
      }
    }
    const active = mitigationIndex === null;
    obs.push({
      high: ob.high,
      low: ob.low,
      open: ob.open,
      close: ob.close,
      direction: dir,
      tf,
      index: obIdx,
      time: ob.openTime,
      active,
      mitigationIndex,
    });
  }
  const active = obs.filter((o) => o.active);
  const seen: OrderBlock[] = [];
  for (const o of active.reverse()) {
    if (!seen.some((s) => near(s.high, o.high, 0.15) && s.direction === o.direction)) {
      seen.push(o);
    }
  }
  return seen.slice(0, 6);
}

export function findFVGs(candles: Candle[], tf: ChartTF, opts = DEFAULT_OPTS): FairValueGap[] {
  const fvgs: FairValueGap[] = [];
  for (let i = 2; i < candles.length; i++) {
    const a = candles[i - 2];
    const b = candles[i - 1];
    const c = candles[i];
    if (c.low > a.high) {
      const sizePct = (c.low - a.high) / a.high * 100;
      if (sizePct >= opts.fvgMinSizePct) {
        let mitigated = false;
        let inverted = false;
        for (let k = i + 1; k < candles.length; k++) {
          if (candles[k].low <= c.low) {
            mitigated = true;
            // iFVG: fully broken with an opposite close → role inverts
            if (candles[k].close < candles[k].open) inverted = true;
            break;
          }
        }
        fvgs.push({ high: c.low, low: a.high, direction: 'bull', tf, index: i, time: b.openTime, active: !mitigated, mitigated, inverted });
      }
    }
    if (c.high < a.low) {
      const sizePct = (a.low - c.high) / a.low * 100;
      if (sizePct >= opts.fvgMinSizePct) {
        let mitigated = false;
        let inverted = false;
        for (let k = i + 1; k < candles.length; k++) {
          if (candles[k].high >= c.high) {
            mitigated = true;
            // iFVG: fully broken with an opposite close → role inverts
            if (candles[k].close > candles[k].open) inverted = true;
            break;
          }
        }
        fvgs.push({ high: a.low, low: c.high, direction: 'bear', tf, index: i, time: b.openTime, active: !mitigated, mitigated, inverted });
      }
    }
  }
  return fvgs.filter((f) => f.active || f.inverted).slice(-8);
}

export function computeVolumeDelta(candles: Candle[], tf: DeltaTF): VolumeDeltaBar[] {
  return candles.map((c) => {
    const buy = c.takerBuyVolume;
    const sell = c.takerSellVolume;
    return { delta: buy - sell, buy, sell, total: c.volume, bullish: buy >= sell, tf };
  });
}

function nearTrendLine(price: number, trend: TrendInfo, tolPct: number): boolean {
  return near(price, trend.endPrice, tolPct * 1.5);
}

const CONFLUENCE_TREND_TFS: ChartTF[] = ['4h', '1h'];

function withinPct(price: number, target: number, pct: number): boolean {
  if (price === 0) return false;
  return Math.abs(price - target) / price * 100 <= pct;
}

// Build the tradable zone list: FVG, iFVG, OB, support/resistance, trendlines
function buildZones(
  price: number,
  obs: OrderBlock[],
  fvgs: FairValueGap[],
  keyLevels: KeyLevel[],
  trends: Record<ChartTF, TrendInfo>,
): SMCZone[] {
  const zones: SMCZone[] = [];
  for (const ob of obs) {
    zones.push({
      kind: 'ob',
      direction: ob.direction,
      high: ob.high,
      low: ob.low,
      tf: ob.tf,
      time: ob.time,
      label: `OB ${ob.direction === 'bull' ? 'alcista' : 'bajista'} ${ob.tf}`,
    });
  }
  for (const f of fvgs) {
    const kind: ZoneKind = f.inverted ? 'ifvg' : 'fvg';
    // iFVG: broken FVG inverts its role
    const dir: 'bull' | 'bear' = f.inverted ? (f.direction === 'bull' ? 'bear' : 'bull') : f.direction;
    zones.push({
      kind,
      direction: dir,
      high: f.high,
      low: f.low,
      tf: f.tf,
      time: f.time,
      label: `${f.inverted ? 'iFVG' : 'FVG'} ${dir === 'bull' ? 'alcista' : 'bajista'} ${f.tf}`,
    });
  }
  for (const l of keyLevels) {
    zones.push({
      kind: l.type === 'support' ? 'support' : 'resistance',
      direction: l.type === 'support' ? 'bull' : 'bear',
      high: l.price * 1.0008,
      low: l.price * 0.9992,
      tf: l.tf,
      time: l.time,
      label: `${l.type === 'support' ? 'Soporte' : 'Resistencia'} ${l.tf}`,
    });
  }
  for (const tf of CONFLUENCE_TREND_TFS) {
    const t = trends[tf];
    if (t.bias === 'range') continue;
    zones.push({
      kind: 'trendline',
      direction: t.bias === 'bull' ? 'bull' : 'bear',
      high: t.endPrice * 1.001,
      low: t.endPrice * 0.999,
      tf,
      time: Date.now(),
      label: `Línea de tendencia ${t.bias === 'bull' ? 'alcista' : 'bajista'} ${tf}`,
    });
  }
  void price;
  return zones;
}

export function findConfluence(
  price: number,
  zones: SMCZone[],
  keyLevels: KeyLevel[],
  trends: Record<ChartTF, TrendInfo>,
  tolPct: number,
): { matches: ConfluenceMatch[]; inConfluence: ConfluenceMatch | null } {
  const matches: ConfluenceMatch[] = [];
  const tolLine = tolPct * 1.6;

  // Only 4H/1H key levels and trends are valid references for confluence
  const refLevels = keyLevels.filter((l) => l.tf === '4h' || l.tf === '1h');

  for (const zone of zones) {
    // Price must be INSIDE the zone or within 0.35% of its edge
    let inside = price >= zone.low && price <= zone.high;
    const edgeDist = price > zone.high
      ? (price - zone.high) / price * 100
      : price < zone.low
        ? (zone.low - price) / price * 100
        : 0;
    if (!inside && edgeDist > ZONE_EDGE_PCT) continue;
    const ob = zone.kind === 'ob' ? { ...zone, direction: zone.direction, high: zone.high, low: zone.low, open: zone.low, close: zone.high, tf: zone.tf, index: 0, time: zone.time, active: true, mitigationIndex: null } as OrderBlock : undefined;
    const fvg = zone.kind === 'fvg' || zone.kind === 'ifvg' ? { ...zone, direction: zone.direction, tf: zone.tf, index: 0, time: zone.time, active: true, mitigated: zone.kind === 'ifvg', inverted: zone.kind === 'ifvg' } as FairValueGap : undefined;

    let matched = false;
    for (const lvl of refLevels) {
      if (near((zone.high + zone.low) / 2, lvl.price, tolPct)) {
        matches.push({ ob, fvg, zone, keyLevel: lvl, tf: zone.tf, distancePct: Math.abs((zone.high + zone.low) / 2 - lvl.price) / lvl.price * 100, inside });
        matched = true;
        break;
      }
    }
    if (!matched) {
      for (const tf of CONFLUENCE_TREND_TFS) {
        if (nearTrendLine((zone.high + zone.low) / 2, trends[tf], tolLine)) {
          matches.push({ ob, fvg, zone, trend: trends[tf], tf: zone.tf, distancePct: Math.abs((zone.high + zone.low) / 2 - trends[tf].endPrice) / trends[tf].endPrice * 100, inside });
          break;
        }
      }
    }
  }

  const inConfluence = matches.find((m) => m.inside) ?? matches.sort((a, b) => a.distancePct - b.distancePct)[0] ?? null;
  return { matches, inConfluence };
}

function lastWeakLow(candles: Candle[], lookback = 3): { price: number; index: number; time: number } | null {
  const swings = findSwings(candles, lookback).filter((s) => s.type === 'low');
  if (!swings.length) return null;
  const last = swings[swings.length - 1];
  return { price: last.price, index: last.index, time: last.time };
}

function lastWeakHigh(candles: Candle[], lookback = 3): { price: number; index: number; time: number } | null {
  const swings = findSwings(candles, lookback).filter((s) => s.type === 'high');
  if (!swings.length) return null;
  const last = swings[swings.length - 1];
  return { price: last.price, index: last.index, time: last.time };
}

function oppositeTargetForLong(zones: SMCZone[], entry: number): { price: number; reason: string } | null {
  let best: { price: number; reason: string; dist: number } | null = null;
  for (const z of zones) {
    if (z.direction === 'bear' && z.low > entry) {
      const d = z.low - entry;
      if (!best || d < best.dist) best = { price: z.low, reason: z.label, dist: d };
    }
  }
  return best ? { price: best.price, reason: best.reason } : null;
}

function oppositeTargetForShort(zones: SMCZone[], entry: number): { price: number; reason: string } | null {
  let best: { price: number; reason: string; dist: number } | null = null;
  for (const z of zones) {
    if (z.direction === 'bull' && z.high < entry) {
      const d = entry - z.high;
      if (!best || d < best.dist) best = { price: z.high, reason: z.label, dist: d };
    }
  }
  return best ? { price: best.price, reason: best.reason } : null;
}

// Delta acceleration check per timeframe: dominance >= 58% and acceleration >= 1.15x
// vs the previous 8-candle window — fully symmetric for bull/bear
function deltaAccelerating(bars: VolumeDeltaBar[], dir: 'long' | 'short'): boolean {
  if (bars.length < DELTA_LOOKBACK * 2) return false;
  const recent = bars.slice(-DELTA_LOOKBACK);
  const prior = bars.slice(-DELTA_LOOKBACK * 2, -DELTA_LOOKBACK);
  const total = (b: VolumeDeltaBar[]) => b.reduce((s, d) => s + d.total, 0);
  const signed = (b: VolumeDeltaBar[]) => b.reduce((s, d) => s + d.delta, 0);
  const totalRecent = Math.abs(total(recent)) || 1;
  if (dir === 'long') {
    const dominance = recent.filter((d) => d.delta > 0).reduce((s, d) => s + d.delta, 0) / totalRecent;
    const cur = signed(recent);
    const prev = signed(prior);
    const accel = prev < 0 ? (cur > 0 ? Infinity : 0) : cur / prev;
    return dominance >= DOMINANCE_MIN && accel >= ACCEL_MIN;
  }
  const dominance = recent.filter((d) => d.delta < 0).reduce((s, d) => s + Math.abs(d.delta), 0) / totalRecent;
  const cur = Math.abs(signed(recent));
  const prev = Math.abs(signed(prior));
  const accel = prev === 0 ? (cur > 0 ? Infinity : 0) : cur / prev;
  return dominance >= DOMINANCE_MIN && accel >= ACCEL_MIN;
}

// Anti-wick filter on the signal candle: body >= 35% of range, opposite wick < 55%
function candleFilterOk(candles: Candle[], dir: 'long' | 'short'): boolean {
  const c = candles[candles.length - 1];
  if (!c) return false;
  const range = c.high - c.low;
  if (range <= 0) return false;
  const body = Math.abs(c.close - c.open);
  if (body / range < BODY_MIN_RATIO) return false;
  const upperWick = c.high - Math.max(c.open, c.close);
  const lowerWick = Math.min(c.open, c.close) - c.low;
  if (dir === 'long' && lowerWick / range >= OPPOSITE_WICK_MAX) return false;
  if (dir === 'short' && upperWick / range >= OPPOSITE_WICK_MAX) return false;
  return true;
}

function summarizeDelta(bars: VolumeDeltaBar[]): DeltaSummary | null {
  if (bars.length < 2) return null;
  const current = bars[bars.length - 1];
  const previous = bars[bars.length - 2];
  const recent = bars.slice(-10);
  const avgRecent = recent.reduce((s, d) => s + d.delta, 0) / recent.length;
  const risingLong = current.delta > 0 && current.delta > previous.delta && current.delta > avgRecent;
  const risingShort = current.delta < 0 && current.delta < previous.delta && Math.abs(current.delta) > Math.abs(avgRecent);
  const rising: 'long' | 'short' | 'none' = risingLong ? 'long' : risingShort ? 'short' : 'none';
  const direction: 'comprador' | 'vendedor' | 'neutro' = current.delta > 0 ? 'comprador' : current.delta < 0 ? 'vendedor' : 'neutro';
  return {
    tf: current.tf,
    current: current.delta,
    previous: previous.delta,
    avgRecent,
    buyCurrent: current.buy,
    sellCurrent: current.sell,
    totalCurrent: current.total,
    rising,
    direction,
  };
}

export function analyze(
  data: { h4: Candle[]; h1: Candle[]; m15: Candle[]; m5: Candle[]; m1: Candle[]; price: number; fetchedAt: number },
  optsIn?: Partial<AnalysisOptions>,
): AnalysisResult {
  const opts = { ...DEFAULT_OPTS, ...optsIn };
  const { h4, h1, m15, m5, m1, price, fetchedAt } = data;

  const emptyTrend = computeTrend([]);

  if (!h4.length || !h1.length || !m15.length || !m5.length || !m1.length || !price) {
    return {
      price: price || 0,
      fetchedAt,
      keyLevels: [],
      trends: { '1m': emptyTrend, '4h': emptyTrend, '1h': emptyTrend, '15m': emptyTrend, '5m': emptyTrend },
      macroBias: 'range',
      orderBlocks: [],
      fvgs: [],
      zones: [],
      highConfluence: [],
      confluenceMatches: [],
      delta: [],
      deltaSummary: { m1: null, m5: null },
      deltaRisingBull: false,
      deltaRisingBear: false,
      inConfluence: null,
      signal: NEUTRAL_SIGNAL,
    };
  }

  const k4raw = computeKeyLevels(h4, '4h', opts.swingLookback);
  const k1raw = computeKeyLevels(h1, '1h', opts.swingLookback);
  const k15 = computeKeyLevels(m15, '15m', opts.swingLookback);

  // Filter 4H/1H levels to within ±3.5% of price (avoid stale/distant levels)
  const k4 = k4raw.filter((l) => withinPct(price, l.price, 3.5));
  const k1 = k1raw.filter((l) => withinPct(price, l.price, 3.5));
  const keyLevels = [...k4, ...k1, ...k15].sort((a, b) => b.price - a.price);

  const t4 = computeTrend(h4);
  const t1 = computeTrend(h1);
  const t15 = computeTrend(m15);
  const t5 = computeTrend(m5);
  const t1m = computeTrend(m1);
  const trends: Record<ChartTF, TrendInfo> = { '1m': t1m, '4h': t4, '1h': t1, '15m': t15, '5m': t5 };
  const macroBias: Direction = (() => {
    if (t4.bias === t1.bias && t4.bias !== 'range') return t4.bias;
    if (t4.bias !== 'range') return t4.bias;
    if (t1.bias !== 'range') return t1.bias;
    if (t15.bias !== 'range') return t15.bias;
    return 'range';
  })();

  const ob4 = findOrderBlocks(h4, '4h', opts);
  const ob1 = findOrderBlocks(h1, '1h', opts);
  const ob15 = findOrderBlocks(m15, '15m', opts);
  const ob5 = findOrderBlocks(m5, '5m', opts);
  const ob1m = findOrderBlocks(m1, '1m', opts);
  const fvg4 = findFVGs(h4, '4h', opts);
  const fvg1 = findFVGs(h1, '1h', opts);
  const fvg15 = findFVGs(m15, '15m', opts);
  const fvg5 = findFVGs(m5, '5m', opts);
  const fvg1m = findFVGs(m1, '1m', opts);
  const orderBlocks = [...ob4, ...ob1, ...ob15, ...ob5, ...ob1m];
  const fvgs = [...fvg4, ...fvg1, ...fvg15, ...fvg5, ...fvg1m];

  // Zones from all structure TFs (1m/5m/15m/1h/4h): FVG, iFVG, OB, S/R, trendlines
  const zones = buildZones(price, orderBlocks, fvgs, keyLevels, trends);
  const { matches, inConfluence } = findConfluence(price, zones, keyLevels, trends, opts.tolerancePct);

  const deltaM5 = computeVolumeDelta(m5, '5m');
  const deltaM1 = computeVolumeDelta(m1, '1m');
  const delta = [...deltaM5.slice(-12), ...deltaM1.slice(-12)];
  const deltaSummary = { m1: summarizeDelta(deltaM1), m5: summarizeDelta(deltaM5) };

  // Trigger rule: 1m AND 5m both accelerate in the same direction
  const risingBull = deltaAccelerating(deltaM5, 'long') && deltaAccelerating(deltaM1, 'long');
  const risingBear = deltaAccelerating(deltaM5, 'short') && deltaAccelerating(deltaM1, 'short');

  const missing: string[] = [];
  const cf = inConfluence;
  let signal: Signal;

  if (!cf) {
    missing.push('Precio no está DENTRO de una zona válida (FVG / iFVG / OB / Soporte / Resistencia / Línea de tendencia en 1m-4h)');
  }

  // Direction candidate: confluence zone direction, else macro bias — no bias between long/short
  let dir: 'long' | 'short' = cf
    ? (cf.zone?.direction === 'bull' ? 'long' : 'short')
    : macroBias === 'bull' ? 'long' : 'short';

  const macroBear = t4.bias === 'bear' && t1.bias === 'bear';
  const macroBull = t4.bias === 'bull' && t1.bias === 'bull';

  const isCounterTrendForDir = (d: 'long' | 'short') => {
    if (d === 'long') return t4.bias === 'bear' || t1.bias === 'bear';
    if (d === 'short') return t4.bias === 'bull' || t1.bias === 'bull';
    return false;
  };
  const isMacroAlignedForDir = (d: 'long' | 'short') => {
    if (d === 'long') return t4.bias === 'bull' && t1.bias === 'bull';
    if (d === 'short') return t4.bias === 'bear' && t1.bias === 'bear';
    return false;
  };

  if (dir === 'long' && !risingBull) missing.push('Volumen Delta comprador no acelera a favor en 1m + 5m a la vez');
  if (dir === 'short' && !risingBear) missing.push('Volumen Delta vendedor no acelera a favor en 1m + 5m a la vez');

  const weakLow = lastWeakLow(m15, 3) ?? lastWeakLow(m5, 3);
  const weakHigh = lastWeakHigh(m15, 3) ?? lastWeakHigh(m5, 3);

  if (cf && ((dir === 'long' && risingBull) || (dir === 'short' && risingBear))) {
    const entry = price;
    let stop: number;
    let tpReason: string;
    let takeProfit: number;
    let weakPoint: number | null;
    let weakPointType: 'low' | 'high' | null;
    let weakPointTf: string | null;
    let stopValid = false;

    if (dir === 'long') {
      let wlPrice: number;
      let wlTf: string;
      if (weakLow && weakLow.price < entry) {
        wlPrice = weakLow.price;
        wlTf = m15.find((c) => c.low === wlPrice) ? '15m' : '5m';
      } else {
        wlPrice = entry * 0.9955;
        wlTf = 'fallback';
      }
      stop = wlPrice * 0.9988;
      weakPoint = wlPrice;
      weakPointType = 'low';
      weakPointTf = wlTf;
      stopValid = stop < entry;
      if (!stopValid) {
        stop = entry * 0.9955;
        weakPoint = stop;
        stopValid = stop < entry;
      }
      const tp = oppositeTargetForLong(zones, entry);
      if (tp && tp.price > entry) {
        const risk = entry - stop;
        const reward = tp.price - entry;
        const rr = risk > 0 ? reward / risk : 0;
        if (rr >= MIN_RR) {
          takeProfit = tp.price;
          tpReason = tp.reason;
        } else {
          const nextR = keyLevels.filter((l) => l.price > entry && (l.price - entry) / (entry - stop) >= MIN_RR).sort((a, b) => a.price - b.price)[0];
          if (nextR) {
            takeProfit = nextR.price;
            tpReason = `Resistencia ${nextR.tf} (R:R válida)`;
          } else {
            takeProfit = tp.price;
            tpReason = tp.reason;
          }
        }
      } else {
        const nextR = keyLevels.filter((l) => l.price > entry).sort((a, b) => a.price - b.price)[0];
        takeProfit = nextR ? nextR.price : entry * 1.01;
        tpReason = nextR ? `Resistencia ${nextR.tf}` : 'Objetivo técnico 1%';
      }
    } else {
      // SHORT mirror of LONG — exact same rules
      let whPrice: number;
      let whTf: string;
      if (weakHigh && weakHigh.price > entry) {
        whPrice = weakHigh.price;
        whTf = m15.find((c) => c.high === whPrice) ? '15m' : '5m';
      } else {
        whPrice = entry * 1.0045;
        whTf = 'fallback';
      }
      stop = whPrice * 1.0012;
      weakPoint = whPrice;
      weakPointType = 'high';
      weakPointTf = whTf;
      stopValid = stop > entry;
      if (!stopValid) {
        stop = entry * 1.0045;
        weakPoint = stop;
        stopValid = stop > entry;
      }
      const tp = oppositeTargetForShort(zones, entry);
      if (tp && tp.price < entry) {
        const risk = stop - entry;
        const reward = entry - tp.price;
        const rr = risk > 0 ? reward / risk : 0;
        if (rr >= MIN_RR) {
          takeProfit = tp.price;
          tpReason = tp.reason;
        } else {
          const nextS = keyLevels.filter((l) => l.price < entry && (entry - l.price) / (stop - entry) >= MIN_RR).sort((a, b) => b.price - a.price)[0];
          if (nextS) {
            takeProfit = nextS.price;
            tpReason = `Soporte ${nextS.tf} (R:R válida)`;
          } else {
            takeProfit = tp.price;
            tpReason = tp.reason;
          }
        }
      } else {
        const nextS = keyLevels.filter((l) => l.price < entry).sort((a, b) => b.price - a.price)[0];
        takeProfit = nextS ? nextS.price : entry * 0.99;
        tpReason = nextS ? `Soporte ${nextS.tf}` : 'Objetivo técnico 1%';
      }
    }

    // Directional R:R — symmetric
    let risk: number;
    let reward: number;
    if (dir === 'long') {
      risk = entry - stop;
      reward = takeProfit - entry;
    } else {
      risk = stop - entry;
      reward = entry - takeProfit;
    }
    const stopDistPct = Math.abs(entry - stop) / entry * 100;
    const stopDistOk = stopDistPct >= STOP_DIST_MIN_PCT && stopDistPct <= STOP_DIST_MAX_PCT;
    // Anti-exhaustion: price must not be > 0.85% beyond the zone edge
    const zoneEdge = cf.zone ? (dir === 'long' ? cf.zone.high : cf.zone.low) : entry;
    const exhaustionPct = dir === 'long'
      ? (entry - zoneEdge) / entry * 100
      : (zoneEdge - entry) / entry * 100;
    const exhaustionOk = exhaustionPct <= EXHAUSTION_PCT;
    // Anti-wick candle filter on the trigger candle
    const candleOk = candleFilterOk(dir === 'long' ? m1 : m1, dir);
    const structurallyValid = risk > 0 && reward > 0 && stopValid && stopDistOk && exhaustionOk && candleOk;
    const rr = structurallyValid ? reward / risk : 0;

    const zoneDesc = cf.zone?.label ?? 'zona válida';
    const lvlDesc = cf.keyLevel ? `${cf.keyLevel.type === 'support' ? 'soporte' : 'resistencia'} ${cf.keyLevel.tf}` : `tendencia ${cf.trend ? (cf.trend.bias === 'bull' ? 'alcista' : 'bajista') : ''}`;
    const reason = `Reacción en ${zoneDesc} sobre ${lvlDesc}. Delta acelerando en 1m + 5m.`;

    const counterTrend = isCounterTrendForDir(dir);
    const macroAligned = isMacroAlignedForDir(dir);
    // Single R:R filter (1.2) for ALL signals — same rule at trend and counter-trend
    if (!structurallyValid || rr < MIN_RR) {
      const filterMsg = !structurallyValid
        ? (!stopDistOk
          ? `Stop a ${stopDistPct.toFixed(2)}% del precio fuera del rango scalp (0.12%–1.25%). Señal descartada.`
          : !exhaustionOk
            ? `Precio a ${exhaustionPct.toFixed(2)}% del borde de la zona (> 0.85%): agotamiento, entrada descartada.`
            : !candleOk
              ? 'Vela gatillo rechazada: cuerpo < 35% del rango o mecha opuesta >= 55% (posible barrido).'
              : 'Estructura inválida: stop loss no está del lado correcto del precio o no hay recompensa positiva.')
        : `Ratio R:R insuficiente (1:${rr.toFixed(2)} < 1:1.2) — Señal filtrada para evitar baja asimetría`;
      signal = {
        ...NEUTRAL_SIGNAL,
        direction: dir,
        entry,
        stop,
        takeProfit,
        rr,
        weakPoint,
        weakPointType,
        weakPointTf,
        tpReason,
        isCounterTrend: counterTrend,
        macroAligned,
        missing: [filterMsg],
        reason: `Confluencia válida en ${zoneDesc}, pero ${!structurallyValid ? 'la estructura/filtros de entrada no pasan' : `R:R de 1:${rr.toFixed(2)} no cumple el mínimo de 1:1.2`}.`,
      };
    } else {
      signal = {
        active: true,
        direction: dir,
        entry,
        stop,
        takeProfit,
        rr,
        confluence: cf,
        missing: [],
        reason,
        weakPoint,
        weakPointType,
        weakPointTf,
        tpReason,
        isCounterTrend: counterTrend,
        macroAligned,
      };
    }
  } else {
    let reason = 'Esperando confluencia completa.';
    if (cf) {
      const zoneDesc = cf.zone?.label ?? 'zona válida';
      reason = `Precio en ${zoneDesc}, pero falta aceleración de Volumen Delta en 1m + 5m.`;
    }
    signal = {
      ...NEUTRAL_SIGNAL,
      direction: dir,
      entry: price,
      isCounterTrend: isCounterTrendForDir(dir),
      macroAligned: isMacroAlignedForDir(dir),
      missing: missing.length ? missing : ['Confluencia incompleta'],
      reason,
    };
  }

  return {
    price,
    fetchedAt,
    keyLevels,
    trends,
    macroBias,
    orderBlocks,
    fvgs,
    zones,
    highConfluence: [],
    confluenceMatches: matches,
    delta,
    deltaSummary,
    deltaRisingBull: risingBull,
    deltaRisingBear: risingBear,
    inConfluence,
    signal,
  };
}
