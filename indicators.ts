import type { Candle } from './binance';

export type IndicatorId = 'ema9' | 'ema21' | 'ema50' | 'sma200' | 'vwap' | 'bollinger' | 'volume';

export interface IndicatorLine {
  id: IndicatorId;
  label: string;
  color: string;
  points: { x: number; y: number; v?: number }[];
}

export interface IndicatorConfig {
  id: IndicatorId;
  label: string;
  color: string;
  enabled: boolean;
  overlay: boolean;
}

export const INDICATOR_OPTIONS: IndicatorConfig[] = [
  { id: 'ema9', label: 'EMA 9', color: '#f0b90b', enabled: false, overlay: true },
  { id: 'ema21', label: 'EMA 21', color: '#3ea6ff', enabled: true, overlay: true },
  { id: 'ema50', label: 'EMA 50', color: '#b98aff', enabled: false, overlay: true },
  { id: 'sma200', label: 'SMA 200', color: '#ff8c5a', enabled: false, overlay: true },
  { id: 'vwap', label: 'VWAP', color: '#16e088', enabled: false, overlay: true },
  { id: 'bollinger', label: 'Bollinger 20/2', color: '#8a94a6', enabled: false, overlay: true },
];

function ema(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const out: number[] = [values[0]];
  for (let i = 1; i < values.length; i++) {
    out.push(values[i] * k + out[i - 1] * (1 - k));
  }
  return out;
}

function sma(values: number[], period: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) {
      out.push(NaN);
      continue;
    }
    let sum = 0;
    for (let j = 0; j < period; j++) sum += values[i - j];
    out.push(sum / period);
  }
  return out;
}

export function computeIndicator(id: IndicatorId, candles: Candle[]): IndicatorLine[] {
  const closes = candles.map((c) => c.close);
  switch (id) {
    case 'ema9': {
      const v = ema(closes, 9);
      return [{ id, label: 'EMA 9', color: '#f0b90b', points: v.map((y, i) => ({ x: i, y })) }];
    }
    case 'ema21': {
      const v = ema(closes, 21);
      return [{ id, label: 'EMA 21', color: '#3ea6ff', points: v.map((y, i) => ({ x: i, y })) }];
    }
    case 'ema50': {
      const v = ema(closes, 50);
      return [{ id, label: 'EMA 50', color: '#b98aff', points: v.map((y, i) => ({ x: i, y })) }];
    }
    case 'sma200': {
      const v = sma(closes, 200);
      return [{ id, label: 'SMA 200', color: '#ff8c5a', points: v.map((y, i) => ({ x: i, y })) }];
    }
    case 'vwap': {
      let cumPV = 0;
      let cumV = 0;
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i < candles.length; i++) {
        const tp = (candles[i].high + candles[i].low + candles[i].close) / 3;
        cumPV += tp * candles[i].volume;
        cumV += candles[i].volume;
        pts.push({ x: i, y: cumV > 0 ? cumPV / cumV : closes[i] });
      }
      return [{ id, label: 'VWAP', color: '#16e088', points: pts }];
    }
    case 'bollinger': {
      const period = 20;
      const mult = 2;
      const mid = sma(closes, period);
      const upper: number[] = [];
      const lower: number[] = [];
      for (let i = 0; i < candles.length; i++) {
        if (i < period - 1) {
          upper.push(NaN);
          lower.push(NaN);
          continue;
        }
        let sum = 0;
        for (let j = 0; j < period; j++) sum += closes[i - j];
        const m = sum / period;
        let varSum = 0;
        for (let j = 0; j < period; j++) varSum += (closes[i - j] - m) ** 2;
        const sd = Math.sqrt(varSum / period);
        upper.push(m + mult * sd);
        lower.push(m - mult * sd);
      }
      return [
        { id, label: 'BB Upper', color: '#8a94a6', points: upper.map((y, i) => ({ x: i, y })) },
        { id, label: 'BB Mid', color: '#5a6478', points: mid.map((y, i) => ({ x: i, y })) },
        { id, label: 'BB Lower', color: '#8a94a6', points: lower.map((y, i) => ({ x: i, y })) },
      ];
    }
    default:
      return [];
  }
}

export function buildIndicatorLines(enabled: IndicatorId[], candles: Candle[]): IndicatorLine[] {
  const lines: IndicatorLine[] = [];
  for (const id of enabled) {
    lines.push(...computeIndicator(id, candles));
  }
  return lines;
}
