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
import type { StoredSignal, SignalStatus } from '@/lib/signalStore';
import { fmtPrice, fmtTime } from '@/lib/format';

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
              {signal.direction === 'short' && livePrice > signal.entry && (
                <span className="text-bear"> · en pérdida</span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function SignalHistory({
  signals,
  livePrice,
  onArchive,
  onArchiveAllClosed,
  onClearOld,
}: SignalHistoryProps) {
  const [showArchived, setShowArchived] = useState(false);
  const safeSignals = Array.isArray(signals) ? signals : [];
  const visible = safeSignals.filter((s) => (showArchived ? s.archived : !s.archived));
  const vigentes = safeSignals.filter((s) => s.status === 'vigente' && !s.archived).length;
  const cerradas = safeSignals.filter((s) => s.status !== 'vigente' && !s.archived).length;
  const archivedCount = safeSignals.filter((s) => s.archived).length;

  return (
    <div className="rounded-xl border border-term-edge bg-term-panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-term-edge px-3 py-2">
        <div className="flex items-center gap-1.5">
          <History className="h-3.5 w-3.5 text-info" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-term-dim">Historial de Señales</span>
          {vigentes > 0 && (
            <span className="rounded-full bg-bull/15 px-1.5 py-0.5 text-[8px] font-extrabold text-bull">
              {vigentes} VIGENTES
            </span>
          )}
          {cerradas > 0 && (
            <span className="rounded-full bg-term-panel2 px-1.5 py-0.5 text-[8px] font-extrabold text-term-dim">
              {cerradas} CERRADAS
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {cerradas > 0 && (
            <button
              onClick={onArchiveAllClosed}
              className="flex items-center gap-1 rounded border border-term-edge2 bg-term-panel2 px-1.5 py-0.5 text-[9px] font-bold text-term-dim hover:text-term-text"
              title="Archivar todas las señales cerradas"
            >
              <Archive className="h-3 w-3" />
              Archivar cerradas
            </button>
          )}
          <button
            onClick={onClearOld}
            disabled={vigentes === 0}
            className="flex items-center gap-1 rounded border border-term-edge2 bg-term-panel2 px-1.5 py-0.5 text-[9px] font-bold text-term-dim hover:text-bear disabled:opacity-40"
            title="Borrar todas menos las vigentes"
          >
            <Trash2 className="h-3 w-3" />
            Limpiar
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="px-3 py-3 text-[11px] text-term-muted">
          {showArchived
            ? 'No hay señales archivadas.'
            : 'Aún no hay señales registradas. Aparecerán aquí cuando el scanner detecte una oportunidad válida.'}
        </div>
      ) : (
        <div className="divide-y divide-term-edge">
          {visible.slice(0, 20).map((s) => (
            <HistoryRow key={s.id} signal={s} livePrice={livePrice} onArchive={onArchive} />
          ))}
        </div>
      )}

      {archivedCount > 0 && (
        <button
          onClick={() => setShowArchived((v) => !v)}
          className="w-full border-t border-term-edge px-3 py-1.5 text-[9px] font-bold uppercase tracking-wider text-term-dim hover:text-term-text"
        >
          {showArchived ? 'Ver señales activas' : `Ver archivadas (${archivedCount})`}
        </button>
      )}
    </div>
  );
}
