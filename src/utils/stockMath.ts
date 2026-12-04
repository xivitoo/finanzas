import type { StockInvestment } from '../types/budget';

export interface InvestmentMetrics {
  valid: boolean;
  effectiveShares: number;
  principalEur: number;
  buyFeeEur: number;
  totalCostEur: number;
  currentValueEur: number;
  sellFeeEur: number;
  totalFeesEur: number;
  netProceedsEur: number;
  grossPnLEur: number;
  netPnLEur: number;
  netReturnPct: number;
  breakEvenQuotePrice: number | null;
}

export function parseDecimalInput(raw: string): number {
  const cleaned = raw.trim().replace(/\s/g, '').replace(',', '.');
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export function formatCurrencyValue(value: number, currency = 'EUR', showSign = false): string {
  const isNeg = value < -0.0001;
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: abs > 0 && abs < 1 ? 4 : 2,
  });
  const symbol =
    currency === 'EUR'
      ? '€'
      : currency === 'USD'
        ? '$'
        : currency === 'GBP'
          ? '£'
          : currency;
  const prefix = isNeg ? '-' : showSign && abs > 0.0001 ? '+' : '';
  return currency === 'USD' || currency === 'GBP'
    ? `${prefix}${symbol}${formatted}`
    : `${prefix}${formatted} ${symbol}`;
}

export function calculateInvestmentMetrics(
  inv: Pick<
    StockInvestment,
    | 'inputMode'
    | 'investedAmountEur'
    | 'shares'
    | 'entryPrice'
    | 'commissionType'
    | 'buyCommissionValue'
    | 'sellCommissionValue'
    | 'includeSellCommission'
  >,
  currentPriceQuote: number,
  fxToEur: number
): InvestmentMetrics {
  const safeFx = fxToEur > 0 ? fxToEur : 1;
  const entryPrice = Math.max(0, inv.entryPrice);
  const currentPrice = Math.max(0, currentPriceQuote);

  let effectiveShares = 0;
  let principalEur = 0;

  if (inv.inputMode === 'amount') {
    principalEur = Math.max(0, inv.investedAmountEur);
    effectiveShares = entryPrice > 0 ? principalEur / (entryPrice * safeFx) : 0;
  } else {
    effectiveShares = Math.max(0, inv.shares);
    principalEur = effectiveShares * entryPrice * safeFx;
  }

  const valid = effectiveShares > 0 && entryPrice > 0 && currentPrice > 0;
  if (!valid) {
    return {
      valid: false,
      effectiveShares: 0,
      principalEur: 0,
      buyFeeEur: 0,
      totalCostEur: 0,
      currentValueEur: 0,
      sellFeeEur: 0,
      totalFeesEur: 0,
      netProceedsEur: 0,
      grossPnLEur: 0,
      netPnLEur: 0,
      netReturnPct: 0,
      breakEvenQuotePrice: null,
    };
  }

  const buyFeeVal = Math.max(0, inv.buyCommissionValue);
  const sellFeeVal = Math.max(0, inv.sellCommissionValue);

  const buyFeeEur =
    inv.commissionType === 'fixed' ? buyFeeVal : principalEur * (buyFeeVal / 100);
  const totalCostEur = principalEur + buyFeeEur;

  const currentValueEur = effectiveShares * currentPrice * safeFx;

  let sellFeeEur = 0;
  if (inv.includeSellCommission) {
    sellFeeEur =
      inv.commissionType === 'fixed' ? sellFeeVal : currentValueEur * (sellFeeVal / 100);
  }

  const totalFeesEur = buyFeeEur + sellFeeEur;
  const netProceedsEur = currentValueEur - sellFeeEur;
  const grossPnLEur = currentValueEur - principalEur;
  const netPnLEur = netProceedsEur - totalCostEur;
  const netReturnPct = totalCostEur > 0 ? (netPnLEur / totalCostEur) * 100 : 0;

  // Break-even price in asset quote currency
  let breakEvenQuotePrice: number | null = null;
  if (inv.includeSellCommission && inv.commissionType === 'percent') {
    const sellRate = Math.min(0.99, sellFeeVal / 100);
    const neededGrossEur = totalCostEur / (1 - sellRate);
    breakEvenQuotePrice = neededGrossEur / (effectiveShares * safeFx);
  } else {
    const fixedSellEur = inv.includeSellCommission ? sellFeeVal : 0;
    const neededGrossEur = totalCostEur + fixedSellEur;
    breakEvenQuotePrice = neededGrossEur / (effectiveShares * safeFx);
  }

  return {
    valid: true,
    effectiveShares,
    principalEur,
    buyFeeEur,
    totalCostEur,
    currentValueEur,
    sellFeeEur,
    totalFeesEur,
    netProceedsEur,
    grossPnLEur,
    netPnLEur,
    netReturnPct,
    breakEvenQuotePrice,
  };
}
