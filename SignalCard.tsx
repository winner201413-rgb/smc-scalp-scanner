import {
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  Target,
  Shield,
  Activity,
  AlertTriangle,
  Anchor,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import type { Signal } from './smc';
import { fmtPrice } from './format';

interface SignalCardProps {
  signal: Signal;
  updatedAt: number;
}

function Stat({
  icon: I,
  label,
  value,
  sublabel,
  color,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  sublabel?: string;
  color: string;
}) {
  return (
    <div className="rounded-lg border border-term-edge bg-term-panel2 px-2.5 py-2">
      <div className="flex items-center gap-1 text-[9px] uppercase tracking-wider text-term-muted">
        <I className="h-3 w-3" />
        {label}
      </div>
      <div className={`mt-0.5 text-sm font-bold tabular ${color}`}>{value}</div>
      {sublabel && <div className="mt-0.5 text-[8px] text-term-muted">{sublabel}</div>}
    </div>
  );
}

function fmtClock(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '—';
  return new Date(ts).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function SignalCard({ signal, updatedAt }: SignalCardProps) {
  const safeRr = Number.isFinite(signal?.rr) ? signal.rr : 0;
  const safeMissing = Array.isArray(signal?.missing) ? signal.missing : [];
  const clockLabel = fmtClock(updatedAt);

  if (signal.active) {
    const isLong = signal.direction === 'long';
    const cfg = isLong
      ? {
          wrap: 'border-bull/50 bg-bull/5 animate-glow-bull',
          chip: 'bg-bull text-term-bg',
          arrow: ArrowUpRight,
          title: 'SEÑAL ACTIVA: COMPRA (LONG)',
          dir: 'LONG',
        }
      : {
          wrap: 'border-bear/50 bg-bear/5 animate-glow-bear',
          chip: 'bg-bear text-term-bg',
          arrow: ArrowDownRight,
          title: 'SEÑAL ACTIVA: VENTA (SHORT)',
          dir: 'SHORT',
        };
    const A = cfg.arrow;
    const rrGood = safeRr >= 2;

    const weakLabel = signal.weakPointType === 'low' ? 'Weak Low' : 'Weak High';
    const weakDesc = isLong
      ? `Stop debajo del último ${weakLabel} (${signal.weakPointTf ?? '—'})`
      : `Stop encima del último ${weakLabel} (${signal.weakPointTf ?? '—'})`;

    return (
      <div className={`rounded-2xl border-2 p-4 animate-fade-in ${cfg.wrap}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className={`flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-extrabold tracking-wider ${cfg.chip}`}>
              <A className="h-4 w-4" />
              {cfg.dir}
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-term-dim">
              TP: {signal.tpReason || '—'}
            </span>
          </div>
          <span className="text-[9px] text-term-muted tabular">{clockLabel}</span>
        </div>
        <div className="mt-2 text-base font-extrabold leading-tight text-term-text">{cfg.title}</div>

        {signal.isCounterTrend ? (
          <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-bear/50 bg-bear/10 px-2.5 py-1.5">
            <AlertCircle className="h-3.5 w-3.5 text-bear flex-shrink-0" />
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-bear">
              ALTO RIESGO · CONTRA TENDENCIA MACRO
            </span>
          </div>
        ) : signal.macroAligned ? (
          <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-bull/40 bg-bull/10 px-2.5 py-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-bull flex-shrink-0" />
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-bull">
              A FAVOR DE TENDENCIA MACRO (4H + 1H)
            </span>
          </div>
        ) : null}

        <p className="mt-1 text-[11px] leading-relaxed text-term-dim">{signal.reason}</p>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <Stat icon={Activity} label="Entrada" value={fmtPrice(signal.entry)} color="text-term-text" />
          <Stat icon={Shield} label="Stop Loss" value={fmtPrice(signal.stop)} sublabel={weakDesc} color="text-bear" />
          <Stat
            icon={Target}
            label="Take Profit"
            value={fmtPrice(signal.takeProfit)}
            sublabel={signal.tpReason}
            color="text-bull"
          />
        </div>

        <div className="mt-3 flex items-center justify-between rounded-lg border border-term-edge bg-term-panel px-3 py-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] uppercase tracking-wider text-term-muted">Ratio R:R</span>
            <span className={`text-lg font-extrabold tabular ${rrGood ? 'text-bull' : 'text-accent'}`}>
              1:{safeRr.toFixed(2)}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-right">
            <Anchor className="h-3 w-3 text-term-muted" />
            <div className="text-[10px] text-term-dim">
              {weakLabel} <span className="text-term-muted">({signal.weakPointTf ?? '—'})</span>:{' '}
              <span className="tabular font-bold text-term-text">{fmtPrice(signal.weakPoint ?? 0)}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isFiltered = signal.entry > 0 && signal.stop > 0 && signal.takeProfit > 0 && safeRr > 0;

  return (
    <div className="rounded-2xl border border-term-edge2 bg-term-panel p-4 animate-fade-in">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex h-7 items-center gap-1 rounded-md bg-term-panel2 px-2 text-[11px] font-extrabold tracking-wider text-term-dim">
            <Clock className="h-4 w-4" />
            WAIT
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-term-muted">
            {isFiltered ? 'Señal filtrada' : 'Esperando confluencia'}
          </span>
        </div>
        <span className="text-[9px] text-term-muted tabular">{clockLabel}</span>
      </div>
      <div className="mt-2 text-base font-extrabold leading-tight text-term-dim">
        {isFiltered ? 'SEÑAL DESCARTADA' : 'ESPERANDO CONFLUENCIA'}
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-term-muted">{signal.reason}</p>

      {isFiltered && (
        <div className="mt-3 grid grid-cols-3 gap-2 opacity-60">
          <Stat icon={Activity} label="Entrada" value={fmtPrice(signal.entry)} color="text-term-text" />
          <Stat icon={Shield} label="Stop Loss" value={fmtPrice(signal.stop)} color="text-bear" />
          <Stat icon={Target} label="Take Profit" value={fmtPrice(signal.takeProfit)} color="text-bull" />
        </div>
      )}

      {isFiltered && (
        <div className="mt-2 flex items-center justify-between rounded-lg border border-bear/30 bg-bear/5 px-3 py-2">
          <span className="text-[10px] uppercase tracking-wider text-term-muted">Ratio R:R</span>
          <span className="text-sm font-extrabold tabular text-bear">1:{safeRr.toFixed(2)}</span>
          <span className="text-[9px] text-term-muted">Mín: 1:1.2</span>
        </div>
      )}

      {safeMissing.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {safeMissing.map((m, i) => (
            <li key={`${i}-${m}`} className="flex items-start gap-1.5 text-[11px] text-accent">
              <AlertTriangle className="mt-0.5 h-3 w-3 flex-shrink-0" />
              <span>{m}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
{a.signal && <SignalCard signal={a.signal} updatedAt={a.fetchedAt} />}
