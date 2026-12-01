import { test } from "node:test";
import assert from "node:assert/strict";
import { newsForTrade, rrOf } from "../src/lib/backtest-news";
const ev = (currency: string, instant: string) => ({ title: "CPI", currency, date: "", time: "", instant, impact: "High" as const, forecast: "", previous: "", url: "" });
const events = [ev("USD", "2026-12-01T13:30:00.000Z"), ev("JPY", "2026-12-01T23:50:00.000Z"), ev("USD", "2026-12-04T13:30:00.000Z")];
test("matches pair currency news on the trade day", () => {
  const r = newsForTrade(events, "GBPUSD", "2026-12-01T13:00")!;
  assert.equal(r.length, 1);
  assert.equal(r[0]!.currency, "USD");
});
test("unknown when date is outside the calendar", () => {
  assert.equal(newsForTrade(events, "GBPUSD", "2025-01-01T10:00"), null);
});
test("RR from entry, stop, target", () => {
  assert.equal(rrOf("1.2000", "1.1990", "1.2030"), 3);
  assert.equal(rrOf("1", "1", "2"), null);
});
