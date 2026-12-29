import { Component, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Zap, Settings, X } from 'lucide-react';
import type { Symbol, Candle } from './binance';
import { fetchAll, fetchTicker, fetchKlines } from './binance';
import { analyze, type AnalysisResult, type ChartTF } from './smc';
import { buildIndicatorLines, type IndicatorId } from './indicators';
import type { Drawing } from './drawing';
import { playSignalAlert, primeAudio } from './sound';
import {
  loadSignals,
  saveSignals,
  addSignal,
  refreshStatuses,
  archiveSignal,
  archiveAllClosed,
  clearSignals,
  type StoredSignal,
} from './signalStore';
import SignalHistory from './SignalHistory';
import Header from './Header';
import SignalCard from './SignalCard';
import VolumeDeltaPanel from './VolumeDeltaPanel';
import LevelsTable from './LevelsTable';
import PriceChart from './PriceChart';
import { fmtTimeAgo } from './format';

const ANALYZE_MS = 10000;

const TF_TO_INTERVAL: Record<ChartTF, '1m' | '5m' | '15m' | '1h' | '4h'> = {
  '1m': '1m',
  '5m': '5m',
  '15m': '15m',
  '1h': '1h',
  '4h': '4h',
};

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class SafeBoundary extends Component<{ children: ReactNode; onReset: () => void }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(err: Error): ErrorBoundaryState {
    return { hasError: true, message: err?.message || 'Error de renderizado' };
  }

  componentDidCatch(err: Error) {
    console.error('Scanner render error:', err);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-xl border border-bear/40 bg-bear/5 p-4 text-center space-y-2">
          <p className="text-[11px] font-bold text-bear">Se evitó una pantalla en negro</p>
          <p className="text-[11px] text-term-dim">{this.state.message}</p>
          <button
            onClick={() => {
              this.setState({ hasError: false, message: '' });
              this.props.onReset();
            }}
            className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-[11px] font-bold text-accent"
          >
            Volver a BTCUSDT
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [symbol, setSymbol] = useState<Symbol>('BTCUSDT');
  const [soundOn, setSoundOn] = useState(false);
  const [tolerancePct, setTolerancePct] = useState(0.35);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [chartCandles, setChartCandles] = useState<Candle[]>([]);
  const [chartTf, setChartTf] = useState<ChartTF>('15m');
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [enabledIndicators] = useState<IndicatorId[]>(['ema21']);
  const [livePrice, setLivePrice] = useState(0);
  const [prevPrice, setPrevPrice] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [countdown, setCountdown] = useState(ANALYZE_MS / 1000);
  const [showSettings, setShowSettings] = useState(false);
  const [storedSignals, setStoredSignals] = useState<StoredSignal[]>(() => loadSignals());

  const abortRef = useRef<AbortController | null>(null);
  const chartAbortRef = useRef<AbortController | null>(null);
  const tickerAbortRef = useRef<AbortController | null>(null);
  const lastSignalKeyRef = useRef<string>('');
  const soundRef = useRef(false);
  soundRef.current = soundOn;
  const symbolRef = useRef(symbol);
  symbolRef.current = symbol;
  const chartTfRef = useRef(chartTf);
  chartTfRef.current = chartTf;
  const analysisRunningRef = useRef(false);

  useEffect(() => {
    saveSignals(storedSignals);
  }, [storedSignals]);

  const runAnalysis = useCallback(
    async (sym: Symbol) => {
      if (analysisRunningRef.current) return;
      analysisRunningRef.current = true;
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      setUpdating(true);

      try {
        const data = await fetchAll(sym, ac.signal);
        if (ac.signal.aborted || symbolRef.current !== sym) return;
        const result = analyze(data, { tolerancePct });
        if (ac.signal.aborted || symbolRef.current !== sym) return;

        setError(null);
        setAnalysis(result);
        if (Number.isFinite(data.price) && data.price > 0) {
          setLivePrice(data.price);
          setPrevPrice((p) => (p === 0 ? data.price : result.price || data.price));
        }

        if (result.signal.active) {
          const key = `${sym}-${result.signal.direction}-${result.signal.entry.toFixed(0)}-${result.signal.stop.toFixed(0)}-${result.signal.takeProfit.toFixed(0)}`;
          if (key !== lastSignalKeyRef.current) {
            lastSignalKeyRef.current = key;
            if (soundRef.current) playSignalAlert(result.signal.direction);
          }
          setStoredSignals((prev) => addSignal(prev, result.signal, sym).list);
        } else {
          lastSignalKeyRef.current = '';
        }
      } catch (e) {
        if ((e as Error).name !== 'AbortError' && symbolRef.current === sym) {
          setError((e as Error).message || `Sin datos en Binance Futuros para ${sym}`);
        }
      } finally {
        analysisRunningRef.current = false;
        setUpdating(false);
        setLoading(false);
        setCountdown(ANALYZE_MS / 1000);
      }
    },
    [tolerancePct],
  );

  const fetchChartCandles = useCallback(async (sym: Symbol, tf: ChartTF) => {
    chartAbortRef.current?.abort();
    const ac = new AbortController();
    chartAbortRef.current = ac;
    try {
      const candles = await fetchKlines(sym, TF_TO_INTERVAL[tf], 200, ac.signal);
      if (!ac.signal.aborted && symbolRef.current === sym && Array.isArray(candles) && candles.length > 0) {
        setChartCandles(candles);
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        // Conserva las velas anteriores para no vaciar el gráfico
      }
    }
  }, []);

  const indicatorLines = useMemo(
    () => buildIndicatorLines(enabledIndicators, chartCandles),
    [enabledIndicators, chartCandles],
  );

  useEffect(() => {
    setLoading(true);
    setError(null);
    setCountdown(ANALYZE_MS / 1000);
    void runAnalysis(symbol);
    void fetchChartCandles(symbol, chartTf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, tolerancePct]);

  useEffect(() => {
    void fetchChartCandles(symbol, chartTf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartTf]);

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      if (cancelled) return;
      tickerAbortRef.current?.abort();
      const ac = new AbortController();
      tickerAbortRef.current = ac;
      try {
        const sym = symbolRef.current;
        const { price } = await fetchTicker(sym, ac.signal);
        if (cancelled || symbolRef.current !== sym) return;
        if (Number.isFinite(price) && price > 0) {
          setLivePrice((prev) => {
            if (prev > 0) setPrevPrice(prev);
            return price;
          });
        }
      } catch (e) {
        if ((e as Error).name !== 'AbortError') {
          // no-op
        }
      }
    };
    void tick();
    const interval = setInterval(tick, 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
      tickerAbortRef.current?.abort();
    };
  }, [symbol]);

  useEffect(() => {
    const tick = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          void runAnalysis(symbolRef.current);
          return ANALYZE_MS / 1000;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(tick);
  }, [runAnalysis]);

  useEffect(() => {
    const tick = setInterval(() => {
      void fetchChartCandles(symbolRef.current, chartTfRef.current);
    }, 30000);
    return () => clearInterval(tick);
  }, [fetchChartCandles]);

  useEffect(() => {
    if (livePrice <= 0) return;
    setStoredSignals((prev) => {
      const next = refreshStatuses(prev, livePrice);
      return next.some((s, i) => s !== prev[i]) ? next : prev;
    });
  }, [livePrice]);

  const handleSymbolChange = (s: Symbol) => {
    if (s === symbol) return;
    setSymbol(s);
  };

  const handleTfChange = (tf: ChartTF) => {
    if (tf === chartTf) return;
    setChartTf(tf);
  };

  const handleToggleSound = () => {
    primeAudio();
    setSoundOn((v) => !v);
  };

  const handleRefresh = () => {
    primeAudio();
    void runAnalysis(symbol);
    void fetchChartCandles(symbol, chartTf);
  };

  const handleArchive = (id: string) => {
    setStoredSignals((prev) => archiveSignal(prev, id));
  };

  const handleArchiveAllClosed = () => {
    setStoredSignals((prev) => archiveAllClosed(prev));
  };

  const handleClearOld = () => {
    setStoredSignals((prev) => clearSignals(prev));
  };

  const a = analysis;
  const bias4h = a?.trends?.['4h']?.bias ?? 'range';
  const bias1h = a?.trends?.['1h']?.bias ?? 'range';
  const displayPrice = livePrice > 0 ? livePrice : a?.price ?? 0;

  return (
    <div className="min-h-screen bg-term-bg bg-grid text-term-text">
      <Header
        symbol={symbol}
        onSymbolChange={handleSymbolChange}
        price={displayPrice}
        prevPrice={prevPrice}
        macroBias={a?.macroBias ?? 'range'}
        bias4h={bias4h}
        bias1h={bias1h}
        soundOn={soundOn}
        onToggleSound={handleToggleSound}
        updating={updating}
      />

      <main className="mx-auto max-w-xl px-4 py-4 pb-28 space-y-4">
        <SafeBoundary onReset={() => setSymbol('BTCUSDT')}>
          {loading && !a && (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-accent/30 bg-accent/5">
                <RefreshCw className="h-6 w-6 text-accent animate-spin" />
              </div>
              <p className="text-[11px] uppercase tracking-wider text-term-muted animate-scan">
                Descargando velas de Binance…
              </p>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-bear/40 bg-bear/5 p-4">
              <p className="text-[11px] font-bold text-bear">Aviso de conexión ({symbol})</p>
              <p className="mt-1 text-[11px] text-term-dim">{error}</p>
              <div className="mt-2 flex gap-2">
                <button
                  onClick={handleRefresh}
                  className="rounded-lg border border-bear/40 bg-bear/10 px-3 py-1.5 text-[11px] font-bold text-bear"
                >
                  Reintentar
                </button>
                {symbol !== 'BTCUSDT' && (
                  <button
                    onClick={() => setSymbol('BTCUSDT')}
                    className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-[11px] font-bold text-accent"
                  >
                    Volver a BTCUSDT
                  </button>
                )}
              </div>
            </div>
          )}

          {a && (
            <>
              <PriceChart
                candles={chartCandles}
                livePrice={displayPrice}
                keyLevels={a.keyLevels ?? []}
                orderBlocks={(a.orderBlocks ?? []).filter((o) => o.tf === chartTf)}
                fvgs={(a.fvgs ?? []).filter((f) => f.tf === chartTf)}
                tf={chartTf}
                onTfChange={handleTfChange}
                indicators={indicatorLines}
                drawings={drawings}
                onDrawingsChange={setDrawings}
              />

              <SignalCard signal={a.signal} updatedAt={a.fetchedAt} />

              <SignalHistory
                signals={storedSignals}
                livePrice={displayPrice}
                onArchive={handleArchive}
                onArchiveAllClosed={handleArchiveAllClosed}
                onClearOld={handleClearOld}
              />

              <VolumeDeltaPanel
                delta={a.delta ?? []}
                deltaSummary={a.deltaSummary}
                risingBull={a.deltaRisingBull}
                risingBear={a.deltaRisingBear}
              />

              <LevelsTable
                keyLevels={a.keyLevels ?? []}
                orderBlocks={a.orderBlocks ?? []}
                fvgs={a.fvgs ?? []}
                price={displayPrice}
              />

              {(() => {
                const filtered = (a.confluenceMatches ?? []).filter(
                  (m) => m.tf === '1m' || m.tf === '15m' || m.tf === '5m',
                );
                if (filtered.length === 0) return null;
                return (
                  <div className="rounded-xl border border-accent/30 bg-accent/5 p-3">
                    <div className="flex items-center gap-1.5">
                      <Zap className="h-3.5 w-3.5 text-accent" />
                      <span className="text-[10px] font-bold uppercase tracking-wider text-accent">
                        Zonas de Alta Confluencia ({filtered.length})
                      </span>
                    </div>
                    <div className="mt-2 space-y-1">
                      {filtered.slice(0, 6).map((m, i) => {
                        const zone = m.ob
                          ? `OB ${m.ob.direction === 'bull' ? 'alcista' : 'bajista'} ${m.tf}`
                          : m.fvg
                            ? `FVG ${m.fvg.direction === 'bull' ? 'alcista' : 'bajista'} ${m.tf}`
                            : `Zona ${m.tf}`;
                        const ref = m.keyLevel
                          ? `${m.keyLevel.type === 'support' ? 'Soporte' : 'Resistencia'} ${m.keyLevel.tf}`
                          : `Tendencia ${m.trend?.bias === 'bull' ? 'alcista' : 'bajista'} ${m.trend ? (m.trend.startIdx === 0 ? '4H' : '1H') : ''}`;
                        const midPrice = m.ob
                          ? (m.ob.high + m.ob.low) / 2
                          : m.fvg
                            ? (m.fvg.high + m.fvg.low) / 2
                            : displayPrice;
                        return (
                          <div key={i} className="flex items-center justify-between text-[10px]">
                            <span className="text-term-dim">
                              <span className={m.inside ? 'text-accent font-bold' : 'text-term-text'}>{zone}</span>
                              <span className="text-term-muted">
                                {' '}
                                · {ref} · {m.distancePct.toFixed(2)}%
                              </span>
                            </span>
                            <span className="tabular font-bold text-term-text">{midPrice.toFixed(0)}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              <div className="pt-2 text-center text-[9px] text-term-muted">
                Precio: tiempo real · Análisis SMC cada {ANALYZE_MS / 1000}s · {a.fetchedAt ? fmtTimeAgo(a.fetchedAt) : '—'}
              </div>
            </>
          )}
        </SafeBoundary>
      </main>

      <div className="fixed bottom-0 left-0 right-0 z-30 safe-bottom border-t border-term-edge bg-term-bg/95 backdrop-blur-md no-select">
        <div className="mx-auto max-w-xl px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-[10px] text-term-muted">
            <span className={`h-2 w-2 rounded-full ${updating ? 'bg-info animate-pulse-fast' : 'bg-bull animate-pulse-fast'}`} />
            <span className="tabular">
              {updating ? 'Analizando…' : `Análisis en: ${countdown}s · precio live`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowSettings(true)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-term-edge2 bg-term-panel2 text-term-dim active:scale-95 transition-transform"
              aria-label="Configuración"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              onClick={handleRefresh}
              disabled={updating}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/10 px-4 text-[11px] font-bold tracking-wider text-accent active:scale-95 transition-transform disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${updating ? 'animate-spin' : ''}`} />
              ACTUALIZAR
            </button>
          </div>
        </div>
      </div>

      {showSettings && (
        <div
          className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in"
          onClick={() => setShowSettings(false)}
        >
          <div
            className="w-full max-w-xl rounded-t-2xl sm:rounded-2xl border border-term-edge bg-term-panel p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold tracking-wide text-term-text">Configuración</h2>
              <button onClick={() => setShowSettings(false)} className="text-term-dim">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-term-dim">
                    Tolerancia de confluencia
                  </label>
                  <span className="text-sm font-bold tabular text-accent">{tolerancePct.toFixed(2)}%</span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={1.5}
                  step={0.05}
                  value={tolerancePct}
                  onChange={(e) => setTolerancePct(Number(e.target.value))}
                  className="w-full accent-accent"
                />
                <p className="mt-1 text-[10px] text-term-muted">
                  Distancia máxima (%) entre OB/FVG (5m|15m|1h|4h) y nivel (15m|1h|4H) para considerar confluencia.
                </p>
              </div>

              <div className="rounded-lg border border-term-edge bg-term-panel2 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-term-dim mb-1">Herramientas del gráfico</p>
                <p className="text-[10px] leading-relaxed text-term-muted">
                  En el gráfico puedes cambiar la temporalidad (5m, 15m, 1h, 4h), dibujar líneas de tendencia, líneas horizontales, rayos y Fibonacci. También puedes activar indicadores: EMA 9/21/50, SMA 200, VWAP y Bandas de Bollinger.
                </p>
              </div>

              <div className="rounded-lg border border-term-edge bg-term-panel2 p-3">
                <p className="text-[10px] leading-relaxed text-term-muted">
                  Esta herramienta analiza datos públicos de Binance en tiempo real aplicando conceptos de Smart Money Concepts. No constituye asesoramiento financiero. Operar con apalancamiento implica riesgo de pérdida total.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
const sig = result?.signal;
if (sig?.active) {
  const key = `${sym}-${sig.direction}-${(sig.entry ?? 0).toFixed(0)}-${(sig.stop ?? 0).toFixed(0)}-${(sig.takeProfit ?? 0).toFixed(0)}`;
  if (key !== lastSignalKeyRef.current) {
    lastSignalKeyRef.current = key;
    if (soundRef.current) playSignalAlert(sig.direction);
  }
  setStoredSignals((prev) => addSignal(prev, sig, sym).list);
} else {
  lastSignalKeyRef.current = '';
}
