# Codebase Revamp (page by page)

> **New session? Read this whole file before doing any revamp work.** It is the single source of truth: the goal, how we work, which page is next, and what we've decided so far.

## Goal

The app grew feature by feature (~68k LOC, 55 migrations, ~40 tables as of 2026-12-23). We are going through it **one page at a time**:
- see what each page does
- cut what isn't needed
- fix what's awkward
- check that the tables behind it store real concepts, not one-off feature data

**Decision: refactor in place, not a rewrite in a new repo.** There is one shared production DB, the league keeps running, and years of edge-case fixes live in this code.

## How a page review works

Follow these steps for every page or feature in the checklist, one per session or as the user directs:

1. **Walkthrough.** List every section and feature on the page, along with its files, API routes and tables. Start from the prefilled entry below and verify it. Run the app if useful.
2. **Decide with the user.** For each feature, choose **keep / change / merge / remove**. Don't decide alone.
3. **Data check.** Are the tables behind it concept-shaped? Anything feature-specific, duplicated or unused? Write down schema changes.
   - Schema changes use **expand/contract**: add new → backfill/sync → move reads → move writes → drop old later.
   - Never break prod between steps.
4. **Implement.**
   - Remove dead features and code.
   - Split large files.
   - Reuse the shared hooks and components listed in `CLAUDE.md`.
   - Keep the change to this page and what it owns.
5. **Record.**
   - Tick the checkbox.
   - Fill in the page's **Decisions** line.
   - Add a dated line to the **Progress log**.
   - Update `CLAUDE.md` if the data model or reuse lists changed.

Every page:
- `npm run build`, `npm run lint` and vitest (Node 22) stay green.
- Smoke-test the page and any page that shares its tables.
- Schema changes get row-count and parity checks before cutover. For anything rating-related, compare every player's ledger `latestRating` before and after.

Until a page or domain has been revamped, the existing rules in `CLAUDE.md` still apply to it.

## Status

**Next up:** `/players` and `/players/[id]` (page 2). The setup schema baseline is still open; do it before the first schema change.

**Navbar note:** since 2026-12-23 the nav shows only Players, Matches and Courts. Events (5), Ladder (8), Predict (9) and Tools (10) are reachable only by URL or from the dashboard. Each of their reviews should decide whether the page keeps an entry point, moves elsewhere or is removed.

## Progress log
- 2026-12-23: Inventory done; decided on a page-by-page, in-place revamp. Created this doc.
- 2026-12-23: **Page 1 (Home + navbar) done.**
  - Nav is now Players / Matches / Courts.
  - Removed the sponsors section, the events button and the events stat card.
  - Cleaned up the home page code and removed the header's prediction query.

---

## Setup (before the first page)
- [ ] Snapshot the prod schema plus row counts as a baseline (`supabase db query --linked`, run from a scratch dir). Save it under `docs/`.

## Page checklist

The order is public pages, then member flows, then admin. The tables listed are the ones each page reaches through its own components, hooks and API routes. They leave out the shared header; see *Shared chrome*. Line counts are as of 2026-12-23.

