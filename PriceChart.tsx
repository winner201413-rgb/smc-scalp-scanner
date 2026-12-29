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
    const id = `d-${Date.now()}`; const color = tool === 'fib' ? '#f0b90b' : '#3ea6ff'; const newDraw: Drawing = { id, tool, points: [pt], color }; if (tool === 'hline') { onDrawingsChange([...drawings, { ...newDraw, points: [{ x: 0, y: pt.y }, { x: data.length - 1, y: pt.y }] }]); setTool('cursor'); return; } setDrafting(newDraw); };  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => { if (!data.length) return; const svg = svgRef.current; if (!svg) return; const rect = svg.getBoundingClientRect(); if (!rect.width \vert{}\vert{} !rect.height) return; const sx = ((e.clientX - rect.left) / rect.width) * W; const sy = ((e.clientY - rect.top) / rect.height) * H; setHoverPrice(max - ((sy - padTop) / Math.max(1, innerH)) * (max - min)); setHoverX(sx); if (drafting) { const pt = fromScreen(sx, sy); setDrafting({ ...drafting, points: [...drafting.points, pt] }); } };  const handlePointerUp = () => { if (drafting) { if (drafting.points.length >= 2) { onDrawingsChange([...drawings, drafting]); } setDrafting(null); setTool('cursor'); } };  const clearDrawings = () => onDrawingsChange([]); const toggleIndicator = (id: string) => { setEnabledIndicators((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; }); };  const visibleIndicators = useMemo( () => (indicators ?? []).filter((l) => enabledIndicators.has(l.id)), [indicators, enabledIndicators], );  useEffect(() => { // noop }, [enabledIndicators]);  if (!data.length) { return ( <div className="rounded-xl border border-term-edge bg-term-panel p-3" style={{ height: H + 20 }}> <div className="text-[10px] uppercase tracking-wider text-term-muted">Gráfico · {tf}</div> <div className="mt-2 text-[11px] text-term-dim">Cargando velas…</div> </div> ); }  const lastCandle = data[data.length - 1]; const effectiveLive = Number.isFinite(livePrice) && livePrice > 0 ? livePrice : lastCandle.close; const liveY = yOf(effectiveLive); const liveUp = effectiveLive >= lastCandle.open;  const gridLines = Array.from({ length: 5 }, (_, i) => { const price = max - ((max - min) * i) / 4; return { y: yOf(price), price }; });  const closePath = data.map((c, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)}${yOf(c.close).toFixed(1)}`).join(' ');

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
                className={`px-
