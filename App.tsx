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
