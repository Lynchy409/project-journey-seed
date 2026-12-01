import { test } from "node:test";
import assert from "node:assert/strict";
import { backtestPatterns, sessionOf } from "../src/lib/backtest-patterns";

test("ranks repeated HTF confluence case-insensitively", () => {
  const s = backtestPatterns([
    { details: { htf: "4h FVG" } },
    { details: { htf: "4h fvg " } },
    { details: { htf: "Daily OB" } },
  ]);
  assert.equal(s.htf[0]!.count, 2);
  assert.equal(s.htf[0]!.pct, 67);
});

test("counts aligned trends, news days and average RR", () => {
  const s = backtestPatterns([
    { details: { trends: { "4h": "bull", "1h": "bull" }, newsDay: true, rr: 2 } },
    { details: { trends: { "4h": "bull", "1h": "bear" }, newsDay: false, rr: 4 } },
    { details: null },
  ]);
  assert.equal(s.aligned, 1);
  assert.deepEqual(s.news, { news: 1, clear: 1, unknown: 1 });
  assert.equal(s.avgRR, 3);
});

test("session buckets by UK hour", () => {
  assert.equal(sessionOf("2026-12-01T08:30"), "London (07–12)");
  assert.equal(sessionOf(""), null);
});