### 1. [x] `/` Home + navbar
- **Files:** `src/app/page.tsx` (now ~335), `src/components/SiteHeader.tsx`
- **Tables:** events, matches, match_teams, match_sets, players
- **Decisions (2026-12-23):**
  - **Navbar:** only Players · Matches · Courts, plus Sign In / My Dashboard. Events, Ladder, Predict and Tools come out of the nav. Their pages still work by URL and from the dashboard, and each page's own review decides its entry point.
  - **Home keeps:** the hero (with the Join/Dashboard button and View Matches), the stats row (Players, Matches, Sets Played), recent matches and the version number.
  - **Events on home:** only the hero pill ("<event> · Now Live" or "Recently Completed") and a footer link. The EVENTS button and the event stat card are gone.
  - **Removed:** the sponsors placeholder section (we never had sponsors).
  - **Hero background (2026-12-24):** line-art outlines of the Season X champions group, at `public/images/home/players-lineart.png`. It was generated from the Instagram poster with a macOS Vision subject mask plus edge detection: white lines on a transparent background.
    - Desktop: low opacity, right side, fading left behind the text.
    - Mobile: anchored to the top.
  - **Stats cards (2026-12-24):** these are now rich cards in `src/app/HomeStats.tsx`, a self-contained component that loads its own data.
    - **Players:** shows avatars of the 5 most recent debuts and "+N new in <year>". Debut means a player's first completed match, because `players.created_at` is the April 2026 import date for everyone. Photos follow the "Public profile" setting: private players appear as initials unless the viewer is a linked member.
    - **Matches:** completed matches per month for the last 12 months, plus "N this month".
    - **Sets:** total games and bagels (6-0).
    - Numbers count up (respecting reduced motion). The Players and Matches cards link to their pages.
    - Total games and debuts page past the 1000-row API cap. If this gets slow, move it into an RPC.
  - **MatchCard redesign (2026-12-24, applies on every page):** `src/components/MatchCard.tsx` now uses a scoreboard-rows layout, with the same props as before.
    - One row per team, with 40–44px avatar pairs.
    - The match winner gets a cyan left bar and a check mark.
    - Set-score columns are coloured per set: the side that took the set is bright.
    - The header holds date · season · type, with the venue and YouTube link on the right.
    - Scheduled matches show their time and no scores.
    - Light-mode `dark:` classes were removed.
    - Photos respect `is_public` through the new `src/lib/useViewerIsMember.ts`, a cached member check. Signed-out visitors see initials for private players. The player embeds in `page.tsx`, `useMatches`, `usePlayerMatches` and `usePlayerProfileStats` now select `is_public`.
  - **Code:**
    - Uses `useCurrentPlayer` and the `matchAssembly` helpers.
    - The match count is a head count.
    - Deleted the no-op scroll state and the unused `useUnvotedUpcomingCount` hook.
    - The header now makes no data queries beyond auth.

### 2. [ ] `/players` and `/players/[id]` Player browse and profile
- **Files:** `src/app/players/page.tsx` (173), `src/app/players/[id]/page.tsx` (691)
- **Tables:** players, player_rating_events, matches, match_teams, match_sets, events. RPC `get_player_summary`.
- **Known issues:** *(found 2026-12-24)* The profile's "Most played partners" chips show private players' photos to signed-out visitors. Use `useViewerIsMember` and the same rule as `MatchCard`.
- **Decisions:** —

### 3. [ ] `/leaderboard`
- **Files:** `src/app/leaderboard/page.tsx`, `src/components/LeaderboardView.tsx` (330), `src/lib/leaderboardData.ts`
- **Tables:** players, player_rating_events, matches, match_teams, events
- **Decisions:** —

### 4. [ ] `/matches` Match list and calendar
- **Files:** `src/app/matches/page.tsx` (123), `MatchCard`, `MatchCalendar`
- **Tables:** matches, match_teams, match_sets, match_player_ratings, events
- **Known issues:** *(found 2026-12-24)* Some components render `player.image_link` without checking `is_public`, although the Public profile toggle promises that only members can see private photos.
  - **Fixed in `MatchCard` (2026-12-24).**
  - Still to check: `TeamPlayerLine`.
- **Decisions:** —

### 5. [ ] `/events` and `/events/[event_id]` Events, registration and payment
- **Files:** `src/app/events/page.tsx` (194), **`src/app/events/[event_id]/page.tsx` (1685, the largest file in the repo)**
- **APIs:** `events`, `events/my-signups`, `events/register`, `payments/create-link`, `admin/events`
- **Tables:** events, signups_events, event_signup_pairs, payments, payments_paymongo, players, player_rating_events, player_notification_preferences
- **Known issues:**
  - `payments` and `payments_paymongo` are split by provider.
  - Event registration is spread over `signups_events` and `event_signup_pairs`.
  - `event_proposals` has a table, but no code references it (`ProposeEventModal` exists, so check it).
- **Decisions:** —

