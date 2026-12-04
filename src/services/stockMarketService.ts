export type StockTimeRange = '1d' | '5d' | '1mo' | '6mo' | '1y';

export interface StockPoint {
  timestamp: number; // unix seconds
  price: number;
}

export interface StockChartData {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  currentPrice: number;
  previousClose: number;
  dayHigh: number | null;
  dayLow: number | null;
  marketTime: number; // unix seconds
  fxToEur: number;
  points: StockPoint[];
  source: string;
  isSummarySeries?: boolean;
}

export interface PopularStockOption {
  symbol: string;
  label: string;
  market: string;
}

export interface StockSearchResult {
  symbol: string;
  name: string;
  exchange: string;
  price?: number;
  currency?: string;
}

export const POPULAR_STOCKS: PopularStockOption[] = [
  { symbol: 'AAPL', label: 'Apple', market: 'NASDAQ' },
  { symbol: 'MSFT', label: 'Microsoft', market: 'NASDAQ' },
  { symbol: 'NVDA', label: 'Nvidia', market: 'NASDAQ' },
  { symbol: 'AMZN', label: 'Amazon', market: 'NASDAQ' },
  { symbol: 'TSLA', label: 'Tesla', market: 'NASDAQ' },
  { symbol: 'GOOGL', label: 'Alphabet', market: 'NASDAQ' },
  { symbol: 'ITX.MC', label: 'Inditex', market: 'BME' },
  { symbol: 'SAN.MC', label: 'Santander', market: 'BME' },
  { symbol: 'BBVA.MC', label: 'BBVA', market: 'BME' },
  { symbol: 'IBE.MC', label: 'Iberdrola', market: 'BME' },
  { symbol: '^IBEX', label: 'IBEX 35', market: 'Índice' },
  { symbol: '^GSPC', label: 'S&P 500', market: 'Índice' },
  { symbol: 'VWCE.DE', label: 'VWCE ETF', market: 'XETRA' },
  { symbol: 'BTC-USD', label: 'Bitcoin', market: 'Crypto' },
  { symbol: 'ETH-USD', label: 'Ethereum', market: 'Crypto' },
];

const STOCK_PROXY_URL = (import.meta.env.VITE_STOCK_WORKER_URL ?? '')
  .trim()
  .replace(/\/+$/, '');

const RANGE_INTERVAL_MAP: Record<StockTimeRange, string> = {
  '1d': '5m',
  '5d': '15m',
  '1mo': '1d',
  '6mo': '1d',
  '1y': '1wk',
};

const fxCache = new Map<string, { rate: number; fetchedAt: number }>();
const chartCache = new Map<string, { data: StockChartData; fetchedAt: number }>();
const searchCache = new Map<string, { results: StockSearchResult[]; fetchedAt: number }>();

const FX_TTL_MS = 10 * 60 * 1000;
const CHART_TTL_MS = 20 * 1000;
const SEARCH_TTL_MS = 60 * 1000;

function buildProxyRequestUrl(proxyBase: string, targetUrl: string): string {
  if (proxyBase.includes('{url}')) {
    return proxyBase.replace('{url}', encodeURIComponent(targetUrl));
  }
  const sep = proxyBase.includes('?') ? '&' : '?';
  return `${proxyBase}${sep}url=${encodeURIComponent(targetUrl)}`;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 7000,
  init?: RequestInit
): Promise<T> {
  const controller = new AbortController();
  const externalSignal = init?.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(id);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function fetchFxRateToEur(currency: string): Promise<number> {
  const upper = currency.toUpperCase();
  if (!upper || upper === 'EUR') return 1;

  const isPence = currency === 'GBp' || currency === 'ILA';
  const baseCurrency = currency === 'GBp' ? 'GBP' : upper;

  const cached = fxCache.get(currency);
  if (cached && Date.now() - cached.fetchedAt < FX_TTL_MS) {
    return cached.rate;
  }

  let rate: number | null = null;

  try {
    const data = await fetchJsonWithTimeout<{ rates?: Record<string, number> }>(
      `https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(baseCurrency)}&symbols=EUR`,
      5500
    );
    if (typeof data.rates?.EUR === 'number' && data.rates.EUR > 0) {
      rate = data.rates.EUR;
    }
  } catch {
    // fallback below
  }

  if (rate === null) {
    try {
      const data = await fetchJsonWithTimeout<{ rates?: Record<string, number> }>(
        `https://open.er-api.com/v6/latest/${encodeURIComponent(baseCurrency)}`,
        5500
      );
      if (typeof data.rates?.EUR === 'number' && data.rates.EUR > 0) {
        rate = data.rates.EUR;
      }
    } catch {
      // fallback to 1
    }
  }

  const finalRate = rate !== null ? (isPence ? rate / 100 : rate) : 1;
  if (rate !== null) {
    fxCache.set(currency, { rate: finalRate, fetchedAt: Date.now() });
  }
  return finalRate;
}

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      meta?: {
        symbol?: string;
        shortName?: string;
        longName?: string;
        currency?: string;
        exchangeName?: string;
        fullExchangeName?: string;
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        regularMarketDayHigh?: number;
        regularMarketDayLow?: number;
        regularMarketTime?: number;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          close?: Array<number | null>;
        }>;
      };
    }>;
    error?: { description?: string } | null;
  };
}

