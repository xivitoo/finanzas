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
import {
  IconAlertTriangle,
  IconCheck,
  IconCheckCircle,
  IconRefresh,
  IconSearch,
  IconTrash,
  IconTrendingDown,
  IconTrendingUp,
} from './Icons';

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

const inputCls =
  'w-full min-h-[44px] rounded-2xl bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/60 px-3.5 text-sm font-bold font-tabular text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:outline-none focus:ring-2 focus:ring-[var(--md-primary)] focus:border-transparent';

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
    const topMatch =
      searchResults.find((item) => item.symbol.toUpperCase() === cleaned) ??
      searchResults[0];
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
      <section className="rounded-[24px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <IconTrendingUp width={18} height={18} className="w-[18px] h-[18px] text-[var(--md-secondary)]" />
            <h1 className="text-base sm:text-lg font-semibold text-[var(--md-on-surface)]">
              Bolsa en tiempo real
            </h1>
          </div>
          <span className="text-[11px] font-tabular text-[var(--md-on-surface-variant)]">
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
              <IconSearch
                width={16}
                height={16}
                className="w-4 h-4 text-[var(--md-outline)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
              />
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
                className="w-full min-h-[46px] rounded-full bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/60 pl-11 pr-4 text-sm text-[var(--md-on-surface)] placeholder:text-[var(--md-outline)] focus:outline-none focus:ring-2 focus:ring-[var(--md-primary)] focus:border-transparent"
              />
            </div>
            <button
              type="submit"
              className="min-h-[46px] px-5 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] hover:opacity-90 text-xs font-semibold md-transition active:scale-[0.98] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
            >
              Cargar
            </button>
          </form>

          {searchOpen && searchInput.trim().length > 0 && (
            <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 rounded-[24px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/60 shadow-lg overflow-hidden">
              {searchLoading && searchResults.length === 0 ? (
                <p className="px-4 py-3.5 text-xs text-[var(--md-on-surface-variant)]">
                  Buscando valores...
                </p>
              ) : searchResults.length === 0 ? (
                <button
                  type="button"
                  onClick={() => handleSelectSearchSymbol(searchInput)}
                  className="w-full min-h-[48px] px-4 py-2.5 text-left text-xs text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] flex items-center justify-between gap-2"
                >
                  <span>
                    Consultar símbolo directo:{' '}
                    <strong className="font-code text-[var(--md-on-surface)]">
                      {searchInput.trim().toUpperCase()}
                    </strong>
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--md-secondary)]">
                    Abrir
                  </span>
                </button>
              ) : (
                <div className="divide-y divide-[var(--md-outline-variant)]/30 max-h-72 overflow-y-auto md-scrollbar">
                  {searchResults.map((item) => (
                    <button
                      key={item.symbol}
                      type="button"
                      onClick={() => handleSelectSearchSymbol(item.symbol)}
                      className="w-full min-h-[50px] px-4 py-2.5 text-left hover:bg-[var(--md-surface-container-high)] flex items-center justify-between gap-3 md-transition"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--md-on-surface)] truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] font-code text-[var(--md-on-surface-variant)] truncate">
                          {item.symbol} · {item.exchange}
                        </p>
                      </div>
                      {typeof item.price === 'number' && item.currency && (
                        <span className="text-xs font-bold font-tabular text-[var(--md-on-surface)] shrink-0">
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

        <div className="flex gap-2 overflow-x-auto native-scroll pb-0.5">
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
                className={`min-h-[40px] px-4 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 md-transition active:scale-[0.98] border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] ${
                  active
                    ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)] border-transparent'
                    : 'bg-[var(--md-surface)] text-[var(--md-on-surface-variant)] border-[var(--md-outline-variant)]/45 hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                <span>{opt.label}</span>
                <span className="ml-1.5 font-code text-[10px] opacity-75">
                  {opt.symbol}
                </span>
                {isSaved && !active && (
                  <span className="ml-1.5 text-[10px] font-bold text-[var(--md-secondary)]">
                    · Invertida
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Rejilla adaptativa en escritorio: Gráfico (7 col) + Calculadora (5 col) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Tarjeta principal del gráfico en tiempo real */}
        <section className="xl:col-span-7 rounded-[28px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 p-5 sm:p-7 space-y-5">
          {loading && !chartData ? (
            <div className="py-16 text-center space-y-2">
              <p className="text-sm font-medium text-[var(--md-on-surface-variant)]">
                Consultando cotización de {selectedSymbol}...
              </p>
            </div>
          ) : loadError && !chartData ? (
            <div className="py-10 text-center space-y-3 flex flex-col items-center">
              <div className="h-11 w-11 rounded-2xl bg-[var(--md-error-container)] text-[var(--md-on-error-container)] flex items-center justify-center">
                <IconAlertTriangle width={20} height={20} className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium text-[var(--md-error)]">
                {loadError}
              </p>
              <button
                type="button"
                onClick={() => loadQuote(true, false)}
                className="min-h-[44px] px-5 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] text-xs font-semibold"
              >
                Reintentar
              </button>
            </div>
          ) : chartData && chartGeometry ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--md-on-surface-variant)] truncate">
                    <span className="font-code">{chartData.symbol}</span> · {chartData.exchange} ·{' '}
                    {chartData.currency}
                  </p>
                  <h2 className="text-lg sm:text-xl font-semibold text-[var(--md-on-surface)] truncate mt-0.5">
                    {chartData.name}
                  </h2>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mt-2">
                    <span className="text-3xl sm:text-4xl font-bold font-tabular tracking-tight text-[var(--md-on-surface)]">
                      {formatCurrencyValue(displayedPrice, chartData.currency)}
                    </span>

                    {chartData.currency !== 'EUR' && (
                      <span className="text-sm font-semibold font-tabular text-[var(--md-on-surface-variant)]">
                        ≈ {formatCurrencyValue(displayedPrice * chartData.fxToEur, 'EUR')}
                      </span>
                    )}

                    <span
                      className={`inline-flex items-center gap-1 text-sm font-bold font-tabular ${
                        chartGeometry.isNegativeDelta
                          ? 'text-[var(--md-error)]'
                          : 'text-[var(--md-success)]'
                      }`}
                    >
                      {chartGeometry.isNegativeDelta ? (
                        <IconTrendingDown width={16} height={16} className="w-4 h-4 shrink-0" />
                      ) : (
                        <IconTrendingUp width={16} height={16} className="w-4 h-4 shrink-0" />
                      )}
                      {formatCurrencyValue(chartGeometry.delta, chartData.currency, true)} (
                      {chartGeometry.deltaPct >= 0 ? '+' : ''}
                      {chartGeometry.deltaPct.toFixed(2).replace('.', ',')}%)
                    </span>
                  </div>
                  <p className="text-[11px] font-tabular text-[var(--md-on-surface-variant)] mt-1">
                    {activePoint ? 'Punto: ' : 'Último dato: '}
                    {formatTimestamp(displayedTimestamp)} · Fuente: {chartData.source}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => loadQuote(true, true)}
                  disabled={refreshing}
                  className="h-11 w-11 rounded-full bg-[var(--md-surface-container-high)] border border-[var(--md-outline-variant)]/45 flex items-center justify-center text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-highest)] md-transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)]"
                  aria-label="Actualizar cotización"
                  title="Actualizar ahora"
                >
                  <IconRefresh
                    width={16}
                    height={16}
                    className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`}
                  />
                </button>
              </div>

              {loadError && (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--md-error)]">
                  <IconAlertTriangle width={14} height={14} className="w-3.5 h-3.5 shrink-0" />
                  {loadError}
                </p>
              )}

              {/* Gráfico SVG interactivo */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-tabular text-[var(--md-on-surface-variant)]">
                  <span>
                    Máx: {formatCurrencyValue(chartGeometry.maxPrice, chartData.currency)}
                  </span>
                  {invested && parsedEntryPrice > 0 && (
                    <span className="font-semibold text-[var(--md-secondary)]">
                      Tu compra: {formatCurrencyValue(parsedEntryPrice, chartData.currency)}
                    </span>
                  )}
                  <span>
                    Mín: {formatCurrencyValue(chartGeometry.minPrice, chartData.currency)}
                  </span>
                </div>

                <div className="relative rounded-2xl bg-[var(--md-surface)] border border-[var(--md-outline-variant)]/40 p-2 sm:p-3">
                  <svg
                    ref={svgRef}
                    width="640"
                    height="220"
                    viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                    className="w-full h-48 sm:h-60 touch-none select-none overflow-visible"
                    onPointerMove={(e) => handleChartPointerMove(e.clientX)}
                    onPointerDown={(e) => handleChartPointerMove(e.clientX)}
                    onPointerLeave={() => setScrubIndex(null)}
                  >
                    <defs>
                      <linearGradient id="stock-area-grad" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="0%"
                          stopColor={
                            chartGeometry.isNegativeDelta
                              ? 'var(--md-error)'
                              : 'var(--md-secondary)'
                          }
                          stopOpacity="0.22"
                        />
                        <stop
                          offset="100%"
                          stopColor={
                            chartGeometry.isNegativeDelta
                              ? 'var(--md-error)'
                              : 'var(--md-secondary)'
                          }
                          stopOpacity="0"
                        />
                      </linearGradient>
                    </defs>

                    {chartGeometry.entryLineY !== null && (
                      <line
                        x1="0"
                        x2={chartGeometry.width}
                        y1={chartGeometry.entryLineY}
                        y2={chartGeometry.entryLineY}
                        stroke="var(--md-primary)"
                        strokeOpacity="0.65"
                        strokeWidth="1.5"
                        strokeDasharray="5 5"
                      />
                    )}

                    <path d={chartGeometry.areaPath} fill="url(#stock-area-grad)" />
                    <path
                      d={chartGeometry.linePath}
                      fill="none"
                      stroke={
                        chartGeometry.isNegativeDelta
                          ? 'var(--md-error)'
                          : 'var(--md-secondary)'
                      }
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {activePoint && (
                      <g>
                        <line
                          x1={activePoint.x}
                          x2={activePoint.x}
                          y1="0"
                          y2={chartGeometry.height}
                          stroke="var(--md-outline)"
                          strokeOpacity="0.45"
                          strokeWidth="1"
                        />
                        <circle
                          cx={activePoint.x}
                          cy={activePoint.y}
                          r="5"
                          fill={
                            chartGeometry.isNegativeDelta
                              ? 'var(--md-error)'
                              : 'var(--md-secondary)'
                          }
                        />
                      </g>
                    )}
                  </svg>
                </div>
              </div>

              {/* Selector de rango temporal */}
              <div className="grid grid-cols-5 gap-1 rounded-full p-1 bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/40">
                {TIME_RANGES.map((item) => {
                  const active = range === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRange(item.id)}
                      className={`min-h-[40px] rounded-full text-xs font-semibold font-tabular md-transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] ${
                        active
                          ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                          : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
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
          <section className="xl:col-span-5 rounded-[24px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-[var(--md-on-surface)] truncate">
                  Mi inversión en <span className="font-code">{chartData.symbol}</span>
                </h2>
                <p className="text-xs text-[var(--md-on-surface-variant)] mt-0.5">
                  Ganancia o pérdida neta tras comisiones.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={invested}
                onClick={handleToggleInvested}
                className={`min-h-[44px] px-4 rounded-full text-xs font-semibold md-transition active:scale-[0.98] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] ${
                  invested
                    ? 'bg-[var(--md-secondary)] text-[var(--md-on-secondary)]'
                    : 'bg-[var(--md-surface-container-high)] text-[var(--md-on-surface)] border border-[var(--md-outline-variant)]/45'
                }`}
              >
                {invested ? 'Invertido ✓' : 'Marcar'}
              </button>
            </div>

            {invested && (
              <form
                onSubmit={handleSavePosition}
                className="space-y-4 pt-3 border-t border-[var(--md-outline-variant)]/35"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                        {inputMode === 'amount' ? 'Importe invertido (€)' : 'Nº de acciones'}
                      </label>
                      <div className="inline-flex rounded-full p-0.5 bg-[var(--md-surface-container-high)]">
                        <button
                          type="button"
                          onClick={() => setInputMode('amount')}
                          className={`px-3 py-1 rounded-full text-[11px] font-semibold md-transition ${
                            inputMode === 'amount'
                              ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                              : 'text-[var(--md-on-surface-variant)]'
                          }`}
                        >
                          En €
                        </button>
                        <button
                          type="button"
                          onClick={() => setInputMode('shares')}
                          className={`px-3 py-1 rounded-full text-[11px] font-semibold md-transition ${
                            inputMode === 'shares'
                              ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                              : 'text-[var(--md-on-surface-variant)]'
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
                      className={inputCls}
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                        Precio de compra ({chartData.currency})
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setEntryPriceRaw(chartData.currentPrice.toFixed(2).replace('.', ','))
                        }
                        className="text-[11px] font-semibold text-[var(--md-secondary)] hover:underline underline-offset-2"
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
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* Comisiones */}
                <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/40 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--md-on-surface)]">
                      Comisiones del bróker
                    </span>
                    <div className="inline-flex rounded-full p-0.5 bg-[var(--md-surface-container-highest)]">
                      <button
                        type="button"
                        onClick={() => setCommissionType('fixed')}
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold md-transition ${
                          commissionType === 'fixed'
                            ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                            : 'text-[var(--md-on-surface-variant)]'
                        }`}
                      >
                        Fija (€)
                      </button>
                      <button
                        type="button"
                        onClick={() => setCommissionType('percent')}
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold md-transition ${
                          commissionType === 'percent'
                            ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                            : 'text-[var(--md-on-surface-variant)]'
                        }`}
                      >
                        Porcentaje (%)
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-[var(--md-on-surface-variant)] mb-1">
                        Compra ({commissionType === 'fixed' ? '€' : '%'})
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder={commissionType === 'fixed' ? '1,00' : '0,25'}
                        value={buyFeeRaw}
                        onChange={(e) => setBuyFeeRaw(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--md-on-surface-variant)] mb-1">
                        Venta ({commissionType === 'fixed' ? '€' : '%'})
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        disabled={!includeSellFee}
                        placeholder={commissionType === 'fixed' ? '1,00' : '0,25'}
                        value={sellFeeRaw}
                        onChange={(e) => setSellFeeRaw(e.target.value)}
                        className={`${inputCls} disabled:opacity-50`}
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 text-xs text-[var(--md-on-surface-variant)] cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={includeSellFee}
                      onChange={(e) => setIncludeSellFee(e.target.checked)}
                      className="h-4 w-4 accent-[var(--md-secondary)]"
                    />
                    <span>Descontar también comisión estimada de venta</span>
                  </label>
                </div>

                {/* Resultado neto en tiempo real */}
                {metrics?.valid && (
                  <div
                    className={`rounded-2xl p-4 sm:p-5 space-y-3 border ${
                      metrics.netPnLEur < -0.005
                        ? 'bg-[var(--md-error-container)]/45 border-[var(--md-error)]/25'
                        : 'bg-[var(--md-success-container)]/45 border-[var(--md-success)]/25'
                    }`}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">
                          Resultado neto estimado
                        </p>
                        <p
                          className={`text-3xl font-bold font-tabular tracking-tight mt-1 inline-flex items-center gap-2 ${
                            metrics.netPnLEur < -0.005
                              ? 'text-[var(--md-error)]'
                              : 'text-[var(--md-success)]'
                          }`}
                        >
                          {metrics.netPnLEur < -0.005 ? (
                            <IconTrendingDown width={22} height={22} className="w-[22px] h-[22px] shrink-0" />
                          ) : (
                            <IconTrendingUp width={22} height={22} className="w-[22px] h-[22px] shrink-0" />
                          )}
                          {formatCurrencyValue(metrics.netPnLEur, 'EUR', true)}
                        </p>
                      </div>
                      <span
                        className={`text-base font-bold font-tabular ${
                          metrics.netReturnPct < -0.005
                            ? 'text-[var(--md-error)]'
                            : 'text-[var(--md-success)]'
                        }`}
                      >
                        {metrics.netReturnPct >= 0 ? '+' : ''}
                        {metrics.netReturnPct.toFixed(2).replace('.', ',')}%
                      </span>
                    </div>

                    <div className="divide-y divide-[var(--md-outline-variant)]/35 text-xs">
                      <div className="py-2 flex items-center justify-between gap-2">
                        <span className="text-[var(--md-on-surface-variant)]">
                          Acciones en cartera
                        </span>
                        <span className="font-semibold font-tabular text-[var(--md-on-surface)]">
                          {metrics.effectiveShares.toLocaleString('es-ES', {
                            maximumFractionDigits: 6,
                          })}{' '}
                          acc.
                        </span>
                      </div>

                      <div className="py-2 flex items-center justify-between gap-2">
                        <span className="text-[var(--md-on-surface-variant)]">
                          Coste total (con compra)
                        </span>
                        <span className="font-semibold font-tabular text-[var(--md-on-surface)]">
                          {formatCurrencyValue(metrics.totalCostEur, 'EUR')}
                        </span>
                      </div>

                      <div className="py-2 flex items-center justify-between gap-2">
                        <span className="text-[var(--md-on-surface-variant)]">
                          Valor actual de mercado
                        </span>
                        <span className="font-semibold font-tabular text-[var(--md-on-surface)]">
                          {formatCurrencyValue(metrics.currentValueEur, 'EUR')}
                        </span>
                      </div>

                      <div className="py-2 flex items-center justify-between gap-2">
                        <span className="text-[var(--md-on-surface-variant)]">
                          Bruto (sin comisiones)
                        </span>
                        <span
                          className={`font-semibold font-tabular ${
                            metrics.grossPnLEur < -0.005
                              ? 'text-[var(--md-error)]'
                              : 'text-[var(--md-success)]'
                          }`}
                        >
                          {formatCurrencyValue(metrics.grossPnLEur, 'EUR', true)}
                        </span>
                      </div>

                      <div className="py-2 flex items-center justify-between gap-2">
                        <span className="text-[var(--md-on-surface-variant)]">
                          Comisiones (compra{includeSellFee ? ' + venta' : ''})
                        </span>
                        <span className="font-semibold font-tabular text-[var(--md-on-surface)]">
                          -{formatCurrencyValue(metrics.totalFeesEur, 'EUR')}
                        </span>
                      </div>

                      {metrics.breakEvenQuotePrice !== null && (
                        <div className="py-2 flex items-center justify-between gap-2">
                          <span className="text-[var(--md-on-surface-variant)]">
                            Mínimo para cubrir comisiones
                          </span>
                          <span className="font-semibold font-tabular text-[var(--md-on-surface)]">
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
                    className="flex-1 min-h-[48px] px-4 rounded-full bg-[var(--md-secondary)] text-[var(--md-on-secondary)] hover:opacity-90 text-sm font-semibold md-transition active:scale-[0.98] disabled:opacity-50"
                  >
                    {savingInv ? 'Guardando...' : 'Guardar inversión'}
                  </button>
                  {savedForSymbol && (
                    <button
                      type="button"
                      onClick={handleRemoveSavedPosition}
                      className="min-h-[48px] px-4 rounded-full bg-[var(--md-error-container)] text-[var(--md-on-error-container)] text-xs font-semibold hover:opacity-90 md-transition"
                    >
                      Eliminar
                    </button>
                  )}
                </div>

                {savedNotice && (
                  <p className="text-xs font-medium text-[var(--md-success)] flex items-center gap-1.5">
                    <IconCheckCircle width={16} height={16} className="w-4 h-4 shrink-0" />
                    <span>Inversión guardada localmente en tu dispositivo.</span>
                  </p>
                )}
              </form>
            )}
          </section>
        )}
      </div>

      {/* Lista de inversiones guardadas */}
      {investments.length > 0 && (
        <section className="rounded-[24px] bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]/45 overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--md-outline-variant)]/35">
            <h2 className="text-sm font-semibold text-[var(--md-on-surface)]">
              Inversiones guardadas ({investments.length})
            </h2>
          </div>
          <div className="divide-y divide-[var(--md-outline-variant)]/30">
            {investments.map((inv) => {
              const isCurrent = inv.symbol === selectedSymbol;
              return (
                <div
                  key={inv.symbol}
                  className={`min-h-[60px] px-5 sm:px-6 py-3 flex items-center justify-between gap-3 md-transition ${
                    isCurrent
                      ? 'bg-[var(--md-secondary-container)]/40'
                      : 'hover:bg-[var(--md-surface-container)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedSymbol(inv.symbol)}
                    className="flex-1 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] rounded-xl"
                  >
                    <p
                      className={`text-sm truncate ${
                        isCurrent ? 'font-bold text-[var(--md-on-surface)]' : 'font-medium text-[var(--md-on-surface)]'
                      }`}
                    >
                      {inv.label || inv.symbol}{' '}
                      <span className="text-xs font-code text-[var(--md-on-surface-variant)]">
                        ({inv.symbol})
                      </span>
                    </p>
                    <p className="text-xs font-tabular text-[var(--md-on-surface-variant)] mt-0.5">
                      Compra: {formatCurrencyValue(inv.entryPrice, inv.quoteCurrency)} ·{' '}
                      {inv.inputMode === 'amount'
                        ? `${formatCurrencyValue(inv.investedAmountEur, 'EUR')} invertidos`
                        : `${inv.shares.toLocaleString('es-ES', { maximumFractionDigits: 4 })} acc.`}
                    </p>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    {isCurrent && (
                      <IconCheck
                        width={16}
                        height={16}
                        className="w-4 h-4 text-[var(--md-secondary)]"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteInvestment(inv.symbol)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-error)] hover:bg-[var(--md-error-container)]/50"
                      aria-label={`Eliminar inversión ${inv.symbol}`}
                    >
                      <IconTrash width={16} height={16} className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
