# Codebase Revamp

> **New session? Read this whole file before doing any refactor work.** It is the single source of truth for the revamp: the goal, the rules, what's done and what's next.

## Goal & decision

The app grew feature by feature. As of 2026-12-23 it has ~68k LOC across 362 TS/TSX files, 55 migrations and ~40 tables, so both the code and the schema are shaped around *features* rather than *concepts*. The goal is a codebase and database that model the league's real concepts (players, matches, ratings, events, registrations, payments, ladder), with clear domain boundaries.

**Decision: refactor in place, one domain at a time (strangler pattern). Do NOT rewrite from scratch in a new repo.**

Why:
- There is one shared production Supabase DB. A parallel app would still be tied to the old schema, which makes schema changes harder, not easier.
- 400+ commits of edge-case fixes would have to be rediscovered: ledger trigger ordering, payment webhooks, ladder queue edge cases, email rate limits.
- The league keeps running. A rewrite means either a feature freeze or building every change twice.
- Several parts are already good and should be kept: the `player_rating_events` ledger, the v3 rating calc, `matchAssembly` and most of the hooks.

## How to work on this (rules for every session)

1. Read **Status** and the **Progress log** below to see where we are.
2. Pick the **next unchecked item**, following the *Suggested order*, unless the user names one.
3. Write a small plan for **that item only**, then confirm it with the user before large or schema changes.
4. Keep each change minimal and focused. No drive-by refactors of other domains.
5. **Schema changes use expand/contract:**
   1. Add the new table or columns.
   2. Backfill, then dual-write or add a sync trigger.
   3. Move reads, then move writes.
   4. Drop the old structures in a later, separate step.

   Never break the live app between steps.
6. `npm run build`, `npm run lint` and vitest (Node 22) must stay green.
7. When an item is done:
   - Tick its checkbox.
   - Add a dated line to the Progress log.
   - Update `CLAUDE.md` if reuse lists or data-model notes changed.
8. Until a domain has been migrated, the existing rules in `CLAUDE.md` still apply to it, e.g. the solo vs duo ladder table separation.

## Status

**Current focus:** Phase 0 (guardrails). Nothing started yet.

## Suggested order

0 Guardrails → Payments → Event registration → Identity → Membership/assessment → Ladder → UI.
Split the large files in a domain while working on that domain.

---

## Checklist

### 0. Guardrails (before touching anything)
- [ ] Dump the prod schema plus row counts as a baseline (`supabase db query --linked`). Draw a simple ERD and save it under `docs/`.
- [ ] Add tests around the risky logic:
  - [ ] v3 rating calc (`src/lib/ratings/v3/calculate.ts`)
  - [ ] Ledger "current rating" resolution (`resolvePreMatchRatings`, `usePlayerRatingEvents`)
  - [ ] Ladder standings and queue (`src/lib/ladder/*`)
  - [ ] Payment webhook (`src/app/api/payments/webhook`)

  Only 12 test files exist today.
- [ ] One command that runs build, lint and tests. Run it before every merge.
- [ ] Agree on a target folder convention, e.g. `src/domains/<domain>/{data,server,hooks,components,logic}`, and record it here.

### 1. Database: concepts, not features
- [ ] **Payments:** merge `payments` + `payments_paymongo` into one provider-agnostic `payments` table, with provider details in a child table or `metadata`.
- [ ] **Event registration:** `signups_events`, `event_signup_pairs` and `event_proposals` become one `registrations` concept, with pair/team as a first-class idea. Rename the confusing `signups_*` tables: `signups_players` is actually *membership applications*, not event signups.
- [ ] **Identity:** players currently link to auth via `players.email`, and `admin_users` is a separate table.
  - Consider `players.auth_user_id`, with admin as a role.
  - Review how `player_claims` fits.
- [ ] **Membership / recruiting / recalibration:** these tables are all one concept, *peers assessing a player's level*. Design a unified model:
  - `signups_players`
  - `signups_players_referrers`
  - recruit survey answers
  - `recalibration_requests`
  - `recalibration_respondents`
- [ ] **Matches & ratings:** mostly sound, so keep the ledger. Review:
  - `match_player_ratings` keeping multiple formulas per match (v2/v3)
  - legacy `src/lib/ratingCalculator.ts` vs `src/lib/ratings/v3`
  - `src/lib/ratings/reanchorChain.ts`
