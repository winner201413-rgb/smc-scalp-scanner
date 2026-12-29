export type Asset = 'BTC' | 'ETH' | 'XAU';
export type Quote = 'USDT' | 'USDC';
export type TradingSymbol = 'BTCUSDT' | 'BTCUSDC' | 'ETHUSDT' | 'ETHUSDC' | 'XAUUSDT' | 'XAUUSDC';
export type Symbol = TradingSymbol;

export const SYMBOLS: TradingSymbol[] = [
  'BTCUSDT',
  'BTCUSDC',
  'ETHUSDT',
  'ETHUSDC',
  'XAUUSDT',
  'XAUUSDC',
];

export type Interval = '1m' | '5m' | '15m' | '1h' | '4h';

export interface Candle {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number;
  quoteVolume: number;
  trades: number;
  takerBuyVolume: number;
  takerSellVolume: number;
  isClosed: boolean;
}

export interface CandleSeries {
  interval: Interval;
  symbol: TradingSymbol;
  candles: Candle[];
}

const BINANCE_BASE = 'https://fapi.binance.com/fapi/v1';

export async function fetchTicker(
  symbol: TradingSymbol,
  signal?: AbortSignal,
): Promise<{ price: number; time: number }> {
  const url = `${BINANCE_BASE}/ticker/price?symbol=${symbol}`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Binance ticker ${symbol}: HTTP ${res.status}`);
  }
  const json = (await res.json()) as { price: string };
  const price = Number(json.price);
  if (!Number.isFinite(price) || price <= 0) {
    throw new Error(`Ticker inválido para ${symbol}`);
  }
  return { price, time: Date.now() };
}

export async function fetchKlines(
  symbol: TradingSymbol,
  interval: Interval,
  limit = 120,
  signal?: AbortSignal,
): Promise<Candle[]> {
  const url = `${BINANCE_BASE}/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Binance ${symbol} ${interval}: HTTP ${res.status}`);
  }
  const raw = (await res.json()) as unknown[][];
  if (!Array.isArray(raw)) return [];
  const now = Date.now();
  return raw
    .map((k) => {
      const openTime = Number(k[0]);
      const open = Number(k[1]);
      const high = Number(k[2]);
      const low = Number(k[3]);
      const close = Number(k[4]);
      const volume = Number(k[5]);
      const closeTime = Number(k[6]);
      const quoteVolume = Number(k[7]);
      const trades = Number(k[8]);
      const takerBuyVolume = Number(k[9]);
      const takerSellVolume = Math.max(0, volume - takerBuyVolume);
      return {
        openTime,
        open,
        high,
        low,
        close,
        volume,
        closeTime,
        quoteVolume,
        trades,
        takerBuyVolume,
        takerSellVolume,
        isClosed: closeTime < now,
      };
    })
    .filter(
      (c) =>
        Number.isFinite(c.open) &&
        Number.isFinite(c.high) &&
        Number.isFinite(c.low) &&
        Number.isFinite(c.close) &&
        c.close > 0,
    );
}

export interface FetchAllResult {
  h4: Candle[];
  h1: Candle[];
  m15: Candle[];
  m5: Candle[];
  m1: Candle[];
  price: number;
  fetchedAt: number;
}

export async function fetchAll(symbol: TradingSymbol, signal?: AbortSignal): Promise<FetchAllResult> {
  const settled = await Promise.allSettled([
    fetchKlines(symbol, '4h', 120, signal),
    fetchKlines(symbol, '1h', 120, signal),
    fetchKlines(symbol, '15m', 120, signal),
    fetchKlines(symbol, '5m', 120, signal),
    fetchKlines(symbol, '1m', 60, signal),
  ]);
  const empty: Candle[] = [];
  const [h4, h1, m15, m5, m1] = settled.map((r) => (r.status === 'fulfilled' ? r.value : empty));
  const price = m1.length ? m1[m1.length - 1].close : m5.length ? m5[m5.length - 1].close : 0;
  if (!price) {
    throw new Error(`${symbol} no disponible en Binance Futuros o sin datos`);
  }
  return { h4, h1, m15, m5, m1, price, fetchedAt: Date.now() };
}