### 6. [ ] Membership and assessment flows: `/join`, `/register`, `/recruit`, `/recruit/[signupId]`, `/recalibrate`, `/recalibrate/[id]`
- **Files:** `join/page.tsx` (784), `register/page.tsx` (836), `recruit/page.tsx` (268), **`recruit/[signupId]/page.tsx` (1535)** + `RecruitSurveyModal` (308), `recalibrate/page.tsx` (245), `recalibrate/[id]/page.tsx` (862) + `RecalibrationSurveyModal` (308)
- **Tables:** players, player_claims, signups_players (= membership applications), signups_players_referrers, recalibration_requests, recalibration_respondents, signups_events, event_signup_pairs, admin_users
- **Known issues:**
  - Six pages cover overlapping concepts: applying, claiming a profile, registering for an event, and peers vouching for or rating a player.
  - The recruit and recalibrate pages are near-mirrors: a request, respondents and a survey modal of nearly the same size.
  - Look at one "peer assessment" concept, and at clearer names than `signups_*`.
- **Decisions:** —

### 7. [ ] `/dashboard` Signed-in player home
- **Files:** `dashboard/page.tsx` (619) plus 12 sections:
  - HeroSection (701)
  - ProgressionSection (642)
  - **WinProbabilityCalculator (895)**
  - EditScheduleModal (363)
  - RecalibrationRequestModal (303)
  - SimilarPlayersSection (215)
  - PredictionsTab (190)
  - RivalriesSection (165)
  - PartnersSection (151)
  - DuoInvitePrompt (120)
  - PartnerInvitePrompt (93)
  - DashboardBanner (71)
- **Tables:** ~30. It touches nearly every domain: ratings, ladder, events, payments, predictions, recalibration, schedule preferences.
- **Known issues:** too much on one page. Decide which sections earn their place.
- **Decisions:** —

### 8. [ ] `/ladder` Solo and duo ladder
- **Files:** `ladder/page.tsx` (9) → `LadderView` (606), `LadderDuoView` (296), `LadderDuoPanel` (514), `LadderQueuePanel` (342), plus `LadderOptInBanner`, `LadderResultsPanel` and `LadderTierBadge`. Logic is in `src/lib/ladder/*` (22 files), `ladderData.ts` and `ladderDuoData.ts`. See `.claude/ladder.md`.
- **Tables:** 16 `ladder_*` tables, and RPCs for queue join, create and cancel. Solo and duo are **duplicated**:

  | Concept | Solo | Duo |
  |---|---|---|
  | Queue | ladder_queue_entries | ladder_duo_queue_entries |
  | Matches | ladder_matches | ladder_duo_matches |
  | Standings ledger | ladder_standing_events | ladder_duo_standing_events |
  | Cycle results | ladder_cycle_results | ladder_duo_cycle_results |
  | Cycle tiers | ladder_cycle_tiers | ladder_cycle_duo_tiers |

  Shared: ladder_tiers, ladder_cycles, ladder_duos, ladder_strike_adjustments.
- **Known issues:**
  - The API routes are mirrored too: `/api/ladder/queue/*` vs `/api/ladder/duo-queue/*`, plus the admin equivalents.
  - Look at a single "ladder entry" (1 or 2 players) model.
- **Decisions:** —

### 9. [ ] `/predict` Match predictions
- **Files:** `predict/page.tsx` (449), `PredictMatchCard` (656), `PredictorLeaderboard` (106), `ConfirmPredictionModal`, `rewardDisplay.ts`. Logic is in `src/lib/predictions`, `src/lib/rewards/v1`.
- **Tables:** predictions, prediction_results, matches, match_teams, match_sets, match_player_ratings, players, player_rating_events. RPC `get_predictor_leaderboard`.
- **Decisions:** —

### 10. [ ] `/tools`, `/tools/duel`, `/tools/find`
- **Files:**
  - `tools/page.tsx` (74)
  - `tools/duel/page.tsx` (130) + `DuelPoolSection` (306) + `generateFairDuel.ts`
  - `tools/find/page.tsx` (124) + `ScheduleHeatmap` (301)
