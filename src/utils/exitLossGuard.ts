import type { Trade } from '@/types';

/**
 * Force exits below this current profit ratio (+0.1%) need an explicit checkbox confirmation,
 * regardless of the "confirm dialog" setting. Force exits bypass the strategy's exit_profit_only,
 * so this guard is the only thing between a misclick and a realized loss.
 */
export const EXIT_LOSS_GUARD_RATIO = 0.001;

export const EXIT_LOSS_CHECKBOX_LABEL = 'I understand this will close at a loss';

/** True if exiting this trade now would (or might) realize a loss. Unknown profit counts as a loss. */
export function isLossExit(trade: Trade): boolean {
  return trade.profit_ratio === null || trade.profit_ratio < EXIT_LOSS_GUARD_RATIO;
}

/** One-line description of a trade's current profit, e.g. "Trade 12 (XYZ/USDT:USDT): -4.200% (-3.100 USDT)". */
export function lossExitLine(trade: Trade, decimals = 3): string {
  const abs = isNotUndefined(trade.profit_abs)
    ? ` (${formatPriceCurrency(trade.profit_abs, trade.quote_currency ?? '', decimals)})`
    : '';
  return `Trade ${trade.trade_id} (${trade.pair}): ${formatPercent(trade.profit_ratio, 2)}${abs}`;
}
