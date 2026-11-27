/**
 * Domain rules and thresholds for Settle Up (Day 6.5).
 * Every constant is referenced by both domain logic and the About page.
 */
export const SETTLED_EPSILON = 0.005;
export const UNSETTLED_REMINDER_DAYS = 14;
export const PERCENT_TOTAL = 100;
export const PERCENT_TOLERANCE = 0.01;
export const EXACT_TOLERANCE = 0.005;
export const DEFAULT_BASE_CURRENCY = 'AUD';
export const SUPPORTED_CURRENCIES = ['AUD', 'EUR', 'USD', 'GBP', 'NZD', 'JPY'] as const;
export const DEFAULT_FX_RATES: Record<string, number> = {
  AUD: 1,
  EUR: 1.66,
  USD: 1.54,
  GBP: 1.95,
  NZD: 0.91,
  JPY: 0.0102,
};
