<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- ¡Escapa! levels declare either corridor or chase gameplay in level data, so course progression can vary pace without splitting the game.
- Training logs retain one workout with multiple sections in details JSON; completed sections drive task/XP linkage, so mixed sessions are not duplicated.
- Training saves and edits use an authenticated atomic database function; edits retain the workout ID and failures preserve prior sets.
- Trade accounts live in `trades.source` ("forexcom" | "spreadex" | "demo" | "challenge:<id>"; legacy "live"/"backtest") and cash P&L in `trades.further_levels.cash`; challenges, trade-journal notes and wisdom read marks are private `journal_entries` rows with dedicated entry types (`src/lib/trade-accounts.ts`) — why: no schema migration tool was available, and these rows keep per-user row security and sync across devices.
- Learn recall facts reuse the `flashcards` table (deck = topic label) and are graded on-device by key-idea matching in `src/lib/knowledge.ts` — why: instant, free answers with no extra AI calls or schema changes.
- Spreadsheet extensions live in `trades.further_levels.sheet`; `traded_on` is the actual nullable date and deprecated `date` is a compatibility/sorting anchor. Normalize unknown dates on reads; retain import row positions and deduplicate so history stays truthful. Rankings use pure client calculations, not AI.
- Backtest trade specifics (TF trends, HTF, execution, entry/SL/TP, time, news) live in `backtests.details` jsonb; news auto-matches from the this-week Forex Factory feed (`src/lib/backtest-news.ts`) and falls back to a manual toggle — why: the free feed has no history.
- MT5 imports use per-user hashed connection tokens, a public verified HTTP receiver, and an atomic service-only import function; unique owner/account/server/position keys ignore retries without overwriting journal context.
- MT5 source values are connection-scoped; keep raw deals, account currency and broker timestamps in trade metadata, aggregate partial exits, and reject incomplete/reversed positions rather than inventing risk.
