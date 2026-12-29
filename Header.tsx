import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import type { Asset, Quote, Symbol } from '@/lib/binance';
import type { Direction } from '@/lib/smc';
import { fmtPrice, fmtPriceShort } from '@/lib/format';

interface HeaderProps {
  symbol: Symbol;
  onSymbolChange: (s: Symbol) => void;
  price: number;
  prevPrice: number;
  macroBias: Direction;
  bias4h: Direction;
  bias1h: Direction;
  soundOn: boolean;
  onToggleSound: () => void;
  updating: boolean;
}

function BiasBadge({ tf, bias }: { tf: string; bias: Direction }) {
  const cfg = {
    bull: { c: 'text-bull border-bull/40 bg-bull/10', t: 'ALC', I: TrendingUp },
    bear: { c: 'text-bear border-bear/40 bg-bear/10', t: 'BAJ', I: TrendingDown },
    range: { c: 'text-term-dim border-term-edge2 bg-term-panel2', t: 'RNG', I: Minus },
  }[bias];
  const I = cfg.I;
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold tracking-wider ${cfg.c}`}>
      <I className="h-3 w-3" />
      {tf} {cfg.t}
    </span>
  );
}

export default function Header({
  symbol,
  onSymbolChange,
  price,
  prevPrice,
  macroBias,
  bias4h,
  bias1h,
  soundOn,
  onToggleSound,
  updating,
}: HeaderProps) {
  const safePrice = Number.isFinite(price) && price > 0 ? price : 0;
  const safePrev = Number.isFinite(prevPrice) && prevPrice > 0 ? prevPrice : safePrice;
  const tickUp = safePrice >= safePrev;

  const asset: Asset = symbol.startsWith('XAU') ? 'XAU' : symbol.startsWith('ETH') ? 'ETH' : 'BTC';
  const quote: Quote = symbol.endsWith('USDC') ? 'USDC' : 'USDT';

  const assetCfg = {
    BTC: { logo: '₿', title: 'BTC SCALP' },
    ETH: { logo: 'Ξ', title: 'ETH SCALP' },
    XAU: { logo: 'Au', title: 'XAU SCALP' },
  }[asset];

  const macroCfg = {
    bull: { c: 'text-bull', t: 'ALCISTA', I: TrendingUp },
    bear: { c: 'text-bear', t: 'BAJISTA', I: TrendingDown },
    range: { c: 'text-term-dim', t: 'RANGO', I: Minus },
  }[macroBias];
  const MI = macroCfg.I;

  return (
    <header className="sticky top-0 z-30 safe-top border-b border-term-edge bg-term-bg/95 backdrop-blur-md no-select">
      <div className="mx-auto max-w-xl px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-accent/40 bg-accent/10">
              <span className="text-accent font-extrabold text-sm">{assetCfg.logo}</span>
            </div>
            <div className="leading-tight">
              <h1 className="text-[13px] font-bold tracking-tight text-term-text">
                {assetCfg.title} <span className="text-accent">SMC</span> SCANNER
              </h1>
              <p className="text-[9px] uppercase tracking-[0.18em] text-term-muted">Smart Money Concepts</p>
            </div>
          </div>
          <button
            onClick={onToggleSound}
            className={`flex h-8 items-center gap-1 rounded-lg border px-2 text-[10px] font-bold tracking-wider transition-colors ${
              soundOn ? 'border-accent/40 bg-accent/10 text-accent' : 'border-term-edge2 bg-term-panel2 text-term-dim'
            }`}
            aria-label="Toggle sound"
          >
            <span className={`h-2 w-2 rounded-full ${soundOn ? 'bg-accent animate-pulse-fast' : 'bg-term-muted'}`} />
            {soundOn ? 'SND ON' : 'SND OFF'}
          </button>
        </div>

        <div className="mt-3 flex items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex rounded-lg border border-term-edge2 overflow-hidden">
                {(['BTC', 'ETH', 'XAU'] as Asset[]).map((a) => (
                  <button
                    key={a}
                    onClick={() => onSymbolChange(`${a}${quote}` as Symbol)}
                    className={`px-2 py-1 text-[10px] font-bold tracking-wider transition-colors ${
                      asset === a ? 'bg-info/20 text-info' : 'bg-term-panel2 text-term-dim hover:text-term-text'
                    }`}
                  >
                    {a}
                  </button>
                ))}
              </div>
              <div className="flex rounded-lg border border-term-edge2 overflow-hidden">
                {(['USDT', 'USDC'] as Quote[]).map((q) => (
                  <button
                    key={q}
                    onClick={() => onSymbolChange(`${asset}${q}` as Symbol)}
                    className={`px-2 py-1 text-[10px] font-bold tracking-wider transition-colors ${
                      quote === q ? 'bg-info/20 text-info' : 'bg-term-panel2 text-term-dim hover:text-term-text'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
              <span className="text-[10px] text-term-muted tabular">{symbol}</span>
            </div>
            <div className={`mt-1.5 text-3xl font-extrabold tabular tracking-tight transition-colors ${tickUp ? 'text-bull' : 'text-bear'}`}>
              {safePrice > 0 ? fmtPrice(safePrice) : '—'}
              {updating && <span className="ml-2 inline-block h-2 w-2 animate-pulse-fast rounded-full bg-info align-middle" />}
            </div>
            <div className="text-[10px] text-term-muted tabular">
              {safePrice > 0 ? `$${fmtPriceShort(safePrice)}` : '—'}
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className={`flex items-center gap-1 text-[11px] font-bold ${macroCfg.c}`}>
              <MI className="h-3.5 w-3.5" />
              {macroCfg.t}
            </span>
            <div className="flex gap-1">
              <BiasBadge tf="4H" bias={bias4h} />
              <BiasBadge tf="1H" bias={bias1h} />
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
