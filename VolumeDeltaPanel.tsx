import type { VolumeDeltaBar, DeltaSummary } from '@/lib/smc';
import { fmtVol } from '@/lib/format';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

interface VolumeDeltaPanelProps {
  delta: VolumeDeltaBar[];
  deltaSummary: { m1: DeltaSummary | null; m5: DeltaSummary | null };
  risingBull: boolean;
  risingBear: boolean;
}

function DeltaBlock({ summary, label }: { summary: DeltaSummary | null; label: string }) {
  if (!summary) {
    return (
      <div className="rounded-lg border border-term-edge bg-term-panel2 p-2.5">
        <div className="text-[9px] font-bold uppercase tracking-wider text-term-muted">{label}</div>
        <div className="mt-1 text-[10px] text-term-dim">Sin datos</div>
      </div>
    );
  }

  const current = Number.isFinite(summary.current) ? summary.current : 0;
  const previous = Number.isFinite(summary.previous) ? summary.previous : 0;
  const avgRecent = Number.isFinite(summary.avgRecent) ? summary.avgRecent : 0;
  const buyCurrent = Math.max(0, Number.isFinite(summary.buyCurrent) ? summary.buyCurrent : 0);
  const sellCurrent = Math.max(0, Number.isFinite(summary.sellCurrent) ? summary.sellCurrent : 0);
  const totalSafe =
    Number.isFinite(summary.totalCurrent) && summary.totalCurrent > 0
      ? summary.totalCurrent
      : buyCurrent + sellCurrent || 1;

  const change = current - previous;
  const isRisingLong = summary.rising === 'long';
  const isRisingShort = summary.rising === 'short';

  const isPositive = current > 0;
  const isNegative = current < 0;
  const RisingIcon = isRisingLong ? TrendingUp : isRisingShort ? TrendingDown : Minus;
  const risingColor = isRisingLong ? 'text-bull' : isRisingShort ? 'text-bear' : 'text-term-muted';

  const buyPct = Math.min(100, Math.max(0, (buyCurrent / totalSafe) * 100));
  const sellPct = Math.min(100, Math.max(0, (sellCurrent / totalSafe) * 100));

  return (
    <div className="rounded-lg border border-term-edge bg-term-panel2 p-2">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[9px] font-bold uppercase tracking-wider text-term-muted">{label}</span>
        <span className={`flex items-center gap-0.5 text-[8px] font-bold ${risingColor}`}>
          <RisingIcon className="h-2.5 w-2.5" />
          {isRisingLong ? '↑' : isRisingShort ? '↓' : '—'}
        </span>
      </div>

      <div className={`mt-1 text-sm font-extrabold tabular ${isPositive ? 'text-bull' : isNegative ? 'text-bear' : 'text-term-muted'}`}>
        {current >= 0 ? '+' : ''}{fmtVol(current)}
      </div>
      <div className={`text-[9px] font-bold tabular ${change >= 0 ? 'text-bull' : 'text-bear'}`}>
        {change >= 0 ? '▲' : '▼'} {fmtVol(Math.abs(change))}
      </div>

      <div className="mt-1 flex items-center justify-between text-[8px] tabular text-term-muted">
        <span>
          Ant: <span className={previous >= 0 ? 'text-bull' : 'text-bear'}>{previous >= 0 ? '+' : ''}{fmtVol(previous)}</span>
        </span>
        <span>
          Prom: <span className={avgRecent >= 0 ? 'text-bull' : 'text-bear'}>{avgRecent >= 0 ? '+' : ''}{fmtVol(avgRecent)}</span>
        </span>
      </div>

      <div className="mt-1 flex h-2 overflow-hidden rounded-sm bg-term-bg">
        <div className="bg-bull/70" style={{ width: `${buyPct}%` }} />
        <div className="bg-bear/70" style={{ width: `${sellPct}%` }} />
      </div>
      <div className="mt-0.5 flex items-center justify-between text-[8px] tabular">
        <span className="text-bull">B {fmtVol(buyCurrent)}</span>
        <span className="text-bear">S {fmtVol(sellCurrent)}</span>
      </div>
    </div>
  );
}

export default function VolumeDeltaPanel({ delta, deltaSummary, risingBull, risingBear }: VolumeDeltaPanelProps) {
  const safeDelta = Array.isArray(delta) ? delta : [];
  const recent = safeDelta.slice(-20);
  const maxAbs = recent.length ? Math.max(...recent.map((d) => Math.abs(Number.isFinite(d.delta) ? d.delta : 0)), 1) : 1;

  return (
    <div className="rounded-xl border border-term-edge bg-term-panel p-3">
      <div className="flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-wider text-term-muted">Volumen Delta (1m · 5m)</span>
        <div className="flex gap-2 text-[9px] font-bold">
          <span className={risingBull ? 'text-bull animate-pulse-fast' : 'text-term-muted'}>Δ LONG↑</span>
          <span className={risingBear ? 'text-bear animate-pulse-fast' : 'text-term-muted'}>Δ SHORT↓</span>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-2">
        <DeltaBlock summary={deltaSummary?.m1 ?? null} label="1M" />
        <DeltaBlock summary={deltaSummary?.m5 ?? null} label="5M" />
      </div>

      {recent.length > 0 && (
        <div className="mt-3 flex h-12 items-end justify-between gap-0.5">
          {recent.map((d, i) => {
            const val = Number.isFinite(d.delta) ? d.delta : 0;
            const h = (Math.abs(val) / maxAbs) * 100;
            const bull = val >= 0;
            return (
              <div key={i} className="flex flex-1 flex-col justify-end" style={{ height: '100%' }}>
                <div
                  className={`w-full rounded-sm ${bull ? 'bg-bull/70' : 'bg-bear/70'}`}
                  style={{ height: `${Math.max(4, h)}%` }}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
