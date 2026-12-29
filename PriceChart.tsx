import { useMemo, useRef, useState, useCallback, useEffect } from 'react';
import { Pencil, Trash2, MousePointer2, Minus, TrendingUp, Spline, Ruler, X, ChevronDown, Activity } from 'lucide-react';
import type { Candle } from './binance';
import type { KeyLevel, OrderBlock, FairValueGap, ChartTF } from './smc';
import type { IndicatorLine } from './indicators';
import { INDICATOR_OPTIONS } from './indicators';
import type { DrawTool, Drawing } from './drawing';
import { fmtPrice } from './format';

interface PriceChartProps {
  candles: Candle[];
  livePrice: number;
  keyLevels: KeyLevel[];
  orderBlocks?: OrderBlock[];
  fvgs?: FairValueGap[];
  tf: ChartTF;
  onTfChange: (tf: ChartTF) => void;
  indicators: IndicatorLine[];
  drawings: Drawing[];
  onDrawingsChange: (d: Drawing[]) => void;
  height?: number;
}

const TOOLS: { id: DrawTool; label: string; icon: React.ElementType }[] = [
  { id: 'cursor', label: 'Cursor', icon: MousePointer2 },
  { id: 'trendline', label: 'Línea de tendencia', icon: TrendingUp },
  { id: 'hline', label: 'Línea horizontal', icon: Minus },
  { id: 'ray', label: 'Rayo', icon: Spline },
  { id: 'fib', label: 'Fibonacci', icon: Ruler },
];

const TF_OPTIONS: ChartTF[] = ['1m', '5m', '15m', '1h', '4h'];

const safePrice = (v: number) => (Number.isFinite(v) && v > 0 ? fmtPrice(v) : '—');

