import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchStockChart,
  POPULAR_STOCKS,
  searchStockSymbols,
  type StockChartData,
  type StockSearchResult,
  type StockTimeRange,
} from '../services/stockMarketService';
import type {
  CommissionType,
  InvestmentInputMode,
  StockInvestment,
} from '../types/budget';
import {
  calculateInvestmentMetrics,
  formatCurrencyValue,
  parseDecimalInput,
} from '../utils/stockMath';
import { IconCheck, IconRefresh, IconSearch, IconTrash, IconTrendingUp } from './Icons';

interface StockMarketStageProps {
  investments: StockInvestment[];
  onSaveInvestment: (item: StockInvestment) => Promise<void>;
  onDeleteInvestment: (symbol: string) => Promise<void>;
}

const TIME_RANGES: { id: StockTimeRange; label: string }[] = [
  { id: '1d', label: '1D' },
  { id: '5d', label: '5D' },
  { id: '1mo', label: '1M' },
  { id: '6mo', label: '6M' },
  { id: '1y', label: '1A' },
];

const AUTO_REFRESH_MS = 30_000;

export function StockMarketStage({
  investments,
  onSaveInvestment,
  onDeleteInvestment,
}: StockMarketStageProps) {
  const [selectedSymbol, setSelectedSymbol] = useState<string>(() =>
    investments.length > 0 ? investments[0].symbol : 'AAPL'
  );
  const [searchInput, setSearchInput] = useState<string>('');
  const [range, setRange] = useState<StockTimeRange>('1d');

  const [chartData, setChartData] = useState<StockChartData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);

  // Hover/scrub index on chart
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Investment editor state for active symbol
  const savedForSymbol = useMemo(
    () => investments.find((inv) => inv.symbol === selectedSymbol) ?? null,
    [investments, selectedSymbol]
  );

  const [invested, setInvested] = useState<boolean>(false);
  const [inputMode, setInputMode] = useState<InvestmentInputMode>('amount');
  const [amountRaw, setAmountRaw] = useState<string>('500');
  const [sharesRaw, setSharesRaw] = useState<string>('2');
  const [entryPriceRaw, setEntryPriceRaw] = useState<string>('');
  const [commissionType, setCommissionType] = useState<CommissionType>('fixed');
  const [buyFeeRaw, setBuyFeeRaw] = useState<string>('1');
  const [sellFeeRaw, setSellFeeRaw] = useState<string>('1');
  const [includeSellFee, setIncludeSellFee] = useState<boolean>(true);
  const [savingInv, setSavingInv] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);

  // Real-time search state (50ms debounce)
  const [searchResults, setSearchResults] = useState<StockSearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  // Sync form state when symbol or saved record changes
  useEffect(() => {
    setSavedNotice(false);
    if (savedForSymbol) {
      setInvested(savedForSymbol.invested);
      setInputMode(savedForSymbol.inputMode);
      setAmountRaw(
        savedForSymbol.investedAmountEur > 0
          ? String(savedForSymbol.investedAmountEur).replace('.', ',')
          : ''
      );
      setSharesRaw(
        savedForSymbol.shares > 0 ? String(savedForSymbol.shares).replace('.', ',') : ''
      );
      setEntryPriceRaw(
        savedForSymbol.entryPrice > 0
          ? String(savedForSymbol.entryPrice).replace('.', ',')
          : ''
      );
      setCommissionType(savedForSymbol.commissionType);
      setBuyFeeRaw(String(savedForSymbol.buyCommissionValue).replace('.', ','));
      setSellFeeRaw(String(savedForSymbol.sellCommissionValue).replace('.', ','));
      setIncludeSellFee(savedForSymbol.includeSellCommission);
    } else {
      setInvested(false);
      setInputMode('amount');
      setAmountRaw('500');
      setSharesRaw('2');
      setEntryPriceRaw('');
      setCommissionType('fixed');
      setBuyFeeRaw('1');
      setSellFeeRaw('1');
      setIncludeSellFee(true);
    }
  }, [savedForSymbol, selectedSymbol]);

  const loadQuote = useCallback(
    async (force = false, silent = false) => {
      if (!silent) {
        if (chartData && chartData.symbol === selectedSymbol) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
      } else {
        setRefreshing(true);
      }
      setLoadError(null);

      try {
        const data = await fetchStockChart(selectedSymbol, range, force);
        setChartData(data);
        setLastUpdatedAt(new Date());
        setScrubIndex(null);
      } catch (err) {
        setLoadError(
          err instanceof Error
            ? err.message
            : 'No se pudo obtener la cotización en tiempo real.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedSymbol, range]
  );

  // Initial load + 30s real-time polling when visible
  useEffect(() => {
    loadQuote(false, false);

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadQuote(true, true);
      }
    }, AUTO_REFRESH_MS);

    const handleVis = () => {
      if (document.visibilityState === 'visible') {
        loadQuote(true, true);
      }
    };
    document.addEventListener('visibilitychange', handleVis);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVis);
    };
  }, [loadQuote]);

  // Pre-fill entry price if user toggles "He invertido" and input is empty
  const handleToggleInvested = () => {
    setInvested((prev) => {
      const next = !prev;
      if (next && !entryPriceRaw && chartData) {
        setEntryPriceRaw(chartData.currentPrice.toFixed(2).replace('.', ','));
      }
      return next;
    });
  };

  // Close search dropdown when clicking outside
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  // Real-time search with 50ms pause after typing stops
  useEffect(() => {
    const query = searchInput.trim();
    if (!query) {
      setSearchResults([]);
      setSearchLoading(false);
      setSearchOpen(false);
      return;
    }

    const lower = query.toLowerCase();
    const localSavedMatches: StockSearchResult[] = investments
      .filter(
        (inv) =>
          inv.symbol.toLowerCase().includes(lower) ||
          (inv.label ?? '').toLowerCase().includes(lower)
      )
      .map((inv) => ({
        symbol: inv.symbol,
        name: inv.label || inv.symbol,
        exchange: 'En cartera',
      }));

    const localPopularMatches: StockSearchResult[] = POPULAR_STOCKS.filter(
      (opt) =>
        opt.symbol.toLowerCase().includes(lower) ||
        opt.label.toLowerCase().includes(lower) ||
        opt.market.toLowerCase().includes(lower)
    ).map((opt) => ({
      symbol: opt.symbol,
      name: opt.label,
      exchange: opt.market,
    }));

    const mergeUnique = (list: StockSearchResult[]) => {
      const seen = new Set<string>();
      const out: StockSearchResult[] = [];
      for (const item of list) {
        const key = item.symbol.toUpperCase();
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ ...item, symbol: key });
        }
      }
      return out.slice(0, 8);
    };

    const immediate = mergeUnique([...localSavedMatches, ...localPopularMatches]);
    if (immediate.length > 0) {
      setSearchResults(immediate);
      setSearchOpen(true);
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      setSearchOpen(true);
      try {
        const remote = await searchStockSymbols(query, controller.signal);
        if (!controller.signal.aborted) {
          setSearchResults(mergeUnique([...localSavedMatches, ...remote]));
        }
      } catch {
        // ignore aborted or transient search errors
      } finally {
        if (!controller.signal.aborted) {
          setSearchLoading(false);
        }
      }
    }, 50);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchInput, investments]);

  const handleSelectSearchSymbol = (symbol: string) => {
    setSelectedSymbol(symbol.trim().toUpperCase());
    setSearchInput('');
    setSearchResults([]);
    setSearchOpen(false);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = searchInput.trim().toUpperCase();
    if (!cleaned) return;
    const topMatch = searchResults.find(
      (item) => item.symbol.toUpperCase() === cleaned
    ) ?? searchResults[0];
    handleSelectSearchSymbol(topMatch ? topMatch.symbol : cleaned);
  };

  // Chart calculations
  const chartGeometry = useMemo(() => {
    if (!chartData || chartData.points.length === 0) return null;
    const pts = chartData.points;
    const prices = pts.map((p) => p.price);
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    const span = maxPrice - minPrice || maxPrice * 0.02 || 1;
    const padMin = minPrice - span * 0.08;
    const padMax = maxPrice + span * 0.08;
    const padSpan = padMax - padMin || 1;

    const width = 640;
    const height = 220;
    const padX = 6;
    const padTop = 14;
    const padBottom = 14;
    const usableW = width - padX * 2;
    const usableH = height - padTop - padBottom;

    const coords = pts.map((p, idx) => {
      const x =
        pts.length === 1 ? padX + usableW / 2 : padX + (idx / (pts.length - 1)) * usableW;
      const y = padTop + (1 - (p.price - padMin) / padSpan) * usableH;
      return { x, y, point: p };
    });

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${height} L${coords[0].x.toFixed(1)},${height} Z`;

    const parsedEntry = parseDecimalInput(entryPriceRaw);
    let entryLineY: number | null = null;
    if (invested && parsedEntry > 0) {
      const rawY = padTop + (1 - (parsedEntry - padMin) / padSpan) * usableH;
      if (rawY >= 6 && rawY <= height - 6) {
        entryLineY = rawY;
      }
    }

    const basePrice = range === '1d' ? chartData.previousClose : pts[0].price;
    const delta = chartData.currentPrice - basePrice;
    const deltaPct = basePrice > 0 ? (delta / basePrice) * 100 : 0;

    return {
      width,
      height,
      coords,
      linePath,
      areaPath,
      minPrice,
      maxPrice,
      entryLineY,
      delta,
      deltaPct,
      isNegativeDelta: delta < -0.0001,
    };
  }, [chartData, entryPriceRaw, invested, range]);

  const handleChartPointerMove = (clientX: number) => {
    if (!svgRef.current || !chartGeometry || chartGeometry.coords.length === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const idx = Math.round(ratio * (chartGeometry.coords.length - 1));
    setScrubIndex(idx);
  };

  const activePoint =
    scrubIndex !== null && chartGeometry?.coords[scrubIndex]
      ? chartGeometry.coords[scrubIndex]
      : null;

  const displayedPrice = activePoint
    ? activePoint.point.price
    : (chartData?.currentPrice ?? 0);

  const displayedTimestamp = activePoint
    ? activePoint.point.timestamp
    : (chartData?.marketTime ?? null);

  const formatTimestamp = (unixSec: number | null) => {
    if (!unixSec) return '';
    const date = new Date(unixSec * 1000);
    if (range === '1d' || range === '5d') {
      return date.toLocaleString('es-ES', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    return date.toLocaleDateString('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  // Live investment P&L calculation
  const parsedEntryPrice = parseDecimalInput(entryPriceRaw);
  const parsedAmountEur = parseDecimalInput(amountRaw);
  const parsedShares = parseDecimalInput(sharesRaw);
  const parsedBuyFee = parseDecimalInput(buyFeeRaw);
  const parsedSellFee = parseDecimalInput(sellFeeRaw);

  const metrics = useMemo(() => {
    if (!chartData || !invested) return null;
    return calculateInvestmentMetrics(
      {
        inputMode,
        investedAmountEur: parsedAmountEur,
        shares: parsedShares,
        entryPrice: parsedEntryPrice,
        commissionType,
        buyCommissionValue: parsedBuyFee,
        sellCommissionValue: parsedSellFee,
        includeSellCommission: includeSellFee,
      },
      chartData.currentPrice,
      chartData.fxToEur
    );
  }, [
    chartData,
    invested,
    inputMode,
    parsedAmountEur,
    parsedShares,
    parsedEntryPrice,
    commissionType,
    parsedBuyFee,
    parsedSellFee,
    includeSellFee,
  ]);

  const handleSavePosition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chartData) return;
    setSavingInv(true);
    try {
      await onSaveInvestment({
        symbol: chartData.symbol,
        label: chartData.name,
        invested,
        inputMode,
        investedAmountEur: parsedAmountEur,
        shares: metrics?.valid ? metrics.effectiveShares : parsedShares,
        entryPrice: parsedEntryPrice,
        quoteCurrency: chartData.currency,
        commissionType,
        buyCommissionValue: parsedBuyFee,
        sellCommissionValue: parsedSellFee,
        includeSellCommission: includeSellFee,
        updatedAt: new Date().toISOString(),
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSavingInv(false);
    }
  };

  const handleRemoveSavedPosition = async () => {
    if (!savedForSymbol) return;
    await onDeleteInvestment(savedForSymbol.symbol);
    setInvested(false);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Buscador y selección rápida de acciones */}
      <section className="rounded-3xl bg-white/95 dark:bg-[#171717]/95 border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <IconTrendingUp className="w-4 h-4 text-neutral-600 dark:text-neutral-400" />
            <h1 className="text-base sm:text-lg font-semibold text-neutral-950 dark:text-white">
              Bolsa en tiempo real
            </h1>
          </div>
          <span className="text-[11px] font-tabular text-neutral-500 dark:text-neutral-400">
            {lastUpdatedAt
              ? `Actualizado ${lastUpdatedAt.toLocaleTimeString('es-ES', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}`
              : 'Cargando mercado...'}
          </span>
        </div>

        <div ref={searchBoxRef} className="relative">
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <IconSearch className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar empresa o símbolo (ej. Apple, ITX.MC, ^IBEX, BTC-USD)"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onFocus={() => {
                  if (searchInput.trim() && searchResults.length > 0) {
                    setSearchOpen(true);
                  }
                }}
                maxLength={32}
                autoComplete="off"
                className="w-full min-h-[44px] rounded-xl bg-neutral-50 dark:bg-[#0f0f0f] border border-neutral-200 dark:border-neutral-800 pl-10 pr-3.5 text-sm text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold transition active:scale-[0.98] shrink-0"
            >
              Cargar
            </button>
          </form>

          {searchOpen && searchInput.trim().length > 0 && (
            <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 rounded-2xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 shadow-lg overflow-hidden">
              {searchLoading && searchResults.length === 0 ? (
                <p className="px-4 py-3 text-xs text-neutral-500 dark:text-neutral-400">
                  Buscando valores...
                </p>
              ) : searchResults.length === 0 ? (
                <button
                  type="button"
                  onClick={() => handleSelectSearchSymbol(searchInput)}
                  className="w-full min-h-[48px] px-4 py-2.5 text-left text-xs text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-[#1f1f1f] flex items-center justify-between gap-2"
                >
                  <span>
                    Consultar símbolo directo:{' '}
                    <strong className="font-tabular text-neutral-950 dark:text-white">
                      {searchInput.trim().toUpperCase()}
                    </strong>
                  </span>
                  <span className="text-[11px] font-semibold">Abrir</span>
                </button>
              ) : (
                <div className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-72 overflow-y-auto">
                  {searchResults.map((item) => (
                    <button
                      key={item.symbol}
                      type="button"
                      onClick={() => handleSelectSearchSymbol(item.symbol)}
                      className="w-full min-h-[48px] px-4 py-2.5 text-left hover:bg-neutral-50 dark:hover:bg-[#1f1f1f] flex items-center justify-between gap-3 transition"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-neutral-950 dark:text-white truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] font-tabular text-neutral-500 dark:text-neutral-400 truncate">
                          {item.symbol} · {item.exchange}
                        </p>
                      </div>
                      {typeof item.price === 'number' && item.currency && (
                        <span className="text-xs font-bold font-tabular text-neutral-900 dark:text-neutral-100 shrink-0">
                          {formatCurrencyValue(item.price, item.currency)}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {POPULAR_STOCKS.map((opt) => {
            const active = selectedSymbol === opt.symbol;
            const isSaved = investments.some(
              (inv) => inv.symbol === opt.symbol && inv.invested
            );
            return (
              <button
                key={opt.symbol}
                type="button"
                onClick={() => setSelectedSymbol(opt.symbol)}
                className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition active:scale-[0.98] border ${
                  active
                    ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white'
                    : 'bg-neutral-50 dark:bg-[#121212] text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`ml-1.5 font-tabular text-[10px] ${
                    active
                      ? 'text-neutral-300 dark:text-neutral-600'
                      : 'text-neutral-400 dark:text-neutral-500'
                  }`}
                >
                  {opt.symbol}
                </span>
                {isSaved && !active && (
                  <span className="ml-1.5 text-[10px] font-bold text-neutral-950 dark:text-white">
                    · Invertida
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Tarjeta principal del gráfico en tiempo real */}
      <section className="rounded-3xl bg-white/95 dark:bg-[#171717]/95 border border-neutral-200 dark:border-neutral-800 p-5 sm:p-7 shadow-sm space-y-5">
        {loading && !chartData ? (
          <div className="py-16 text-center space-y-2">
            <p className="text-sm font-medium text-neutral-600 dark:text-neutral-400">
              Consultando cotización de {selectedSymbol}...
            </p>
          </div>
        ) : loadError && !chartData ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-sm font-medium text-red-600 dark:text-red-400">
              {loadError}
            </p>
            <button
              type="button"
              onClick={() => loadQuote(true, false)}
              className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-semibold"
            >
              Reintentar
            </button>
          </div>
        ) : chartData && chartGeometry ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 truncate">
                  {chartData.symbol} · {chartData.exchange} · {chartData.currency}
                </p>
                <h2 className="text-lg sm:text-xl font-semibold text-neutral-950 dark:text-white truncate mt-0.5">
                  {chartData.name}
                </h2>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mt-2">
                  <span className="text-3xl sm:text-4xl font-bold font-tabular tracking-tight text-neutral-950 dark:text-white">
                    {formatCurrencyValue(displayedPrice, chartData.currency)}
                  </span>

                  {chartData.currency !== 'EUR' && (
                    <span className="text-sm font-semibold font-tabular text-neutral-500 dark:text-neutral-400">
                      ≈ {formatCurrencyValue(displayedPrice * chartData.fxToEur, 'EUR')}
                    </span>
                  )}

                  <span
                    className={`text-sm font-bold font-tabular ${
                      chartGeometry.isNegativeDelta
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-neutral-950 dark:text-white'
                    }`}
                  >
                    {formatCurrencyValue(chartGeometry.delta, chartData.currency, true)} (
                    {chartGeometry.deltaPct >= 0 ? '+' : ''}
                    {chartGeometry.deltaPct.toFixed(2).replace('.', ',')}%)
                  </span>
                </div>
                <p className="text-[11px] font-tabular text-neutral-500 dark:text-neutral-400 mt-1">
                  {activePoint ? 'Punto: ' : 'Último dato: '}
                  {formatTimestamp(displayedTimestamp)} · Fuente: {chartData.source}
                </p>
              </div>

              <button
                type="button"
                onClick={() => loadQuote(true, true)}
                disabled={refreshing}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-neutral-100 dark:bg-[#1c1c1c] border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-neutral-800 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-800 transition shrink-0"
                aria-label="Actualizar cotización"
                title="Actualizar ahora"
              >
                <IconRefresh className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {loadError && (
              <p className="text-xs text-red-600 dark:text-red-400">{loadError}</p>
            )}

            {/* Gráfico SVG interactivo */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-tabular text-neutral-500 dark:text-neutral-400">
                <span>
                  Máx: {formatCurrencyValue(chartGeometry.maxPrice, chartData.currency)}
                </span>
                {invested && parsedEntryPrice > 0 && (
                  <span>
                    Tu compra: {formatCurrencyValue(parsedEntryPrice, chartData.currency)}
                  </span>
                )}
                <span>
                  Mín: {formatCurrencyValue(chartGeometry.minPrice, chartData.currency)}
                </span>
              </div>

              <div className="relative rounded-2xl bg-neutral-50/80 dark:bg-[#121212] border border-neutral-200/70 dark:border-neutral-800 p-2 sm:p-3">
                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                  className="w-full h-44 sm:h-56 touch-none select-none overflow-visible"
                  onPointerMove={(e) => handleChartPointerMove(e.clientX)}
                  onPointerDown={(e) => handleChartPointerMove(e.clientX)}
                  onPointerLeave={() => setScrubIndex(null)}
                >
                  <defs>
                    <linearGradient id="stock-area-grad" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor={chartGeometry.isNegativeDelta ? '#dc2626' : 'currentColor'}
                        stopOpacity="0.18"
                      />
                      <stop
                        offset="100%"
                        stopColor={chartGeometry.isNegativeDelta ? '#dc2626' : 'currentColor'}
                        stopOpacity="0"
                      />
                    </linearGradient>
                  </defs>

                  {/* Línea horizontal de precio de compra si el usuario ha invertido */}
                  {chartGeometry.entryLineY !== null && (
                    <line
                      x1="0"
                      x2={chartGeometry.width}
                      y1={chartGeometry.entryLineY}
                      y2={chartGeometry.entryLineY}
                      stroke="currentColor"
                      strokeOpacity="0.4"
                      strokeWidth="1.5"
                      strokeDasharray="5 5"
                    />
                  )}

                  {/* Área y línea principal */}
                  <path
                    d={chartGeometry.areaPath}
                    fill="url(#stock-area-grad)"
                    className="text-neutral-900 dark:text-white"
                  />
                  <path
                    d={chartGeometry.linePath}
                    fill="none"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={
                      chartGeometry.isNegativeDelta
                        ? 'stroke-red-600 dark:stroke-red-400'
                        : 'stroke-neutral-900 dark:stroke-white'
                    }
                  />

                  {/* Guía de punto seleccionado */}
                  {activePoint && (
                    <g>
                      <line
                        x1={activePoint.x}
                        x2={activePoint.x}
                        y1="0"
                        y2={chartGeometry.height}
                        stroke="currentColor"
                        strokeOpacity="0.25"
                        strokeWidth="1"
                      />
                      <circle
                        cx={activePoint.x}
                        cy={activePoint.y}
                        r="5"
                        className={
                          chartGeometry.isNegativeDelta
                            ? 'fill-red-600 dark:fill-red-400'
                            : 'fill-neutral-900 dark:fill-white'
                        }
                      />
                    </g>
                  )}
                </svg>
              </div>
            </div>

            {/* Selector de rango temporal */}
            <div className="grid grid-cols-5 gap-1.5 rounded-2xl p-1 bg-neutral-100 dark:bg-[#121212] border border-neutral-200/70 dark:border-neutral-800">
              {TIME_RANGES.map((item) => {
                const active = range === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRange(item.id)}
                    className={`min-h-[40px] rounded-xl text-xs font-semibold font-tabular transition ${
                      active
                        ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </>
        ) : null}
      </section>

      {/* Calculadora y registro de inversión + comisiones */}
      {chartData && (
        <section className="rounded-3xl bg-white/95 dark:bg-[#171717]/95 border border-neutral-200 dark:border-neutral-800 p-5 sm:p-7 shadow-sm space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
                Mi inversión en {chartData.symbol}
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Calcula en directo cuánto ganas o pierdes descontando comisiones.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={invested}
              onClick={handleToggleInvested}
              className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold transition active:scale-[0.98] shrink-0 border ${
                invested
                  ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-950 dark:border-white'
                  : 'bg-neutral-100 dark:bg-[#1c1c1c] text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800'
              }`}
            >
              {invested ? 'Invertido ✓' : 'Marcar inversión'}
            </button>
          </div>

          {invested && (
            <form onSubmit={handleSavePosition} className="space-y-5 pt-2 border-t border-neutral-100 dark:border-neutral-800">
              {/* Modo de entrada + Cantidad */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                      {inputMode === 'amount' ? 'Importe invertido (€)' : 'Nº de acciones'}
                    </label>
                    <div className="inline-flex rounded-lg p-0.5 bg-neutral-100 dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800">
                      <button
                        type="button"
                        onClick={() => setInputMode('amount')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                          inputMode === 'amount'
                            ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                            : 'text-neutral-500 dark:text-neutral-400'
                        }`}
                      >
                        En €
                      </button>
                      <button
                        type="button"
                        onClick={() => setInputMode('shares')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                          inputMode === 'shares'
                            ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                            : 'text-neutral-500 dark:text-neutral-400'
                        }`}
                      >
                        Acciones
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={inputMode === 'amount' ? '500,00' : '2,5'}
                    value={inputMode === 'amount' ? amountRaw : sharesRaw}
                    onChange={(e) =>
                      inputMode === 'amount'
                        ? setAmountRaw(e.target.value)
                        : setSharesRaw(e.target.value)
                    }
                    className="w-full min-h-[44px] rounded-xl bg-neutral-50 dark:bg-[#0f0f0f] border border-neutral-200 dark:border-neutral-800 px-3.5 text-sm font-bold font-tabular text-neutral-950 dark:text-white"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                      Precio de compra ({chartData.currency})
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setEntryPriceRaw(chartData.currentPrice.toFixed(2).replace('.', ','))
                      }
                      className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300 underline underline-offset-2"
                    >
                      Usar actual
                    </button>
                  </div>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder={chartData.currentPrice.toFixed(2).replace('.', ',')}
                    value={entryPriceRaw}
                    onChange={(e) => setEntryPriceRaw(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-neutral-50 dark:bg-[#0f0f0f] border border-neutral-200 dark:border-neutral-800 px-3.5 text-sm font-bold font-tabular text-neutral-950 dark:text-white"
                  />
                </div>
              </div>

              {/* Comisiones */}
              <div className="rounded-2xl bg-neutral-50 dark:bg-[#121212] border border-neutral-200/80 dark:border-neutral-800 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    Comisiones del bróker
                  </span>
                  <div className="inline-flex rounded-lg p-0.5 bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800">
                    <button
                      type="button"
                      onClick={() => setCommissionType('fixed')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                        commissionType === 'fixed'
                          ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      Fija (€)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCommissionType('percent')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                        commissionType === 'percent'
                          ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      Porcentaje (%)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-neutral-500 dark:text-neutral-400 mb-1">
                      Comisión de compra ({commissionType === 'fixed' ? '€' : '%'})
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder={commissionType === 'fixed' ? '1,00' : '0,25'}
                      value={buyFeeRaw}
                      onChange={(e) => setBuyFeeRaw(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 px-3 text-sm font-tabular text-neutral-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-neutral-500 dark:text-neutral-400 mb-1">
                      Comisión de venta ({commissionType === 'fixed' ? '€' : '%'})
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      disabled={!includeSellFee}
                      placeholder={commissionType === 'fixed' ? '1,00' : '0,25'}
                      value={sellFeeRaw}
                      onChange={(e) => setSellFeeRaw(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 px-3 text-sm font-tabular text-neutral-950 dark:text-white disabled:opacity-50"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2.5 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={includeSellFee}
                    onChange={(e) => setIncludeSellFee(e.target.checked)}
                    className="h-4 w-4 accent-neutral-900 dark:accent-white"
                  />
                  <span>Descontar también la comisión estimada de venta al calcular ganancia neta</span>
                </label>
              </div>

              {/* Resultado neto en tiempo real */}
              {metrics?.valid && (
                <div className="rounded-2xl bg-neutral-50 dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                        Resultado neto estimado (si vendes hoy)
                      </p>
                      <p
                        className={`text-3xl font-bold font-tabular tracking-tight mt-1 ${
                          metrics.netPnLEur < -0.005
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-neutral-950 dark:text-white'
                        }`}
                      >
                        {formatCurrencyValue(metrics.netPnLEur, 'EUR', true)}
                      </p>
                    </div>
                    <span
                      className={`text-lg font-bold font-tabular ${
                        metrics.netReturnPct < -0.005
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-neutral-950 dark:text-white'
                      }`}
                    >
                      {metrics.netReturnPct >= 0 ? '+' : ''}
                      {metrics.netReturnPct.toFixed(2).replace('.', ',')}%
                    </span>
                  </div>

                  <div className="divide-y divide-neutral-200/80 dark:divide-neutral-800 text-xs">
                    <div className="py-2 flex items-center justify-between gap-2">
                      <span className="text-neutral-500 dark:text-neutral-400">
                        Acciones en cartera
                      </span>
                      <span className="font-semibold font-tabular text-neutral-950 dark:text-neutral-100">
                        {metrics.effectiveShares.toLocaleString('es-ES', {
                          maximumFractionDigits: 6,
                        })}{' '}
                        acc.
                      </span>
                    </div>

                    <div className="py-2 flex items-center justify-between gap-2">
                      <span className="text-neutral-500 dark:text-neutral-400">
                        Capital + comisión de compra
                      </span>
                      <span className="font-semibold font-tabular text-neutral-950 dark:text-neutral-100">
                        {formatCurrencyValue(metrics.principalEur, 'EUR')} +{' '}
                        {formatCurrencyValue(metrics.buyFeeEur, 'EUR')} ={' '}
                        {formatCurrencyValue(metrics.totalCostEur, 'EUR')}
                      </span>
                    </div>

                    <div className="py-2 flex items-center justify-between gap-2">
                      <span className="text-neutral-500 dark:text-neutral-400">
                        Valor actual de mercado
                      </span>
                      <span className="font-semibold font-tabular text-neutral-950 dark:text-neutral-100">
                        {formatCurrencyValue(metrics.currentValueEur, 'EUR')}
                      </span>
                    </div>

                    <div className="py-2 flex items-center justify-between gap-2">
                      <span className="text-neutral-500 dark:text-neutral-400">
                        Ganancia / pérdida bruta (sin comisiones)
                      </span>
                      <span
                        className={`font-semibold font-tabular ${
                          metrics.grossPnLEur < -0.005
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-neutral-950 dark:text-neutral-100'
                        }`}
                      >
                        {formatCurrencyValue(metrics.grossPnLEur, 'EUR', true)}
                      </span>
                    </div>

                    <div className="py-2 flex items-center justify-between gap-2">
                      <span className="text-neutral-500 dark:text-neutral-400">
                        Total comisiones (compra{includeSellFee ? ' + venta' : ''})
                      </span>
                      <span className="font-semibold font-tabular text-neutral-950 dark:text-neutral-100">
                        -{formatCurrencyValue(metrics.totalFeesEur, 'EUR')}
                      </span>
                    </div>

                    {metrics.breakEvenQuotePrice !== null && (
                      <div className="py-2 flex items-center justify-between gap-2">
                        <span className="text-neutral-500 dark:text-neutral-400">
                          Precio mínimo para cubrir comisiones
                        </span>
                        <span className="font-semibold font-tabular text-neutral-950 dark:text-neutral-100">
                          {formatCurrencyValue(
                            metrics.breakEvenQuotePrice,
                            chartData.currency
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={savingInv}
                  className="flex-1 min-h-[48px] px-4 rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50"
                >
                  {savingInv ? 'Guardando...' : 'Guardar inversión en este dispositivo'}
                </button>
                {savedForSymbol && (
                  <button
                    type="button"
                    onClick={handleRemoveSavedPosition}
                    className="min-h-[48px] px-4 rounded-xl bg-neutral-100 dark:bg-[#1c1c1c] border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-neutral-200 dark:hover:bg-neutral-800 transition"
                  >
                    Eliminar
                  </button>
                )}
              </div>

              {savedNotice && (
                <p className="text-xs font-medium text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                  <IconCheck className="w-4 h-4 shrink-0" />
                  <span>Inversión guardada localmente en tu dispositivo.</span>
                </p>
              )}
            </form>
          )}
        </section>
      )}

      {/* Lista de inversiones guardadas */}
      {investments.length > 0 && (
        <section className="rounded-3xl bg-white/95 dark:bg-[#171717]/95 border border-neutral-200 dark:border-neutral-800 overflow-hidden">
          <div className="px-6 py-4 border-b border-neutral-100 dark:border-neutral-800">
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
              Inversiones guardadas ({investments.length})
            </h2>
          </div>
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {investments.map((inv) => {
              const isCurrent = inv.symbol === selectedSymbol;
              return (
                <div
                  key={inv.symbol}
                  className="min-h-[60px] px-5 sm:px-6 py-3 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedSymbol(inv.symbol)}
                    className="flex-1 min-w-0 text-left"
                  >
                    <p
                      className={`text-sm truncate ${
                        isCurrent
                          ? 'font-bold text-neutral-950 dark:text-white'
                          : 'font-medium text-neutral-900 dark:text-neutral-100'
                      }`}
                    >
                      {inv.label || inv.symbol}{' '}
                      <span className="text-xs font-tabular text-neutral-500 dark:text-neutral-400">
                        ({inv.symbol})
                      </span>
                    </p>
                    <p className="text-xs font-tabular text-neutral-500 dark:text-neutral-400 mt-0.5">
                      Compra: {formatCurrencyValue(inv.entryPrice, inv.quoteCurrency)} ·{' '}
                      {inv.inputMode === 'amount'
                        ? `${formatCurrencyValue(inv.investedAmountEur, 'EUR')} invertidos`
                        : `${inv.shares.toLocaleString('es-ES', { maximumFractionDigits: 4 })} acc.`}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteInvestment(inv.symbol)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-400 hover:text-red-600 dark:hover:text-red-400 shrink-0"
                    aria-label={`Eliminar inversión ${inv.symbol}`}
                  >
                    <IconTrash className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
