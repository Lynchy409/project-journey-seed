import type { BacktestDetails } from "./backtest-news";

export type PatternRow = { label: string; count: number; pct: number };
export type BacktestPatternSummary = {
  total: number;
  htf: PatternRow[];
  execution: PatternRow[];
  trends: PatternRow[];
  aligned: number; // backtests with all filled timeframes pointing the same way
  trendCoverage: number;
  news: { news: number; clear: number; unknown: number };
  sessions: PatternRow[];
  avgRR: number | null;
};

const clean = (s?: string) => (s ?? "").trim().toLowerCase().replace(/\s+/g, " ");

function rank(values: string[], total: number, limit = 3): PatternRow[] {
  const map = new Map<string, { label: string; count: number }>();
  for (const v of values) {
    const k = clean(v);
    if (!k) continue;
    const cur = map.get(k) ?? { label: v.trim(), count: 0 };
    cur.count++;
    map.set(k, cur);
  }
  return [...map.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map((r) => ({ ...r, pct: total ? Math.round((r.count / total) * 100) : 0 }));
}

export function sessionOf(tradeAt?: string): string | null {
  const h = Number(tradeAt?.slice(11, 13));
  if (!tradeAt || !Number.isFinite(h) || tradeAt.length < 13) return null;
  if (h < 7) return "Asia (00–07)";
  if (h < 12) return "London (07–12)";
  if (h < 17) return "New York (12–17)";
  return "Late (17–24)";
}

export function backtestPatterns(rows: { details: unknown }[]): BacktestPatternSummary {
  const ds = rows.map((r) => (r.details && typeof r.details === "object" ? (r.details as BacktestDetails & { rr?: number | null }) : {}));
  const total = ds.length;
  let aligned = 0;
  let trendCoverage = 0;
  const trendCombos: string[] = [];
  const news = { news: 0, clear: 0, unknown: 0 };
  const rrs: number[] = [];
  for (const d of ds) {
    const vals = Object.entries(d.trends ?? {}).filter(([, v]) => v);
    if (vals.length) {
      trendCoverage++;
      trendCombos.push(vals.map(([tf, v]) => `${tf} ${v}`).join(" · "));
      if (vals.length >= 2 && vals.every(([, v]) => v === vals[0]![1] && v !== "range")) aligned++;
    }
    if (d.newsDay === true) news.news++;
    else if (d.newsDay === false) news.clear++;
    else news.unknown++;
    const rr = Number(d.rr);
    if (d.rr != null && Number.isFinite(rr) && rr > 0) rrs.push(rr);
  }
  return {
    total,
    htf: rank(ds.map((d) => d.htf ?? ""), total),
    execution: rank(ds.map((d) => d.execution ?? ""), total),
    trends: rank(trendCombos, total),
    aligned,
    trendCoverage,
    news,
    sessions: rank(ds.map((d) => sessionOf(d.tradeAt) ?? ""), total),
    avgRR: rrs.length ? Math.round((rrs.reduce((a, b) => a + b, 0) / rrs.length) * 100) / 100 : null,
  };
}
