import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/app/AppShell";
import { backtestsQuery } from "@/lib/trade";
import { backtestPatterns, type PatternRow } from "@/lib/backtest-patterns";

function Rows({ title, rows }: { title: string; rows: PatternRow[] }) {
  if (!rows.length) return null;
  return (
    <div className="mt-3">
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{title}</p>
      <div className="mt-1.5 space-y-1.5">
        {rows.map((r) => (
          <div key={r.label}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-sm font-semibold">
              <span className="truncate">{r.label}</span>
              <span className="shrink-0 text-muted-foreground">{r.count} · {r.pct}%</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-secondary">
              <div className="h-1.5 rounded-full bg-trading" style={{ width: `${r.pct}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** What logged backtests have in common — pure counts from saved data, no AI. */
export function BacktestPatterns() {
  const { data } = useQuery(backtestsQuery);
  if (!data?.length) return null;
  const s = backtestPatterns(data);
  const small = s.total < 10;
  return (
    <Card>
      <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Common patterns</p>
      <p className="mt-1 text-2xl font-extrabold leading-none">{s.total} backtest{s.total === 1 ? "" : "s"}</p>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-secondary p-2">
          <p className="text-lg font-extrabold">{s.trendCoverage ? `${Math.round((s.aligned / s.trendCoverage) * 100)}%` : "—"}</p>
          <p className="text-[10px] font-bold uppercase text-muted-foreground">TFs aligned</p>
        </div>
        <div className="rounded-2xl bg-secondary p-2">
          <p className="text-lg font-extrabold">{s.news.news}/{s.news.news + s.news.clear}</p>
          <p className="text-[10px] font-bold uppercase text-muted-foreground">News days</p>
        </div>
        <div className="rounded-2xl bg-secondary p-2">
          <p className="text-lg font-extrabold">{s.avgRR != null ? `1:${s.avgRR}` : "—"}</p>
          <p className="text-[10px] font-bold uppercase text-muted-foreground">Avg RR</p>
        </div>
      </div>
      <Rows title="Top HTF confluence" rows={s.htf} />
      <Rows title="Top execution" rows={s.execution} />
      <Rows title="Trend at entry" rows={s.trends} />
      <Rows title="Time of trade" rows={s.sessions} />
      {small && (
        <p className="mt-3 text-xs font-medium text-muted-foreground">
          Under 10 backtests — patterns are early hints, not proof yet.
        </p>
      )}
    </Card>
  );
}
