# Project rules

- Contracts: every job row has `jobs.contract`, set by a database trigger from its stream (`categories.contract`). Office-side code reads the contract on screen from `src/lib/contract.ts` and must filter any query that lists jobs or looks up a stream by slug with it. Why: stream slugs repeat per contract, and the two contracts must never mix.
- Switching contract reloads the app (`switchContract`) instead of updating state. Why: guarantees no cached list or count from the other contract survives.
- The team portal shows one contract only, named by `TEAM_PORTAL_CONTRACT` in `src/lib/contract.ts` and `supabase/functions/_shared/contract.ts` (keep both equal). Why: the user wants phones to show only the current contract's jobs.