export default function PriceChart({
  candles,
  livePrice,
  keyLevels,
  orderBlocks = [],
  fvgs = [],
  tf,
  onTfChange,
  indicators,
  drawings,
  onDrawingsChange,
  height = 320,
}: PriceChartProps) {
  const W = 760;
  const H = height;
  const padTop = 10;
  const padBottom = 24;
  const padLeft = 6;
  const padRight = 64;

  const [tool, setTool] = useState<DrawTool>('cursor');
  const [showIndicators, setShowIndicators] = useState(false);
  const [enabledIndicators, setEnabledIndicators] = useState<Set<string>>(() => {
    const s = new Set<string>();
    INDICATOR_OPTIONS.filter((o) => o.enabled).forEach((o) => s.add(o.id));
    return s;
  });
  const [drafting, setDrafting] = useState<Drawing | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverPrice, setHoverPrice] = useState<number | null>(null);
  const [hoverX, setHoverX] = useState<number | null>(null);

  const visibleCount = tf === '4h' ? 80 : tf === '1h' ? 90 : 60;
  const data = useMemo(() => (Array.isArray(candles) ? candles.slice(-visibleCount) : []), [candles, visibleCount]);

  const { min, max, candleW, innerW, innerH } = useMemo(() => {
    if (!data.length) return { min: 0, max: 0, candleW: 0, innerW: 0, innerH: 0 };
    let lo = Math.min(...data.map((c) => c.low));
    let hi = Math.max(...data.map((c) => c.high));
    if (Number.isFinite(livePrice) && livePrice > 0) {
      lo = Math.min(lo, livePrice);
      hi = Math.max(hi, livePrice);
    }
    for (const l of keyLevels ?? []) {
      if (Number.isFinite(l.price) && l.price > 0) {
        lo = Math.min(lo, l.price);
        hi = Math.max(hi, l.price);
      }
    }
    const pad = (hi - lo) * 0.08 || Math.max(hi * 0.001, 0.01);
    lo -= pad;
    hi += pad;
    const iw = W - padLeft - padRight;
    const ih = H - padTop - padBottom;
    const cw = iw / Math.max(1, data.length);
    return { min: lo, max: hi, candleW: cw, innerW: iw, innerH: ih };
  }, [data, livePrice, keyLevels, H]);

  const yOf = useCallback(
    (price: number) => {
      const span = max - min;
      if (!Number.isFinite(span) || span === 0) return padTop + innerH / 2;
      return padTop + (1 - (price - min) / span) * innerH;
    },
    [min, max, innerH],
  );
  const xOf = useCallback((i: number) => padLeft + i * candleW + candleW / 2, [candleW]);

  const toScreen = useCallback((pt: { x: number; y: number }) => ({ x: xOf(pt.x), y: yOf(pt.y) }), [xOf, yOf]);
  const fromScreen = useCallback(
    (sx: number, sy: number) => {
      const i = Math.max(0, Math.min(data.length - 1, Math.round((sx - padLeft - candleW / 2) / Math.max(1, candleW))));
      const price = max - ((sy - padTop) / Math.max(1, innerH)) * (max - min);
      return { x: i, y: price };
    },
    [data.length, candleW, min, max, innerH],
  );

  const maxVol = useMemo(() => Math.max(...data.map((c) => c.volume || 0), 1), [data]);
  const volH = padBottom - 4;

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (tool === 'cursor' || !data.length) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const sx = ((e.clientX - rect.left) / rect.width) * W;
    const sy = ((e.clientY - rect.top) / rect.height) * H;
    const pt = fromScreen(sx, sy);
    const id = `d-${Date.now()}`;
    const color = tool === 'fib' ? '#f0b90b' : '#3ea6ff';
    const newDraw: Drawing = { id, tool, points: [pt], color };
    if (tool === 'hline') {
      onDrawingsChange([...drawings, { ...newDraw, points: [{ x: 0, y: pt.y }, { x: data.length - 1, y: pt.y }] }]);
      setTool('cursor');
      return;
    }
    setDrafting(newDraw);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!data.length) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const sx = ((e.clientX - rect.left) / rect.width) * W;
    const sy = ((e.clientY - rect.top) / rect.height) * H;
    setHoverPrice(max - ((sy - padTop) / Math.max(1, innerH)) * (max - min));
    setHoverX(sx);
    if (drafting) {
      const pt = fromScreen(sx, sy);
      setDrafting({ ...drafting, points: [...drafting.points, pt] });
    }
  };

  const handlePointerUp = () => {
    if (drafting) {
      if (drafting.points.length >= 2) {
        onDrawingsChange([...drawings, drafting]);
      }
      setDrafting(null);
      setTool('cursor');
    }
  };

  const clearDrawings = () => onDrawingsChange([]);
  const toggleIndicator = (id: string) => {
    setEnabledIndicators((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const visibleIndicators = useMemo(
    () => (indicators ?? []).filter((l) => enabledIndicators.has(l.id)),
    [indicators, enabledIndicators],
  );

  useEffect(() => {
    // noop
  }, [enabledIndicators]);

  if (!data.length) {
    return (
      <div className="rounded-xl border border-term-edge bg-term-panel p-3" style={{ height: H + 20 }}>
        <div className="text-[10px] uppercase tracking-wider text-term-muted">Gráfico · {tf}</div>
        <div className="mt-2 text-[11px] text-term-dim">Cargando velas…</div>
      </div>
    );
  }

  const lastCandle = data[data.length - 1];
  const effectiveLive = Number.isFinite(livePrice) && livePrice > 0 ? livePrice : lastCandle.close;
  const liveY = yOf(effectiveLive);
  const liveUp = effectiveLive >= lastCandle.open;

  const gridLines = Array.from({ length: 5 }, (_, i) => {
    const price = max - ((max - min) * i) / 4;
    return { y: yOf(price), price };
  });

  const closePath = data.map((c, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(c.close).toFixed(1)}`).join(' ');

  const renderDrawing = (d: Drawing, isDraft = false) => {
    if (d.points.length < 1) return null;
    const p1 = toScreen(d.points[0]);
    const p2 = d.points[1] ? toScreen(d.points[1]) : null;

    if (d.tool === 'hline') {
      const y = yOf(d.points[0].y);
      return <line key={d.id} x1={padLeft} y1={y} x2={padLeft + innerW} y2={y} stroke={d.color} strokeWidth="1" strokeDasharray="4 3" opacity={isDraft ? 0.5 : 0.8} />;
    }

    if (!p2) return null;

    if (d.tool === 'trendline') {
      return <line key={d.id} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={d.color} strokeWidth="1.2" opacity={isDraft ? 0.5 : 0.9} />;
    }

    if (d.tool === 'ray') {
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      return <line key={d.id} x1={p1.x} y1={p1.y} x2={p2.x + dx * 10} y2={p2.y + dy * 10} stroke={d.color} strokeWidth="1.2" opacity={isDraft ? 0.5 : 0.9} />;
    }

    if (d.tool === 'fib') {
      const lo = Math.min(d.points[0].y, d.points[1].y);
      const hi = Math.max(d.points[0].y, d.points[1].y);
      const range = hi - lo || 1;
      const levels = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
      const fibColors = ['#ff5277', '#ff8c5a', '#f0b90b', '#16e088', '#3ea6ff', '#b98aff', '#ff5277'];
      return (
        <g key={d.id}>
          {levels.map((lv, i) => {
            const price = hi - range * lv;
            const y = yOf(price);
            return (
              <g key={i}>
                <line x1={padLeft} y1={y} x2={padLeft + innerW} y2={y} stroke={fibColors[i]} strokeWidth="0.5" strokeDasharray="3 2" opacity={isDraft ? 0.4 : 0.6} />
                <text x={padLeft + 2} y={y - 1} fill={fibColors[i]} fontSize="6" fontFamily="monospace">
                  {(lv * 100).toFixed(1)}%
                </text>
              </g>
            );
          })}
        </g>
      );
    }

    return null;
  };

  const hoverY = hoverPrice !== null ? yOf(hoverPrice) : null;

  return (
    <div className="rounded-xl border border-term-edge bg-term-panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-term-edge px-2 py-1.5">
        <div className="flex items-center gap-1">
          <div className="flex rounded-md border border-term-edge2 overflow-hidden">
            {TF_OPTIONS.map((t) => (
              <button
                key={t}
                onClick={() => onTfChange(t)}
                className={`px-2 py-1 text-[10px] font-bold tracking-wider transition-colors ${
                  tf === t ? 'bg-info/20 text-info' : 'bg-term-panel2 text-term-dim hover:text-term-text'
                }`}
              >
                {t.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1">
          {TOOLS.map((t) => {
            const I = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTool(t.id)}
                className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                  tool === t.id ? 'bg-accent/20 text-accent' : 'bg-term-panel2 text-term-dim hover:text-term-text'
                }`}
                aria-label={t.label}
                title={t.label}
              >
                <I className="h-3.5 w-3.5" />
              </button>
            );
          })}
          <button
            onClick={clearDrawings}
            className="flex h-7 w-7 items-center justify-center rounded-md bg-term-panel2 text-term-dim hover:text-bear"
            aria-label="Borrar dibujos"
            title="Borrar dibujos"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <div className="relative">
            <button
              onClick={() => setShowIndicators((v) => !v)}
              className={`flex h-7 items-center gap-1 rounded-md px-2 text-[10px] font-bold tracking-wider transition-colors ${
                showIndicators ? 'bg-accent/20 text-accent' : 'bg-term-panel2 text-term-dim hover:text-term-text'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              IND
              <ChevronDown className="h-3 w-3" />
            </button>
            {showIndicators && (
              <div className="absolute right-0 top-8 z-20 w-40 rounded-lg border border-term-edge bg-term-panel p-1.5 shadow-xl">
                <div className="flex items-center justify-between px-1 pb-1">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-term-muted">Indicadores</span>
                  <button onClick={() => setShowIndicators(false)}>
                    <X className="h-3 w-3 text-term-dim" />
                  </button>
                </div>
                {INDICATOR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => toggleIndicator(opt.id)}
                    className="flex w-full items-center justify-between rounded px-1.5 py-1.5 text-[10px] hover:bg-term-panel2"
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ background: opt.color }} />
                      <span className="text-term-text">{opt.label}</span>
                    </span>
                    <span className={`text-[9px] font-bold ${enabledIndicators.has(opt.id) ? 'text-accent' : 'text-term-muted'}`}>
                      {enabledIndicators.has(opt.id) ? 'ON' : 'OFF'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between px-2 py-1">
        <span className="text-[10px] font-bold uppercase tracking-wider text-term-dim">{tf.toUpperCase()}</span>
        <div className="flex items-center gap-2 text-[10px] tabular">
          {hoverPrice !== null && hoverX !== null && hoverX > padLeft && hoverX < padLeft + innerW ? (
            <span className="text-term-text font-bold">{safePrice(hoverPrice)}</span>
          ) : (
            <span className={`font-bold ${liveUp ? 'text-bull' : 'text-bear'}`}>{safePrice(effectiveLive)}</span>
          )}
          {tool !== 'cursor' && (
            <span className="flex items-center gap-1 text-accent">
              <Pencil className="h-3 w-3" />
              {tool}
            </span>
          )}
        </div>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full select-none"
        style={{ display: 'block', cursor: 'crosshair' }}
        preserveAspectRatio="none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          setHoverPrice(null);
          setHoverX(null);
          handlePointerUp();
        }}
      >
        <defs>
          <linearGradient id="chartFill2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(62,166,255,0.12)" />
            <stop offset="100%" stopColor="rgba(62,166,255,0)" />
          </linearGradient>
        </defs>

        {gridLines.map((g, i) => (
          <g key={i}>
            <line x1={padLeft} y1={g.y} x2={padLeft + innerW} y2={g.y} stroke="#1a212c" strokeWidth="0.5" strokeDasharray="2 3" />
            <text x={padLeft + innerW + 4} y={g.y + 3} fill="#4a5868" fontSize="6.5" fontFamily="monospace">
              {safePrice(g.price)}
            </text>
          </g>
        ))}

        <path
          d={`${closePath} L ${xOf(data.length - 1).toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${padLeft.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`}
          fill="url(#chartFill2)"
        />
        <path d={closePath} fill="none" stroke="#3ea6ff" strokeWidth="0.6" opacity="0.3" />

        {orderBlocks.map((ob, i) => {
          const obIdx = data.findIndex((c) => c.openTime === ob.time);
          const startI = obIdx >= 0 ? obIdx : 0;
          const x = xOf(startI);
          const yHi = yOf(ob.high);
          const yLo = yOf(ob.low);
          const color = ob.direction === 'bull' ? 'rgba(22,224,136,0.10)' : 'rgba(255,82,119,0.10)';
          const stroke = ob.direction === 'bull' ? 'rgba(22,224,136,0.5)' : 'rgba(255,82,119,0.5)';
          return (
            <g key={`ob-${i}`}>
              <rect x={x - candleW * 2} y={yHi} width={Math.max(1, innerW - x + candleW * 2)} height={Math.max(1, yLo - yHi)} fill={color} stroke={stroke} strokeWidth="0.4" strokeDasharray="2 2" />
              <text x={x - candleW * 2 + 2} y={yHi + 6} fill={ob.direction === 'bull' ? '#16e088' : '#ff5277'} fontSize="6" fontFamily="monospace">
                OB {ob.tf}
              </text>
            </g>
          );
        })}

        {fvgs.map((f, i) => {
          const fIdx = data.findIndex((c) => c.openTime === f.time);
          const startI = fIdx >= 0 ? fIdx : 0;
          const x = xOf(startI);
          const yHi = yOf(f.high);
          const yLo = yOf(f.low);
          const color = f.direction === 'bull' ? 'rgba(62,166,255,0.08)' : 'rgba(185,138,255,0.08)';
          const stroke = f.direction === 'bull' ? 'rgba(62,166,255,0.4)' : 'rgba(185,138,255,0.4)';
          return (
            <g key={`fvg-${i}`}>
              <rect x={x - candleW} y={yHi} width={Math.max(1, innerW - x + candleW)} height={Math.max(1, yLo - yHi)} fill={color} stroke={stroke} strokeWidth="0.4" strokeDasharray="1 2" />
              <text x={x - candleW + 2} y={yHi + 6} fill={f.direction === 'bull' ? '#3ea6ff' : '#b98aff'} fontSize="6" fontFamily="monospace">
                FVG {f.tf}
              </text>
            </g>
          );
        })}

        {keyLevels.slice(0, 6).map((l, i) => {
          const y = yOf(l.price);
          if (y < padTop || y > padTop + innerH) return null;
          const isRes = l.type === 'resistance';
          return (
            <g key={`kl-${i}`}>
              <line x1={padLeft} y1={y} x2={padLeft + innerW} y2={y} stroke={isRes ? '#ff5277' : '#16e088'} strokeWidth="0.5" strokeDasharray="4 2" opacity="0.3" />
              <text x={padLeft + innerW + 4} y={y + 3} fill={isRes ? '#a8334f' : '#0c8f54'} fontSize="6" fontFamily="monospace">
                {safePrice(l.price)}
              </text>
            </g>
          );
        })}

        {visibleIndicators.map((line, li) => {
          const pts = line.points.filter((p) => p.x >= 0 && p.x < data.length && Number.isFinite(p.y));
          if (pts.length < 2) return null;
          const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.x).toFixed(1)} ${yOf(p.y).toFixed(1)}`).join(' ');
          return <path key={`ind-${li}`} d={path} fill="none" stroke={line.color} strokeWidth="0.8" opacity="0.85" />;
        })}

        {data.map((c, i) => {
          const x = xOf(i);
          const vh = ((c.volume || 0) / maxVol) * volH;
          const bullish = c.close >= c.open;
          return (
            <rect
              key={`vol-${i}`}
              x={x - Math.max(1, candleW * 0.3)}
              y={padTop + innerH + 2}
              width={Math.max(1, candleW * 0.6)}
              height={Math.max(0.5, vh)}
              fill={bullish ? 'rgba(22,224,136,0.25)' : 'rgba(255,82,119,0.25)'}
            />
          );
        })}

        {data.map((c, i) => {
          const x = xOf(i);
          const bodyW = Math.max(1, candleW * 0.62);
          const yOpen = yOf(c.open);
          const yClose = yOf(c.close);
          const yHigh = yOf(c.high);
          const yLow = yOf(c.low);
          const bullish = c.close >= c.open;
          const color = bullish ? '#16e088' : '#ff5277';
          const bodyTop = Math.min(yOpen, yClose);
          const bodyH = Math.max(1, Math.abs(yClose - yOpen));
          return (
            <g key={`c-${i}`}>
              <line x1={x} y1={yHigh} x2={x} y2={yLow} stroke={color} strokeWidth="0.6" opacity="0.8" />
              <rect x={x - bodyW / 2} y={bodyTop} width={bodyW} height={bodyH} fill={color} opacity="0.9" rx="0.5" />
            </g>
          );
        })}

        {drawings.map((d) => renderDrawing(d))}
        {drafting && renderDrawing(drafting, true)}

        <line x1={padLeft} y1={liveY} x2={padLeft + innerW} y2={liveY} stroke={liveUp ? '#16e088' : '#ff5277'} strokeWidth="0.7" strokeDasharray="3 2" />
        <rect x={padLeft + innerW} y={liveY - 5} width={padRight - 2} height={10} rx="2" fill={liveUp ? '#16e088' : '#ff5277'} />
        <text x={padLeft + innerW + 4} y={liveY + 2.5} fill="#05070a" fontSize="6.5" fontFamily="monospace" fontWeight="bold">
          {safePrice(effectiveLive)}
        </text>
        {hoverPrice !== null && hoverX !== null && hoverY !== null && hoverX > padLeft && hoverX < padLeft + innerW && (
          <g>
            <line x1={hoverX} y1={padTop} x2={hoverX} y2={padTop + innerH} stroke="#64748b" strokeWidth="0.5" strokeDasharray="2 2" />
            <line x1={padLeft} y1={hoverY} x2={padLeft + innerW} y2={hoverY} stroke="#64748b" strokeWidth="0.5" strokeDasharray="2 2" />
            <rect x={padLeft + innerW} y={hoverY - 5} width={padRight - 2} height={10} rx="2" fill="#334155" />
            <text x={padLeft + innerW + 4} y={hoverY + 2.5} fill="#f8fafc" fontSize="6.5" fontFamily="monospace">
              {safePrice(hoverPrice)}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