async function fetchYahooChart(
  symbol: string,
  range: StockTimeRange
): Promise<YahooChartResponse> {
  const interval = RANGE_INTERVAL_MAP[range];
  const encodedSymbol = encodeURIComponent(symbol.trim().toUpperCase());
  const y1 = `https://query1.finance.yahoo.com/v8/finance/chart/${encodedSymbol}?interval=${interval}&range=${range}`;
  const y2 = `https://query2.finance.yahoo.com/v8/finance/chart/${encodedSymbol}?interval=${interval}&range=${range}`;

  const candidates: Array<{ url: string; timeout: number }> = STOCK_PROXY_URL
    ? [
        { url: buildProxyRequestUrl(STOCK_PROXY_URL, y1), timeout: 8000 },
        { url: buildProxyRequestUrl(STOCK_PROXY_URL, y2), timeout: 8000 },
      ]
    : [
        {
          url: `https://api.allorigins.win/raw?url=${encodeURIComponent(y1)}`,
          timeout: 4500,
        },
      ];

  let lastError: unknown = null;
  for (const candidate of candidates) {
    try {
      const json = await fetchJsonWithTimeout<YahooChartResponse>(
        candidate.url,
        candidate.timeout
      );
      if (json?.chart?.result?.[0]) {
        return json;
      }
      if (json?.chart?.error?.description) {
        throw new Error(json.chart.error.description);
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('No se pudieron obtener cotizaciones en este momento.');
}

async function parseYahooResponse(
  symbol: string,
  response: YahooChartResponse
): Promise<StockChartData> {
  const result = response.chart?.result?.[0];
  if (!result || !result.meta) {
    throw new Error(`No se encontró el ticker "${symbol}".`);
  }

  const meta = result.meta;
  const timestamps = result.timestamp ?? [];
  const closes = result.indicators?.quote?.[0]?.close ?? [];

  const points: StockPoint[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const price = closes[i];
    if (typeof price === 'number' && Number.isFinite(price)) {
      points.push({ timestamp: timestamps[i], price });
    }
  }

  const currentPrice =
    typeof meta.regularMarketPrice === 'number' && Number.isFinite(meta.regularMarketPrice)
      ? meta.regularMarketPrice
      : points.length > 0
        ? points[points.length - 1].price
        : 0;

  if (currentPrice <= 0) {
    throw new Error(`Sin cotización disponible para "${symbol}".`);
  }

  const previousClose =
    typeof meta.chartPreviousClose === 'number' && Number.isFinite(meta.chartPreviousClose)
      ? meta.chartPreviousClose
      : typeof meta.previousClose === 'number' && Number.isFinite(meta.previousClose)
        ? meta.previousClose
        : points.length > 0
          ? points[0].price
          : currentPrice;

  const currency = meta.currency || 'USD';
  const fxToEur = await fetchFxRateToEur(currency);
  const knownLabel = POPULAR_STOCKS.find((s) => s.symbol === symbol)?.label;

  return {
    symbol: meta.symbol || symbol,
    name: meta.shortName || meta.longName || knownLabel || symbol,
    exchange: meta.fullExchangeName || meta.exchangeName || 'Bolsa',
    currency,
    currentPrice,
    previousClose,
    dayHigh: typeof meta.regularMarketDayHigh === 'number' ? meta.regularMarketDayHigh : null,
    dayLow: typeof meta.regularMarketDayLow === 'number' ? meta.regularMarketDayLow : null,
    marketTime: meta.regularMarketTime || Math.floor(Date.now() / 1000),
    fxToEur,
    points:
      points.length > 0
        ? points
        : [{ timestamp: Math.floor(Date.now() / 1000), price: currentPrice }],
    source: 'Yahoo Finance',
    isSummarySeries: false,
  };
}

const COINGECKO_ID_MAP: Record<string, { id: string; name: string }> = {
  BTC: { id: 'bitcoin', name: 'Bitcoin' },
  ETH: { id: 'ethereum', name: 'Ethereum' },
  SOL: { id: 'solana', name: 'Solana' },
  XRP: { id: 'ripple', name: 'XRP' },
  ADA: { id: 'cardano', name: 'Cardano' },
  DOGE: { id: 'dogecoin', name: 'Dogecoin' },
};

async function fetchBinanceCrypto(
  symbol: string,
  range: StockTimeRange
): Promise<StockChartData | null> {
  const upper = symbol.trim().toUpperCase();
  const match = upper.match(/^([A-Z0-9]+)-(USD|EUR)$/);
  if (!match) return null;

  const baseCoin = match[1];
  const quoteAsset = match[2] === 'EUR' ? 'EUR' : 'USDT';
  const currency = match[2];
  const pair = `${baseCoin}${quoteAsset}`;

  const intervalMap: Record<StockTimeRange, { interval: string; limit: number }> = {
    '1d': { interval: '5m', limit: 288 },
    '5d': { interval: '15m', limit: 480 },
    '1mo': { interval: '1d', limit: 30 },
    '6mo': { interval: '1d', limit: 180 },
    '1y': { interval: '1w', limit: 52 },
  };
  const cfg = intervalMap[range];

  try {
    const klines = await fetchJsonWithTimeout<Array<[number, string, string, string, string]>>(
      `https://api.binance.com/api/v3/klines?symbol=${pair}&interval=${cfg.interval}&limit=${cfg.limit}`,
      6000
    );
    if (!Array.isArray(klines) || klines.length === 0) return null;

    const points: StockPoint[] = klines.map((k) => ({
      timestamp: Math.floor(k[0] / 1000),
      price: Number(k[4]),
    }));
    const currentPrice = points[points.length - 1].price;
    const previousClose = points[0].price;
    const highs = klines.map((k) => Number(k[2]));
    const lows = klines.map((k) => Number(k[3]));
    const fxToEur = await fetchFxRateToEur(currency);

    return {
      symbol: upper,
      name: POPULAR_STOCKS.find((s) => s.symbol === upper)?.label ?? baseCoin,
      exchange: 'Binance Spot',
      currency,
      currentPrice,
      previousClose,
      dayHigh: Math.max(...highs),
      dayLow: Math.min(...lows),
      marketTime: points[points.length - 1].timestamp,
      fxToEur,
      points,
      source: 'Binance API',
      isSummarySeries: false,
    };
  } catch {
    return null;
  }
}

async function fetchCoinGeckoCrypto(
  symbol: string,
  range: StockTimeRange
): Promise<StockChartData | null> {
  const upper = symbol.trim().toUpperCase();
  const match = upper.match(/^([A-Z0-9]+)-(USD|EUR)$/);
  if (!match) return null;

  const coinInfo = COINGECKO_ID_MAP[match[1]];
  if (!coinInfo) return null;

  const currency = match[2];
  const daysMap: Record<StockTimeRange, number> = {
    '1d': 1,
    '5d': 5,
    '1mo': 30,
    '6mo': 180,
    '1y': 365,
  };

  try {
    const data = await fetchJsonWithTimeout<{ prices?: Array<[number, number]> }>(
      `https://api.coingecko.com/api/v3/coins/${coinInfo.id}/market_chart?vs_currency=${currency.toLowerCase()}&days=${daysMap[range]}`,
      6500
    );
    const rawPrices = data.prices ?? [];
    if (rawPrices.length === 0) return null;

    const points: StockPoint[] = rawPrices.map(([tsMs, price]) => ({
      timestamp: Math.floor(tsMs / 1000),
      price,
    }));
    const currentPrice = points[points.length - 1].price;
    const previousClose = points[0].price;
    const priceValues = points.map((p) => p.price);
    const fxToEur = await fetchFxRateToEur(currency);

    return {
      symbol: upper,
      name: coinInfo.name,
      exchange: 'CoinGecko',
      currency,
      currentPrice,
      previousClose,
      dayHigh: Math.max(...priceValues),
      dayLow: Math.min(...priceValues),
      marketTime: points[points.length - 1].timestamp,
      fxToEur,
      points,
      source: 'CoinGecko API',
      isSummarySeries: false,
    };
  } catch {
    return null;
  }
}

const YAHOO_TO_TV_TICKERS: Record<string, string[]> = {
  AAPL: ['NASDAQ:AAPL'],
  MSFT: ['NASDAQ:MSFT'],
  NVDA: ['NASDAQ:NVDA'],
  AMZN: ['NASDAQ:AMZN'],
  TSLA: ['NASDAQ:TSLA'],
  GOOGL: ['NASDAQ:GOOGL'],
  META: ['NASDAQ:META'],
  NFLX: ['NASDAQ:NFLX'],
  '^IBEX': ['BME:IBC', 'TVC:IBEX35'],
  '^GSPC': ['SP:SPX'],
  '^IXIC': ['NASDAQ:IXIC'],
  '^NDX': ['NASDAQ:NDX'],
  '^DJI': ['DJ:DJI'],
  '^GDAXI': ['XETR:DAX'],
  'BTC-USD': ['CRYPTO:BTCUSD'],
  'ETH-USD': ['CRYPTO:ETHUSD'],
};

function mapSymbolToTradingViewCandidates(symbol: string): {
  exactTickers: string[];
  bareTicker: string;
} {
  const upper = symbol.trim().toUpperCase();
  if (YAHOO_TO_TV_TICKERS[upper]) {
    return {
      exactTickers: YAHOO_TO_TV_TICKERS[upper],
      bareTicker: upper.replace('^', ''),
    };
  }
  if (upper.endsWith('.MC')) {
    const base = upper.slice(0, -3);
    return { exactTickers: [`BME:${base}`], bareTicker: base };
  }
  if (upper.endsWith('.DE')) {
    const base = upper.slice(0, -3);
    return { exactTickers: [`XETR:${base}`], bareTicker: base };
  }
  if (upper.endsWith('.PA')) {
    const base = upper.slice(0, -3);
    return { exactTickers: [`EURONEXT:${base}`], bareTicker: base };
  }
  if (upper.endsWith('.L')) {
    const base = upper.slice(0, -2);
    return { exactTickers: [`LSE:${base}`], bareTicker: base };
  }
  if (upper.endsWith('-USD')) {
    const base = upper.slice(0, -4);
    return { exactTickers: [`CRYPTO:${base}USD`], bareTicker: `${base}USD` };
  }
  return {
    exactTickers: [`NASDAQ:${upper}`, `NYSE:${upper}`],
    bareTicker: upper,
  };
}

function mapTvRowToYahooSymbol(tvSymbol: string, rawTicker: string, exchange: string): string {
  const ex = exchange.toUpperCase();
  const base = rawTicker.trim().toUpperCase();
  if (tvSymbol === 'BME:IBC' || tvSymbol === 'TVC:IBEX35') return '^IBEX';
  if (tvSymbol === 'SP:SPX') return '^GSPC';
  if (tvSymbol === 'NASDAQ:IXIC') return '^IXIC';
  if (tvSymbol === 'NASDAQ:NDX') return '^NDX';
  if (ex === 'BME') return `${base}.MC`;
  if (ex === 'XETR') return `${base}.DE`;
  if (ex === 'EURONEXT') return `${base}.PA`;
  if (ex === 'LSE') return `${base}.L`;
  if (ex === 'CRYPTO' && base.endsWith('USD')) {
    return `${base.slice(0, -3)}-USD`;
  }
  return base;
}

function inferCurrencyFromExchange(exchange: string, rawCurrency: unknown): string {
  if (typeof rawCurrency === 'string' && rawCurrency.trim()) {
    return rawCurrency.trim().toUpperCase();
  }
  const ex = exchange.toUpperCase();
  if (['BME', 'XETR', 'EURONEXT', 'MIL', 'TVC', 'EUROTLX'].includes(ex)) {
    return 'EUR';
  }
  if (ex === 'LSE') return 'GBP';
  return 'USD';
}

interface TradingViewScanResponse {
  data?: Array<{
    s: string;
    d: Array<number | string | null>;
  }>;
}

function anchorFromPerf(current: number, perfPct: unknown): number {
  if (typeof perfPct !== 'number' || !Number.isFinite(perfPct) || perfPct <= -99) {
    return current;
  }
  return current / (1 + perfPct / 100);
}

async function fetchTradingViewFallback(
  symbol: string,
  range: StockTimeRange
): Promise<StockChartData | null> {
  const { exactTickers, bareTicker } = mapSymbolToTradingViewCandidates(symbol);
  const columns = [
    'close',
    'open',
    'high',
    'low',
    'change',
    'description',
    'currency',
    'exchange',
    'Perf.W',
    'Perf.1M',
    'Perf.6M',
    'Perf.Y',
  ];

  const postScan = (payload: unknown) =>
    fetchJsonWithTimeout<TradingViewScanResponse>(
      'https://scanner.tradingview.com/global/scan',
      6000,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify(payload),
      }
    );

  let row: NonNullable<TradingViewScanResponse['data']>[number] | undefined;

  try {
    const exactRes = await postScan({
      symbols: { tickers: exactTickers },
      columns,
    });
    row = exactRes.data?.find((item) => typeof item.d?.[0] === 'number');
  } catch {
    // try filter query below
  }

  if (!row) {
    try {
      const searchRes = await postScan({
        filter: [{ left: 'name', operation: 'equal', right: bareTicker }],
        columns,
        range: [0, 8],
      });
      const validRows = (searchRes.data ?? []).filter(
        (item) => typeof item.d?.[0] === 'number'
      );
      row =
        validRows.find((item) =>
          ['NASDAQ', 'NYSE', 'BME', 'XETR', 'EURONEXT', 'LSE', 'AMEX'].includes(
            String(item.d[7] ?? '').toUpperCase()
          )
        ) ?? validRows[0];
    } catch {
      return null;
    }
  }

  if (!row || typeof row.d?.[0] !== 'number' || row.d[0] <= 0) {
    return null;
  }

  const close = row.d[0] as number;
  const rawOpen = row.d[1];
  const rawHigh = row.d[2];
  const rawLow = row.d[3];
  const changePct = row.d[4];
  const description = typeof row.d[5] === 'string' ? row.d[5] : null;
  const rawCurrency = row.d[6];
  const rawExchange = typeof row.d[7] === 'string' ? row.d[7] : null;
  const perfW = row.d[8];
  const perf1M = row.d[9];
  const perf6M = row.d[10];
  const perfY = row.d[11];

  const open = typeof rawOpen === 'number' && rawOpen > 0 ? rawOpen : close;
  const high = typeof rawHigh === 'number' && rawHigh > 0 ? rawHigh : close;
  const low = typeof rawLow === 'number' && rawLow > 0 ? rawLow : close;
  const previousClose = anchorFromPerf(close, changePct);
  const exchange = rawExchange || row.s.split(':')[0] || 'Bolsa';
  const currency = inferCurrencyFromExchange(exchange, rawCurrency);
  const fxToEur = await fetchFxRateToEur(currency);

  const nowSec = Math.floor(Date.now() / 1000);
  const daySec = 86400;

  let points: StockPoint[];
  if (range === '1d') {
    const firstExtreme =
      Math.abs(open - low) <= Math.abs(open - high) ? low : high;
    const secondExtreme = firstExtreme === low ? high : low;
    points = [
      { timestamp: nowSec - 28800, price: previousClose },
      { timestamp: nowSec - 21600, price: open },
      { timestamp: nowSec - 14400, price: firstExtreme },
      { timestamp: nowSec - 7200, price: secondExtreme },
      { timestamp: nowSec, price: close },
    ];
  } else if (range === '5d') {
    points = [
      { timestamp: nowSec - 5 * daySec, price: anchorFromPerf(close, perfW) },
      { timestamp: nowSec - 1 * daySec, price: previousClose },
      { timestamp: nowSec - 21600, price: open },
      { timestamp: nowSec, price: close },
    ];
  } else if (range === '1mo') {
    points = [
      { timestamp: nowSec - 30 * daySec, price: anchorFromPerf(close, perf1M) },
      { timestamp: nowSec - 7 * daySec, price: anchorFromPerf(close, perfW) },
      { timestamp: nowSec - 1 * daySec, price: previousClose },
      { timestamp: nowSec, price: close },
    ];
  } else if (range === '6mo') {
    points = [
      { timestamp: nowSec - 180 * daySec, price: anchorFromPerf(close, perf6M) },
      { timestamp: nowSec - 30 * daySec, price: anchorFromPerf(close, perf1M) },
      { timestamp: nowSec - 7 * daySec, price: anchorFromPerf(close, perfW) },
      { timestamp: nowSec, price: close },
    ];
  } else {
    points = [
      { timestamp: nowSec - 365 * daySec, price: anchorFromPerf(close, perfY) },
      { timestamp: nowSec - 180 * daySec, price: anchorFromPerf(close, perf6M) },
      { timestamp: nowSec - 30 * daySec, price: anchorFromPerf(close, perf1M) },
      { timestamp: nowSec - 7 * daySec, price: anchorFromPerf(close, perfW) },
      { timestamp: nowSec, price: close },
    ];
  }

  const knownLabel = POPULAR_STOCKS.find((s) => s.symbol === symbol)?.label;

  return {
    symbol,
    name: description || knownLabel || symbol,
    exchange,
    currency,
    currentPrice: close,
    previousClose,
    dayHigh: high,
    dayLow: low,
    marketTime: nowSec,
    fxToEur,
    points,
    source: 'TradingView',
    isSummarySeries: true,
  };
}

interface YahooSearchResponse {
  quotes?: Array<{
    symbol?: string;
    shortname?: string;
    longname?: string;
    exchDisp?: string;
    exchange?: string;
    quoteType?: string;
  }>;
}

export async function searchStockSymbols(
  rawQuery: string,
  signal?: AbortSignal
): Promise<StockSearchResult[]> {
  const query = rawQuery.trim();
  if (!query) return [];

  const lower = query.toLowerCase();
  const cacheKey = lower;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < SEARCH_TTL_MS) {
    return cached.results;
  }

  // Instant local matches from popular picks
  const localMatches: StockSearchResult[] = POPULAR_STOCKS.filter(
    (opt) =>
      opt.symbol.toLowerCase().includes(lower) ||
      opt.label.toLowerCase().includes(lower) ||
      opt.market.toLowerCase().includes(lower)
  ).map((opt) => ({
    symbol: opt.symbol,
    name: opt.label,
    exchange: opt.market,
  }));

  const dedupe = (list: StockSearchResult[]) => {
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

  // 1. Yahoo Finance search if proxy endpoint is configured
  if (STOCK_PROXY_URL) {
    try {
      const ySearchUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=8&newsCount=0&lang=es-ES`;
      const data = await fetchJsonWithTimeout<YahooSearchResponse>(
        buildProxyRequestUrl(STOCK_PROXY_URL, ySearchUrl),
        4500,
        { signal }
      );
      const allowedTypes = new Set([
        'EQUITY',
        'ETF',
        'INDEX',
        'CRYPTOCURRENCY',
        'MUTUALFUND',
      ]);
      const remoteMatches: StockSearchResult[] = (data.quotes ?? [])
        .filter((q) => q.symbol && (!q.quoteType || allowedTypes.has(q.quoteType)))
        .map((q) => ({
          symbol: String(q.symbol),
          name: q.longname || q.shortname || String(q.symbol),
          exchange: q.exchDisp || q.exchange || 'Bolsa',
        }));

      if (remoteMatches.length > 0) {
        const merged = dedupe([...localMatches, ...remoteMatches]);
        searchCache.set(cacheKey, { results: merged, fetchedAt: Date.now() });
        return merged;
      }
    } catch {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    }
  }

  // 2. Native-CORS TradingView Scanner search (US + Spain)
  try {
    const scanMarket = (endpoint: string) =>
      fetchJsonWithTimeout<TradingViewScanResponse>(endpoint, 4000, {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({
          filter: [
            { left: 'type', operation: 'in_range', right: ['stock', 'fund', 'index'] },
            { left: 'name,description', operation: 'match', right: query },
          ],
          sort: { sortBy: 'market_cap_basic', sortOrder: 'desc' },
          columns: ['name', 'close', 'description', 'currency', 'exchange'],
          range: [0, 5],
        }),
      });

    const [spainRes, usRes] = await Promise.allSettled([
      scanMarket('https://scanner.tradingview.com/spain/scan'),
      scanMarket('https://scanner.tradingview.com/america/scan'),
    ]);

    const tvMatches: StockSearchResult[] = [];
    for (const settled of [spainRes, usRes]) {
      if (settled.status !== 'fulfilled') continue;
      for (const row of settled.value.data ?? []) {
        const rawTicker = typeof row.d?.[0] === 'string' ? row.d[0] : '';
        const price = typeof row.d?.[1] === 'number' ? row.d[1] : undefined;
        const desc = typeof row.d?.[2] === 'string' ? row.d[2] : rawTicker;
        const exch = typeof row.d?.[4] === 'string' ? row.d[4] : row.s.split(':')[0] || '';
        const curr = inferCurrencyFromExchange(exch, row.d?.[3]);
        if (!rawTicker) continue;

        tvMatches.push({
          symbol: mapTvRowToYahooSymbol(row.s, rawTicker, exch),
          name: desc,
          exchange: exch,
          price,
          currency: curr,
        });
      }
    }

    const merged = dedupe([...localMatches, ...tvMatches]);
    if (merged.length > 0) {
      searchCache.set(cacheKey, { results: merged, fetchedAt: Date.now() });
    }
    return merged;
  } catch {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    return dedupe(localMatches);
  }
}

export async function fetchStockChart(
  rawSymbol: string,
  range: StockTimeRange,
  forceRefresh = false
): Promise<StockChartData> {
  const symbol = rawSymbol.trim().toUpperCase();
  if (!symbol) {
    throw new Error('Introduce un símbolo bursátil válido (ej. AAPL, ITX.MC, ^IBEX).');
  }

  const cacheKey = `${symbol}:${range}`;
  const cached = chartCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < CHART_TTL_MS) {
    return cached.data;
  }

  // 1. Fast native-CORS path for crypto pairs when no custom proxy is set
  if (!STOCK_PROXY_URL && /^([A-Z0-9]+)-(USD|EUR)$/.test(symbol)) {
    const binance = await fetchBinanceCrypto(symbol, range);
    if (binance) {
      chartCache.set(cacheKey, { data: binance, fetchedAt: Date.now() });
      return binance;
    }
    const gecko = await fetchCoinGeckoCrypto(symbol, range);
    if (gecko) {
      chartCache.set(cacheKey, { data: gecko, fetchedAt: Date.now() });
      return gecko;
    }
  }

  // 2. Yahoo Finance chart
  let yahooError: unknown = null;
  try {
    const response = await fetchYahooChart(symbol, range);
    const chartData = await parseYahooResponse(symbol, response);
    chartCache.set(cacheKey, { data: chartData, fetchedAt: Date.now() });
    return chartData;
  } catch (err) {
    yahooError = err;
  }

  // 3. Crypto fallback
  if (/^([A-Z0-9]+)-(USD|EUR)$/.test(symbol)) {
    const binance = await fetchBinanceCrypto(symbol, range);
    if (binance) {
      chartCache.set(cacheKey, { data: binance, fetchedAt: Date.now() });
      return binance;
    }
    const gecko = await fetchCoinGeckoCrypto(symbol, range);
    if (gecko) {
      chartCache.set(cacheKey, { data: gecko, fetchedAt: Date.now() });
      return gecko;
    }
  }

  // 4. Native-CORS TradingView fallback
  const tvFallback = await fetchTradingViewFallback(symbol, range);
  if (tvFallback) {
    chartCache.set(cacheKey, { data: tvFallback, fetchedAt: Date.now() });
    return tvFallback;
  }

  throw new Error(
    yahooError instanceof Error
      ? `No se pudo cargar ${symbol}: ${yahooError.message}`
      : `No se pudo cargar ${symbol}. Verifica el símbolo o tu conexión.`
  );
}
