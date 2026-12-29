import { useState } from 'react';
import {
  History,
  Trash2,
  Archive,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  ArrowDownRight,
  ShieldCheck,
  ShieldX,
  Timer,
} from 'lucide-react';
import type { StoredSignal, SignalStatus } from './signalStore';
import { fmtPrice, fmtTime } from './format';

interface SignalHistoryProps {
  signals: StoredSignal[];
  livePrice: number;
  onArchive: (id: string) => void;
  onArchiveAllClosed: () => void;
  onClearOld: () => void;
}

const STATUS_CFG: Record<SignalStatus, { label: string; cls: string; icon: React.ElementType }> = {
  vigente: { label: 'VIGENTE', cls: 'text-bull border-bull/40 bg-bull/10', icon: ShieldCheck },
  invalidada: { label: 'INVALIDADA', cls: 'text-bear border-bear/40 bg-bear/10', icon: ShieldX },
  expirada: { label: 'EXPIRADA', cls: 'text-term-dim border-term-edge2 bg-term-panel2', icon: Timer },
};

function HistoryRow({
  signal,
  livePrice,
  onArchive,
}: {
  signal: StoredSignal;
  livePrice: number;
  onArchive: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const cfg = STATUS_CFG[signal.status] ?? STATUS_CFG.expirada;
  const SIcon = cfg.icon;
  const isLong = signal.direction === 'long';
  const DIcon = isLong ? ArrowUpRight : ArrowDownRight;

  const remainingMs = Number.isFinite(signal.expireAt) ? signal.expireAt - Date.now() : 0;
  const remainingH = Math.max(0, Math.floor(remainingMs / 3600000));
  const remainingM = Math.max(0, Math.floor((remainingMs % 3600000) / 60000));
  const safeRr = Number.isFinite(signal.rr) ? signal.rr : 0;
  const quoteLabel = signal.symbol?.endsWith('USDC') ? 'USDC' : 'USDT';

  return (
    <div className="border-b border-term-edge last:border-b-0">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-term-panel2/50"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`flex h-5 items-center gap-0.5 rounded px-1.5 text-[9px] font-extrabold tracking-wider ${
              isLong ? 'bg-bull/15 text-bull' : 'bg-bear/15 text-bear'
            }`}
          >
            <DIcon className="h-3 w-3" />
            {isLong ? 'LONG' : 'SHORT'}
          </span>
          <span className="text-[11px] font-bold tabular text-term-text">{fmtPrice(signal.entry)}</span>
          <span
            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[8px] font-extrabold tracking-wider ${cfg.cls}`}
          >
            <SIcon className="h-2.5 w-2.5" />
            {cfg.label}
          </span>
          {signal.isCounterTrend && (
            <span className="text-[8px] font-bold uppercase tracking-wider text-bear">CT</span>
          )}
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className="text-[9px] text-term-muted tabular">{fmtTime(signal.createdAt)}</span>
          {open ? (
            <ChevronUp className="h-3.5 w-3.5 text-term-dim" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-term-dim" />
          )}
        </div>
      </button>

      {open && (
        <div className="px-3 pb-2.5 animate-fade-in">
          <div className="grid grid-cols-3 gap-1.5 text-[10px] tabular">
            <div className="rounded border border-term-edge bg-term-panel2 px-2 py-1.5">
              <div className="text-[8px] uppercase tracking-wider text-term-muted">Entrada</div>
              <div className="font-bold text-term-text">{fmtPrice(signal.entry)}</div>
            </div>
            <div className="rounded border border-term-edge bg-term-panel2 px-2 py-1.5">
              <div className="text-[8px] uppercase tracking-wider text-term-muted">Stop</div>
              <div className="font-bold text-bear">{fmtPrice(signal.stop)}</div>
            </div>
            <div className="rounded border border-term-edge bg-term-panel2 px-2 py-1.5">
              <div className="text-[8px] uppercase tracking-wider text-term-muted">Take Profit</div>
              <div className="font-bold text-bull">{fmtPrice(signal.takeProfit)}</div>
            </div>
          </div>

          <div className="mt-1.5 flex items-center justify-between text-[9px] text-term-muted">
            <span>
              R:R <span className="font-bold text-term-text">1:{safeRr.toFixed(2)}</span>
            </span>
            <span>
              {signal.symbol ?? 'PAIR'} ({quoteLabel}) ·{' '}
              {remainingMs > 0 ? `${remainingH}h ${remainingM}m restantes` : 'vencida'}
            </span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onArchive(signal.id);
              }}
              className="flex items-center gap-1 rounded border border-term-edge2 bg-term-panel2 px-1.5 py-0.5 text-[9px] font-bold text-term-dim hover:text-bear"
            >
              <Archive className="h-2.5 w-2.5" />
              Archivar
            </button>
          </div>

          {signal.status === 'vigente' && livePrice > 0 && (
            <div className="mt-1 text-[9px] text-term-muted">
              Precio actual: <span className="tabular font-bold text-term-text">{fmtPrice(livePrice)}</span>
              {signal.direction === 'long' && livePrice > signal.entry && (
                <span className="text-bull"> · en beneficio</span>
              )}
              {signal.direction === 'long' && livePrice < signal.entry && (
                <span className="text-bear"> · en pérdida</span>
              )}
              {signal.direction === 'short' && livePrice < signal.entry && (
                <span className="text-bull"> · en beneficio</span>
              )}