- [ ] **Ladder (biggest smell, ~17 tables):** solo and duo are duplicated.

  | Concept | Solo | Duo |
  |---|---|---|
  | Queue | `ladder_queue_entries` | `ladder_duo_queue_entries` |
  | Matches | `ladder_matches` | `ladder_duo_matches` |
  | Standings | `ladder_standing_events` | `ladder_duo_standing_events` |
  | Cycle results | `ladder_cycle_results` | `ladder_duo_cycle_results` |
  | Cycle tiers | `ladder_cycle_tiers` | `ladder_cycle_duo_tiers` |

  Shared tables: `ladder_tiers`, `ladder_cycles`, `ladder_strike_adjustments`, `ladder_duos`.
  Generalize to a **ladder entry** (1 or 2 players) with one queue, one standings ledger and one set of cycle tables. See `.claude/ladder.md`.
- [ ] **Predictions / rewards:** confirm they hang off generic `matches` and don't duplicate state (`src/lib/predictions`, `src/lib/rewards`).
- [ ] **Courts:** new and clean (`docs/courts.md`). No action.
- [ ] Use generated Supabase types instead of the hand-written `src/lib/types.ts`, where practical.

### 2. Code structure
- [ ] **Flat `src/lib`** (~40 `useX` hooks plus loose files) → group by domain. Keep re-exports so the move is mechanical.
- [ ] **Data access spread out:** ~22 page/component files call Supabase directly, and ~76 API routes do too. Move queries into per-domain data modules.
- [ ] **Large files to split** (line counts as of 2026-12-23):
  - [ ] `src/app/events/[event_id]/page.tsx` (1685)
  - [ ] `src/components/admin/EventsTab.tsx` (1591)
  - [ ] `src/app/recruit/[signupId]/page.tsx` (1535)
  - [ ] `src/components/admin/UpdateMatchTab.tsx` (1367)
  - [ ] `src/app/api/admin/matches/[matchId]/update/route.ts` (1003)
  - [ ] `src/app/dashboard/WinProbabilityCalculator.tsx` (895)
  - [ ] `src/app/recalibrate/[id]/page.tsx` (862)
  - [ ] `src/app/register/page.tsx` (836)
  - [ ] `src/app/join/page.tsx` (784)
  - [ ] `src/components/admin/ReviseScoreTab.tsx` (774)
  - [ ] `src/app/api/admin/matches/[matchId]/revise/route.ts` (759)
  - [ ] `src/lib/ladder/ladderRoulette.ts` (730)
- [ ] **Business logic in route handlers** → move it into domain services. Main cases:
  - match update/revise
  - event signup/registration
  - recruit approve
  - recalibration resolve
- [ ] **Mirrored API routes:** the solo and duo ladder routes are near-copies under `/api/ladder/*` and `/api/admin/ladder/*` (queue, join/leave, backout, expire, standings adjust). Collapse them once the ladder schema is unified.
- [ ] **Duplicates / legacy:**
  - `ratingCalculator.ts` vs `ratings/v3/*`
  - `matchRatingPreview.ts` vs `useMatchRatingPreview.ts`
  - `ladderData.ts` / `ladderDuoData.ts` vs `lib/ladder/*`
  - 9 separate `createClient(` call sites (consolidate Supabase client creation)

### 3. UI / UX (optional, last)
- [ ] Shared primitives (Button, Card, Modal, Tabs, form fields). Then audit pages for one-off styling.
- [ ] Admin panel: 15 tabs in `src/components/admin/` → group them by domain (Matches, Events, Members, Ladder).
- [ ] Information architecture: check whether `/join`, `/register`, `/recruit`, `/recalibrate` and `/predict` still make sense as separate entry points.

### 4. Wrap-up (per domain)
- [ ] Update `CLAUDE.md` after each domain lands: data model, the Reuse First lists, and the ladder doc.

---

## Verification (every item)
- Build, lint and tests are green.
- **Schema items:**
  - Run row-count and parity queries between the old and new structures before the read cutover.
  - For anything rating-related, compare every player's ledger `latestRating` before and after.
- Manual smoke test of the affected routes. Typical set:
  - `/`, `/players/[id]`, `/leaderboard`
  - `/events/[id]` registration + payment
  - admin complete match
  - ladder queue

## Progress log
- 2026-12-23: Inventory done; decided to refactor in place rather than rewrite. Created this doc.
