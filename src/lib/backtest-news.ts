import type { NewsEvent } from "./economic-calendar";

export type BacktestDetails = {
  trends?: Record<string, string>;
  htf?: string;
  execution?: string;
  entry?: string;
  stop?: string;
  target?: string;
  tradeAt?: string; // local datetime "YYYY-MM-DDTHH:mm"
  newsDay?: boolean | null;
  newsEvents?: string[];
};

export function pairCurrencies(market: string): string[] {
  const m = market.toUpperCase().replace(/[^A-Z]/g, "");
  return m.length >= 6 ? [m.slice(0, 3), m.slice(3, 6)] : [];
}

/** Same-day high/medium events for the pair's currencies, or null when the date isn't covered by the feed. */
export function newsForTrade(events: NewsEvent[], market: string, tradeAt: string) {
  const day = tradeAt.slice(0, 10);
  if (!day || !events.length) return null;
  const days = events.map((e) => e.instant.slice(0, 10)).sort();
  if (day < days[0]! || day > days[days.length - 1]!) return null;
  const cur = pairCurrencies(market);
  const at = Date.parse(tradeAt);
  return events
    .filter((e) => e.instant.slice(0, 10) === day && (!cur.length || cur.includes(e.currency)))
    .map((e) => ({ ...e, minutesAway: Number.isFinite(at) ? Math.round((Date.parse(e.instant) - at) / 60000) : null }));
}

export function rrOf(entry: string, stop: string, target: string): number | null {
  const [e, s, t] = [entry, stop, target].map(Number);
  if (![e, s, t].every(Number.isFinite) || e === s) return null;
  return Math.round((Math.abs(t! - e!) / Math.abs(e! - s!)) * 100) / 100;
}
