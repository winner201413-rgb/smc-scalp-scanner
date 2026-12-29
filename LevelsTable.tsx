import type { KeyLevel, OrderBlock, FairValueGap } from '@/lib/smc';
import { fmtPrice } from '@/lib/format';
import { Layers, Box, Flame } from 'lucide-react';

interface LevelsTableProps {
  keyLevels: KeyLevel[];
  orderBlocks: OrderBlock[];
  fvgs: FairValueGap[];
  price: number;
}

function Row({ left, right, highlight }: { left: React.ReactNode; right: React.ReactNode; highlight?: boolean }) {
  return (
    <div className={`flex items-center justify-between px-2 py-1.5 text-[11px] ${highlight ? 'bg-accent/5' : ''}`}>
      <div className="flex items-center gap-1.5 min-w-0">{left}</div>
      <div className="tabular font-bold flex-shrink-0">{right}</div>
    </div>
  );
}

export default function LevelsTable({ keyLevels, orderBlocks, fvgs, price }: LevelsTableProps) {
  const safePrice = Number.isFinite(price) && price > 0 ? price : 0;
  const safeLevels = Array.isArray(keyLevels) ? keyLevels : [];
  const safeObs = Array.isArray(orderBlocks) ? orderBlocks : [];
  const safeFvgs = Array.isArray(fvgs) ? fvgs : [];

  const supports = safeLevels
    .filter((l) => safePrice > 0 && Number.isFinite(l.price) && l.price < safePrice)
    .sort((a, b) => b.price - a.price)
    .slice(0, 3);
  const resistances = safeLevels
    .filter((l) => safePrice > 0 && Number.isFinite(l.price) && l.price > safePrice)
    .sort((a, b) => a.price - b.price)
    .slice(0, 3);
  const ordered = [...resistances.reverse(), ...supports];

  return (
    <div className="space-y-3">
      {/* Key levels 4H/1H */}
      <div className="rounded-xl border border-term-edge bg-term-panel overflow-hidden">
        <div className="flex items-center gap-1.5 border-b border-term-edge px-3 py-2">
          <Layers className="h-3.5 w-3.5 text-info" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-term-dim">Niveles Clave 15m / 1H / 4H</span>
        </div>
        <div className="divide-y divide-term-edge">
          {ordered.length === 0 && <div className="px-3 py-2 text-[11px] text-term-muted">Calculando…</div>}
          {ordered.map((l, i) => {
            const isRes = l.type === 'resistance';
            const nearPct = safePrice > 0 ? (Math.abs(l.price - safePrice) / safePrice) * 100 : 999;
            return (
              <Row
                key={`${l.tf}-${l.type}-${l.time}-${i}`}
                highlight={nearPct < 0.3}
                left={
                  <>
                    <span className={`h-1.5 w-1.5 rounded-full ${isRes ? 'bg-bear' : 'bg-bull'}`} />
                    <span className={`text-[10px] font-bold ${isRes ? 'text-bear' : 'text-bull'}`}>
                      {isRes ? 'RES' : 'SUP'}
                    </span>
                    <span className="text-[10px] text-term-muted">{l.tf}</span>
                    <span className="text-[9px] text-term-muted">×{l.strength}</span>
                  </>
                }
                right={<span className={isRes ? 'text-bear' : 'text-bull'}>{fmtPrice(l.price)}</span>}
              />
            );
          })}
        </div>
      </div>

      {/* Order Blocks */}
      <div className="rounded-xl border border-term-edge bg-term-panel overflow-hidden">
        <div className="flex items-center gap-1.5 border-b border-term-edge px-3 py-2">
          <Box className="h-3.5 w-3.5 text-accent" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-term-dim">Order Blocks 5m / 15m / 1H / 4H</span>
        </div>
        <div className="divide-y divide-term-edge">
          {safeObs.length === 0 && <div className="px-3 py-2 text-[11px] text-term-muted">Sin OB activos</div>}
          {safeObs.map((o, i) => (
            <Row
              key={`${o.tf}-${o.direction}-${o.time}-${i}`}
              left={
                <>
                  <span className={`text-[10px] font-bold ${o.direction === 'bull' ? 'text-bull' : 'text-bear'}`}>
                    {o.direction === 'bull' ? 'BULL OB' : 'BEAR OB'}
                  </span>
                  <span className="text-[10px] text-term-muted">{o.tf}</span>
                  <span className="h-1.5 w-1.5 rounded-full bg-bull animate-pulse-fast" />
                </>
              }
              right={
                <span className="text-term-text">
                  {fmtPrice(o.low)}–{fmtPrice(o.high)}
                </span>
              }
            />
          ))}
        </div>
      </div>

      {/* Fair Value Gaps */}
      <div className="rounded-xl border border-term-edge bg-term-panel overflow-hidden">
        <div className="flex items-center gap-1.5 border-b border-term-edge px-3 py-2">
          <Flame className="h-3.5 w-3.5 text-accent" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-term-dim">Fair Value Gaps 5m / 15m / 1H / 4H</span>
        </div>
        <div className="divide-y divide-term-edge">
          {safeFvgs.length === 0 && <div className="px-3 py-2 text-[11px] text-term-muted">Sin FVG activos</div>}
          {safeFvgs.map((f, i) => (
            <Row
              key={`${f.tf}-${f.direction}-${f.time}-${i}`}
              left={
                <>
                  <span className={`text-[10px] font-bold ${f.direction === 'bull' ? 'text-bull' : 'text-bear'}`}>
                    {f.direction === 'bull' ? 'BULL FVG' : 'BEAR FVG'}
                  </span>
                  <span className="text-[10px] text-term-muted">{f.tf}</span>
                </>
              }
              right={
                <span className="text-term-text">
                  {fmtPrice(f.low)}–{fmtPrice(f.high)}
                </span>
              }
            />
          ))}
        </div>
      </div>
    </div>
  );
}
