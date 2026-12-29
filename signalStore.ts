import type { Signal } from './smc';
import type { Symbol } from './binance';

export type SignalStatus = 'vigente' | 'invalidada' | 'expirada';

export interface StoredSignal {
  id: string;
  symbol: Symbol;
  direction: 'long' | 'short';
  entry: number;
  stop: number;
  takeProfit: number;
  rr: number;
  createdAt: number;
  expireAt: number;
  weakPoint: number | null;
  weakPointType: 'low' | 'high' | null;
  weakPointTf: string | null;
  tpReason: string;
  isCounterTrend: boolean;
  status: SignalStatus;
  closedAt: number | null;
  archived: boolean;
}

const STORAGE_KEY = 'smc-scanner-signals';
export const SIGNAL_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours max lifetime

export function loadSignals(): StoredSignal[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredSignal[];
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export function saveSignals(signals: StoredSignal[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(signals));
  } catch {
    // storage full or unavailable — ignore
  }
}

function signalKey(s: Pick<StoredSignal, 'symbol' | 'direction' | 'entry' | 'stop' | 'takeProfit'>): string {
  return `${s.symbol}-${s.direction}-${s.entry.toFixed(0)}-${s.stop.toFixed(0)}-${s.takeProfit.toFixed(0)}`;
}

export function computeStatus(signal: StoredSignal, currentPrice: number, now = Date.now()): SignalStatus {
  if (now >= signal.expireAt) return 'expirada';
  if (currentPrice > 0) {
    if (signal.direction === 'long' && currentPrice <= signal.stop) return 'invalidada';
    if (signal.direction === 'short' && currentPrice >= signal.stop) return 'invalidada';
  }
  return 'vigente';
}

// Persist status transitions once — a signal never goes back to vigente
export function refreshStatuses(signals: StoredSignal[], currentPrice: number): StoredSignal[] {
  const now = Date.now();
  return signals.map((s) => {
    if (s.status !== 'vigente') return s;
    const st = computeStatus(s, currentPrice, now);
    if (st === 'vigente') return s;
    return { ...s, status: st, closedAt: now };
  });
}

// Add a new signal if no equivalent vigente one exists; returns updated list
export function addSignal(
  signals: StoredSignal[],
  signal: Signal,
  symbol: Symbol,
): { list: StoredSignal[]; added: boolean } {
  const key = signalKey({ symbol, direction: signal.direction, entry: signal.entry, stop: signal.stop, takeProfit: signal.takeProfit });
  const existsVigente = signals.some(
    (s) => s.status === 'vigente' && signalKey(s) === key,
  );
  if (existsVigente) return { list: signals, added: false };
  // Also skip if an identical signal was recorded very recently (any status)
  const recent = signals.find((s) => signalKey(s) === key && Date.now() - s.createdAt < 10 * 60 * 1000);
  if (recent) return { list: signals, added: false };

  const stored: StoredSignal = {
    id: `sig-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    symbol,
    direction: signal.direction,
    entry: signal.entry,
    stop: signal.stop,
    takeProfit: signal.takeProfit,
    rr: signal.rr,
    createdAt: Date.now(),
    expireAt: Date.now() + SIGNAL_TTL_MS,
    weakPoint: signal.weakPoint,
    weakPointType: signal.weakPointType,
    weakPointTf: signal.weakPointTf,
    tpReason: signal.tpReason,
    isCounterTrend: signal.isCounterTrend,
    status: 'vigente',
    closedAt: null,
    archived: false,
  };
  return { list: [stored, ...signals].slice(0, 50), added: true };
}

export function clearSignals(signals: StoredSignal[]): StoredSignal[] {
  return signals.filter((s) => s.status === 'vigente' && !s.archived);
}

export function archiveSignal(signals: StoredSignal[], id: string): StoredSignal[] {
  return signals.map((s) => (s.id === id ? { ...s, archived: true } : s));
}

export function archiveAllClosed(signals: StoredSignal[]): StoredSignal[] {
  return signals.map((s) => (s.status !== 'vigente' ? { ...s, archived: true } : s));
}