- **Tables:** players, player_rating_events, player_schedule_preferences. Duel also reads ladder tables.
- **Known issues:** check that people actually use these. Duel overlaps with ladder roulette.
- **Decisions:** —

### 11. [ ] `/courts` Courts map
- **Files:** `courts/page.tsx` (62), `src/lib/courts/*`. See `docs/courts.md`.
- **Tables:** venues, courts, venue_names, venue_submissions, venue_status_history
- **Notes:** new and already clean. Quick check only.
- **Decisions:** —

### 12. [ ] `/reset-password`
- **Files:** `reset-password/page.tsx` (166). No tables.
- **Decisions:** —

### 13. [ ] `/admin` Admin panel (review tab by tab)
- **Files:** `admin/page.tsx` (502), `src/components/admin/*`
- **Known issues:** 12+ tabs in one page, and several tab components are 500–1600 lines.
- Sub-checklist:
  - [ ] **Matches:**
    - ScheduleMatchTab (548)
    - CompleteMatchTab (708)
    - **UpdateMatchTab (1367)**
    - ReviseScoreTab (774)
    - APIs: `admin/matches/[matchId]/update` (**1003**) and `.../revise` (759) hold heavy business logic.
  - [ ] **Events:** **EventsTab (1591)**. APIs: `admin/events`, `admin/signups`, `admin/signups/pair`.
  - [ ] **Members:**
    - MembersTab (601), CreatePlayerTab (216), EditPlayerTab (341)
    - APIs: `admin/membership-applications`, `admin/player-claims`, `admin/players/*`
  - [ ] **Ladder:**
    - LadderCyclesTab (481), LadderStartCyclePanel (729), LadderDuosTab (710), LadderQueueTab (650), LadderRouletteTab (464)
    - Its logic is in the ladder (8) review.
- **Decisions:** —

### 14. [ ] Shared chrome: header, navigation, emails
- **Files:** `src/components/SiteHeader.tsx`, `src/app/layout.tsx`, `src/lib/email/*`
- **Known issues:**
  - *(Corrected 2026-12-23)* An earlier note said `SiteHeader` pulls in ~24 tables. That was wrong. It only queried `matches` and `predictions`, for the Predict dot, and that was removed in the Home review. The header now only checks auth.
  - Nav links live in `NAV_LINKS` in `SiteHeader.tsx`.
  - Check email templates against the rules in `CLAUDE.md`.
- **Decisions:** —

---

## Cross-cutting notes

These are things no single page owns. Resolve each one during the page in brackets, or as its own item when it comes up.
- **Payments split by provider:** `payments` vs `payments_paymongo` → *(5 Events)*
- **Ladder solo/duo duplication**, in tables, routes and lib → *(8 Ladder)*
- **Identity:** players link to auth by `email`, and `admin_users` is a separate table. Consider `players.auth_user_id` and an admin role → *(6 Membership / 13 Admin)*
- **`signups_*` naming is confusing:** `signups_players` means membership applications → *(5 / 6)*
- **Flat `src/lib`:** ~40 `useX` hooks plus loose files. Group them by domain as each page's code is touched.
- **Data access spread out:** ~22 page/component files call Supabase directly. Move those queries into data modules when the page is reviewed.
- **Duplicate / legacy code:**
  - `src/lib/ratingCalculator.ts` vs `src/lib/ratings/v3/*`
  - `matchRatingPreview.ts` vs `useMatchRatingPreview.ts`
  - 9 separate `createClient(` call sites
- **Tests:** only 12 test files. Add tests around logic before changing it: rating, ladder, payments webhook.
- **Rating ledger:** `player_rating_events` is good. Keep it as the model for other ledgers.
- **`players.created_at` is not a join date.** Every row is from the 2026-04-11 import, while matches date back to 2024-07. Use the first completed match, or add a real `joined_at`, for anything about when people joined.
- **Photo privacy:** any component that shows `image_link` must respect `is_public`, unless the viewer is a member. See the Matches (4) known issue.
