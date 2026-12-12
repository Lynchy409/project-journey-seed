import { z } from "zod";

const stamp = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/).refine(v => {
  const date = new Date(`${v}Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0,19) === v;
}, "Invalid broker timestamp");
const id = z.string().regex(/^\d{1,20}$/);
export const mt5Payload = z.object({
  accountLogin: id, brokerServer: z.string().trim().min(1).max(120), currency: z.string().regex(/^[A-Z]{3}$/),
  positionId: id, symbol: z.string().min(1).max(40),
  deals: z.array(z.object({
    ticket: id, entry: z.enum(["in", "out", "out_by", "inout"]), direction: z.enum(["buy", "sell"]),
    volume: z.number().finite().positive(), price: z.number().finite().positive(), time: stamp,
    profit: z.number().finite(), commission: z.number().finite(), swap: z.number().finite(), fee: z.number().finite(),
    stop: z.number().finite().nonnegative(), target: z.number().finite().nonnegative(),
  })).min(2).max(500),
}).strict();
export type Mt5Payload = z.infer<typeof mt5Payload>;
export function mapMt5Trade(input: Mt5Payload) {
  const deals = [...input.deals].sort((a,b) => a.time.localeCompare(b.time) || (BigInt(a.ticket) < BigInt(b.ticket) ? -1 : 1));
  if (new Set(deals.map(d => d.ticket)).size !== deals.length) throw new Error("Duplicate deal tickets");
  if (deals.some(d => d.entry === "inout")) throw new Error("Reversed positions need manual review");
  const entries = deals.filter(d => d.entry === "in");
  const exits = deals.filter(d => d.entry === "out" || d.entry === "out_by");
  const first = entries[0], last = exits.at(-1);
  if (!first || !last) throw new Error("Missing entry or exit");
  if (entries.some(d => d.direction !== first.direction) || exits.some(d => d.direction === first.direction)) throw new Error("Inconsistent position direction");
  const volume = entries.reduce((n,d) => n+d.volume,0), closed = exits.reduce((n,d) => n+d.volume,0);
  if (Math.abs(volume-closed) > 0.0000001) throw new Error("Position is not fully closed");
  const entry = entries.reduce((n,d) => n+d.price*d.volume,0)/volume;
  const exit = exits.reduce((n,d) => n+d.price*d.volume,0)/closed;
  const cash = deals.reduce((n,d) => n+d.profit+d.commission+d.swap+d.fee,0);
  const sign = first.direction === "buy" ? 1 : -1;
  // An original stop is unambiguous only for a single entry; never invent risk for scale-ins.
  const stop = entries.length === 1 && first.stop > 0 ? first.stop : null;
  const target = entries.length === 1 && first.target > 0 ? first.target : null;
  const risk = stop === null ? null : (entry-stop)*sign;
  const validRisk = risk !== null && risk > 0 ? risk : null;
  const fills = exits.map(d => ({ percent: String(d.volume/volume*100), price: String(d.price), cash: String(d.profit+d.commission+d.swap+d.fee), time: d.time.slice(11,16) }));
  return {
    key: `${input.accountLogin}:${input.brokerServer}:${input.positionId}`,
    trade: {
      date: first.time.slice(0,10), time_of_trade: first.time.slice(11), exit_time: last.time.slice(11),
      pair: input.symbol, direction: first.direction === "buy" ? "long" : "short",
      entry, stop, target, rr: validRisk !== null && target !== null ? (target-entry)*sign/validRisk : null,
      result_r: validRisk === null ? null : (exit-entry)*sign/validRisk,
      outcome: cash > 0 ? "win" : cash < 0 ? "loss" : "breakeven",
      further_levels: {
        cash,
        sheet: { lot: String(volume), exit: String(exit), riskCash: "", exitMode: exits.length > 1 ? "scaled" : "full", fills: exits.length > 1 ? fills : [] },
        mt5: { positionId: input.positionId, accountLogin: input.accountLogin, brokerServer: input.brokerServer, currency: input.currency,
          openedAt: first.time, closedAt: last.time, timeBasis: "broker", deals, imported: true },
      },
    },
  };
}
export function mt5Currency(t: { further_levels: unknown }): string | null {
  const f = t.further_levels as { mt5?: { currency?: string } } | null;
  return f?.mt5?.currency ?? null;
}
