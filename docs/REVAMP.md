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

**Next up:** every page has been reviewed once. Still open: the setup schema baseline, the rest of 6 (`/assess/[id]`) and the open items below.

**To do (open items, oldest first):**
- [x] **Deploy** the admin overhaul (13), courts, privacy code and `/join` (live 2026-12-24).
- [x] **Fix the 2 stale past "scheduled" matches** (e.g. Nov 27 and Dec 2): none left in prod (checked 2026-12-25).
- [x] **Contract cleanup** (`20261228000001`, applied to prod 2026-12-24 after a rolled-back dry run): dropped `payments_paymongo` (21 rows), `webhook_events`, the 14 `ladder_*` tables and 8 functions, `players.ladder_auto_requeue`, `venue_reviews` + `get_venue_review_summary`, the legacy assessment tables (`signups_players_referrers`, `recalibration_requests`, `recalibration_respondents`) + `backfill_assessments()` (re-run first: nothing new, 87 assessments / 314 raters), and the `pending_payment` / `Private club` check values (0 rows used them). `event_proposals` was already gone. Every dropped table's rows are backed up as JSON in `~/Documents/padelleague-backups/2026-12-24-contract/`.
- [x] **Ladder leftovers:** `players.is_ladder_opt_in` dropped 2026-12-24 (`20261228000002`). The ladder notification types left the code and their 30 `player_notification_preferences` rows were deleted in prod on 2026-12-24 (JSON backup in the contract backup folder). Old ladder unsubscribe links still show "unsubscribed" and write nothing.
- [x] **Vercel:** `PAYMONGO_*` env vars removed (user, 2026-12-24).
- [x] **Privacy contract** `20261224000002` **applied to prod 2026-12-24** after the deploy (revised: no `is_ladder_opt_in` grant, no `webhook_events` step, drops the broken `player_claims` admin ALL policy) then `20261228000002`: apply once the privacy-prep change is deployed. A rolled-back dry run passed all 23 checks (anon / member / signed-in non-member) on 2026-12-24.
- [ ] **Member matches:** deployed (`9b1f774`, 2026-12-24); no member match yet (2026-12-25). Try it end to end with real accounts: add a played match as member A, check teammate B can't confirm, dispute as opponent C, re-post, confirm; admin confirm / reject / undo result.
- [x] **Courts:** migration `20261226000001` (venue type vs access) applied to prod and the code deployed (2026-12-24). Left: the Nordic House no longer uses "Private club" (the value is retired). Check "Mark's Farm Padel Court" (added 2026-12-24 as Resort · Private: if it's a home or rental, its pin should be approximate). Exact pre-rounding coordinates are backed up outside the repo. Done (checked 2026-12-25): The Nordic House is Resort · Guests, Mark's Farm is Private home · Private.
- [ ] **Courts wiki:** migration `20261227000001` applied to prod and `npm run courts:verify` passed (2026-12-24). Still to do after deploy: try add / edit / undo / verify as a non-admin and an admin. 8 community edits are already in Admin › Courts › Recent edits to review (2026-12-25).
- [ ] Exercise the admin write flows (Matches, Players, Events roster, Courts) against prod as an admin.
- [x] **Drop `players.is_public`** (`20261228000003`): applied to prod 2026-12-24 once `40339dc` was live (backup in the contract folder). Anon public-column reads, `get_player_cards` and every main page checked after.
- [x] Setup: prod schema baseline saved to [`docs/schema-baseline.md`](schema-baseline.md) (2026-12-24).

**Navbar note:** the nav is Players, Matches, Events and Courts (Events came back on 2026-12-24). The ladder (8) is retired. Predict (9) and Tools (10) are archived (2026-12-24): their URLs redirect to `/dashboard` and nothing links to them.

## Progress log
- 2026-12-23: Inventory done; decided on a page-by-page, in-place revamp. Created this doc.
- 2026-12-23: **Page 1 (Home + navbar) done.**
  - Nav is now Players / Matches / Courts.
  - Removed the sponsors section, the events button and the events stat card.
  - Cleaned up the home page code and removed the header's prediction query.
- 2026-12-24: **Privacy lockdown (0) code done.** The expand RPCs are live in prod; the contract migration waits for the deploy.
- 2026-12-24: **Page 2 (`/players`, `/players/[id]`) done.**
- 2026-12-24: Redesigned the `/players` cards ("trading cards") on the new `get_player_cards` RPC.
- 2026-12-24: **Page 3 (`/leaderboard`) removed.** Ranking moved into `/players` as a sort menu, and the search box became an expanding search icon. `/leaderboard` redirects to `/players?sort=rating`.
- 2026-12-24: **Page 4 (`/matches`) done.** A day-grouped feed and a month heat calendar, with event, type and player filters (head to head for 2 players).
- 2026-12-24: **Page 5 (`/events`) done.** Events back in the nav. "Propose an event" removed. The list and detail pages use the new look, with match stats and per-event standings. The 1,691-line detail page is split into components, and its admin tools are left to Admin › Events.
- 2026-12-24: **Page 11 (`/courts`) phase 1 of 4 done.** Simpler list with collapsed filters, a page per venue (`/courts/[venue_id]`), league stats per club (`matches.venue_id`, migration `20261225000000`, applied), a courts passport for members and `/matches?venue=`. Phases 2–4 (Admin › Courts, reviews, photos + structured suggestions) are next.
- 2026-12-24: **`/courts` follow-up.** Play Padel Pavilion is a *site* of the Greenfield club (`venues.parent_venue_id`, migration `20261225000003`): one club, two pins, stats roll up. The SVG map became a MapLibre street map (OpenFreeMap dark, one colour for every club, clusters); tiles and pins focus the club on the map and open a card whose main action is the club page. Court-colour backdrops replaced by one brand backdrop. Booking and directions removed (the league is independent of the clubs). New surface colour: Terracotta.
- 2026-12-24: **Page 11 (`/courts`) done.** Phases 2–4: Admin › Courts (venue + court editor, Maps-link coordinates, review queue with field diffs, match-venue linking), reviews with admin hide, photo uploads and structured suggestions with admin approval. Migrations `20261225000001`/`…02` applied; e2e checked against prod with a throwaway user (22/22), admin write flows not yet exercised by an admin.
- 2026-12-24: **Page 13 (`/admin`) done, and the ladder (8) retired.** Admin rebuilt from scratch: Matches · Players · Events · Courts, plus Requests when something is pending. Ladder code moved to `archive/ladder/` (outside the build; tables kept). PayMongo removed: approval and payment are two separate admin marks. Data step and contract items pending (see 13).
- 2026-12-24: **Admin checklists + club photos.** Every admin editor is now split into categories with a submenu that shows each one as done, to fill or optional. "Save & next" jumps to the next unfilled category, and new records ask only the minimum before opening the checklist. Admin › Courts can upload club photos (live at once; the first becomes the cover) and recentre the cover with a focus picker. Migration `20261225000004` (`venue_photos.focus_x/y`) applied to prod 2026-12-24; anon can read both columns. Admin › Players can upload a photo with a square crop.
- 2026-12-24: **Court reviews removed** (user decision). Nothing in prod was lost (0 rows). `venue_reviews` waits for the contract drop.
- 2026-12-24: **Courts: venue type vs access** (user request). `venue_type` and `access` are fixed lists; new types Residential, Rental, Private home and Institution, new access Residents and Guests. "Private club" is split into type + access. Homes, rentals and residential courts keep only an approximate pin (~1 km), enforced by the trigger `venues_protect_homes` (migration `20261226000001`). Type filter on `/courts`, type shown on tiles, map card and hero.
- 2026-12-24: **Page 7 (`/dashboard`) done.** One scrolling page with a sticky jump nav (You · Rating · Courts · Matches · To do · People) instead of 4 tabs. New shareable stats card (server PNG, nickname only) for stories, posts and the `/players/[id]` link preview. Peers and Predictions tabs, the "Public profile" toggle and the hero schedule button removed.
- 2026-12-24: **Navbar no longer shifts between tabs** (`SiteHeader`). Links are `<Link>` (client navigation keeps the cached auth state, so the account slot doesn't flash a placeholder). On desktop the bar is a 3-column grid with the links centred, and every tab has a transparent underline so the active one doesn't move. The account slot has a fixed height.
- 2026-12-24: **Legal pages for Google OAuth verification.** New static `/about`, `/privacy` and `/terms` (shared shell `src/components/LegalPage.tsx`; contact email and date in `siteConfig.ts`). Linked from the homepage footer, with a "By continuing you agree…" note under the sign-in buttons on `SignInPrompt` and `/join`. Account deletion is an email request, handled by hand within 30 days.
- 2026-12-24: **Courts became a wiki** (user request). Anyone signed in adds a club with just a name and a map location (the rest is optional and folded, with a duplicate warning) and edits unverified clubs live: details and the court list. Admins can **verify** a club: it gets a badge and is locked for the community, and people email a change instead (mailto with the club filled in). Every live edit is logged in `venue_revisions`, emailed to the admin and can be undone in Admin › Courts › **Recent edits**. Existing clubs start unverified. The `/courts` header now has a stats strip: venues (open/closed/extra sites), courts (open, recorded, venues not counted yet), what they are (clubs, resorts…), verified n of N. New `?verified=` filter. Old suggest forms removed (`SuggestEditForm`, `SuggestChangesForm`); the submissions API stays for old clients. Migration `20261227000001` (expand only) applied to prod 2026-12-24.

---
- 2026-12-24: **Peer assessments (part of 6).** `/recruit` and `/recalibrate` merged into `assessments` + `/assess/[id]` + Admin › Requests. Added suggested raters (frequent partners and opponents) to the admin sheet and a welcome email for approved applicants. `/join` review still open.
- 2026-12-24: **`/join` redesigned (part of 6).** It opens on "played before?": claim your profile, apply, or apply for a friend. The form asks only name, nickname, WhatsApp phone and 2+ members (searched by real name, shown by nickname), and warns when the person already has an unclaimed profile. Signed-in accounts see their claim or application status instead of the form. Migration `20261228000000` applied to prod.
- 2026-12-24: **Contract cleanup.** Dropped the PayMongo, ladder, court-review and legacy assessment tables in prod (`20261228000001`, JSON backups outside the repo) and retired the `pending_payment` / `Private club` values. Prepared the privacy contract (revised `20261224000002` + `20261228000002`); a rolled-back dry run passed. It waits for the HomeStats / `PUBLIC_PLAYER_COLUMNS` change to deploy.
- 2026-12-24: **Courts: community credit and a tighter header** (user request). Tiles, the map card and club pages credit community contributors ("Added by X · improved by Y", nicknames only, from non-admin `venue_revisions`); admin edits are never credited. Unverified clubs with no credit invite people to add what they know. The four stat tiles became one line (venues, courts open), the passport a slim row, and on phones an open search takes the whole toolbar row. `CourtsStats` removed.
- 2026-12-24: **Privacy lockdown (0) done.** Contract `20261224000002` and `20261228000002` applied once the prep change was live. Checked through the public API: anon gets public player columns and counts, and 401 on name, email, `select=*` and prediction emails. Event signups, claims and the directory are empty for anon. Every main page returns 200 and `courts:verify` passes.
- 2026-12-24: **Pages 9 and 10 archived (user).** `/predict` and `/tools` moved to `archive/predict-tools/` (outside the build, revivable; README explains how). The URLs redirect to `/dashboard`, the dashboard "More" footer is gone, and Edit profile no longer shows the Duel opt-in. Preferred schedule stays.
- 2026-12-24: **Pages 12 and 14 done.** `/reset-password` rebuilt on the site header and `/join` styles, with a correct success message and a way to get a new link. Header: all four links fit on phones, and sign-in reuses `SignInOptions` (Terms note, Escape, a Join link). Root metadata gets `metadataBase` and "Padel League PH". All 21 emails moved onto one shared layout with escaped user text. Ladder notification types removed (30 prod rows deleted after a backup). Fixed the broken prediction unsubscribe link.
- 2026-12-24: **Cross-cutting cleanup.** `is_public` dropped in prod after `40339dc` went live. Supabase clients consolidated to two files. `ratingCalculator.ts` reviewed: an adapter, not a duplicate. Sign-in linking moved to `players.auth_user_id` (expand applied in prod after a rolled-back dry run: id match, email fallback, email-change carry-over, stranger gets nothing, column hidden from the browser). `signups_*` table names documented instead of renamed.
- 2026-12-24: **Page 6 closed, lint green, schema baseline.** `/assess/[id]`: the comparison opens as a bottom sheet on phones with both players side by side, answers named after the winner ("Juanito is better" / "Migs is better"), a progress bar and Escape to close; the page uses the `/join` styles (16px note box). Lint errors 8 → 0 (`useIsClient`; fetch hooks derive `loading` from keyed results). Prod schema baseline in `docs/schema-baseline.md`. `is_public` removed from code; its column drop waits for the deploy.
- 2026-12-24: **Member-made matches (maker–checker).** Signed-in members add matches they play in ("+ Add match" in the nav, dashboard hero and `/matches`): schedule one, or post a played one's score. A posted score is a claim in `match_reports`; the match stays `scheduled` (cards show it "unconfirmed") until a player on the **other** team confirms it (or an admin saves the result), which records it through the normal path (ratings, ledger, emails). Opponents can dispute with a note; anyone of the four re-posts; the creator can cancel. Dashboard To do lists scores to post/confirm. Admin › Matches: "to confirm" / "disputed" / "by member" chips, the posted score prefilled with **Confirm & save** or **Reject**, a disputed count on the Matches tab, and **Undo result** for completed/forfeit matches (removes sets, ratings and predictions, re-anchors chains; then cancel or delete). Migration `20261229000001` applied to prod 2026-12-24 after a rolled-back dry run (counts unchanged; anon reads only the score columns).
- 2026-12-25: **Open items checked against prod; lint warnings 15 → 0.** The stale scheduled matches and the courts data fixes were already done. Deleted the unused `RatingCalibrationHelper` and `SimilarPlayersSection`, dropped unused names, added the missing hook deps, and `usePlayerMatchCounts` now keeps keyed results (no setState in its effect). Avatar `<img>`s use the repo's disable comment. Stale member matches are left to admins (user decision: no reminders or auto-settle).
- 2026-12-25: **Events link their hand-made standings pages** (user request). Each event's team setup and awards stay in a static HTML in `public/` that the user regenerates by hand (no app logic). The unused `events.url_link` now holds its path: set in Admin › Events › Event page › Standings page (a bare `x.html` becomes `/x.html`), shown as "Standings ↗" on every event card and "Standings & awards" on the event hero. Cards became stretched links so the second link can sit inside. `events.event_url` is empty in prod and unused: a candidate for the next contract cleanup.
- 2026-12-26: **Courts map: one-finger pan, PH only** (user request). Dropped `cooperativeGestures` so one finger moves the map on phones (map shortened to 55vh so the page still scrolls around it), and `maxBounds` + no world copies keep it on the Philippines.
- 2026-12-27: **Courts follow their club's status** (user report: a club marked Closed kept open courts, so the open-court count was wrong). Admin › Courts asks in a dialog which courts change with the club (prefilled, editable, or keep them as they are), saved with the venue and logged as one courts revision (undoable). The community edit form moves the courts in place and says so. Rule in `courtsFollowingVenue` (tested). Prod check: no closed club has open courts today; two Open clubs each have one Unconfirmed court (left as is).

## Setup (before the first page)
- [x] Snapshot the prod schema plus row counts as a baseline: [`docs/schema-baseline.md`](schema-baseline.md) (2026-12-24: 27 tables, 28 functions, 31 policies).

## 0. [x] Privacy lockdown *(added 2026-12-24; ticks when the contract migration is applied)*
- **Rule (user decision):** only signed-in members (auth email linked to a `players` row) and admins see real names, photos and contact details. Visitors and signed-in non-members see **nicknames and initials**. The `is_public` toggle no longer unlocks anything for visitors.
- **Why:** a prod audit found anon (the key in the JS bundle) could read every `players` column, including email and phone, plus `webhook_events`, `player_claims`, `signups_players`, `signups_events` and `predictions.email`.
- **Code:**
  - `src/lib/playerPrivacy.ts`: `PUBLIC_PLAYER_COLUMNS`, `PUBLIC_PLAYER_EMBED`, `applyPlayerIdentity`, `applyTeamIdentities`, `overlayPlayerIdentitiesDeep`.
  - `src/lib/usePlayerDirectory.ts`: `usePlayerDirectory`, `loadPlayerDirectory`, `withPlayerIdentities`. One cached `get_player_directory` call per session; it returns rows only for members.
  - Every browser read of `players` selects public columns only and overlays identity. Server-rendered leaderboard and ladder data is masked, and the client overlays it for members.
  - `src/app/api/_lib/viewerPrivacy.ts` (`callerIsMember`, `maskPlayerForViewer`): for API routes that return players to possibly-anonymous callers (the public event roster).
  - `fetchPlayerByEmail` now calls `get_my_player`. Prediction reads filter by `player_id`. Claim flows use `get_claimable_players`.
- **Migrations:**
  - `20261224000000` (applied): `is_member`, `get_player_directory`, `get_my_player`, and masked `get_predictor_leaderboard` / `get_similar_players` (now security definer).
  - `20261224000001` (applied): `get_claimable_players`.
  - `20261224000003` (applied): `get_latest_ratings`. It fixes `fetchLatestRatingsByPlayerIds` silently truncating at the 1000-row API cap. The ledger has 3,259 rows, and the old call covered only 121 of 166 players. Parity check: 0 diffs.
  - `20261224000004` (applied): `get_player_cards`, the `/players` card stats. Measured: 129 ms, ~8 KB gzipped for all 177 players, and 0 diffs against `get_latest_ratings` and `get_player_summary`.
  - `20261224000002` (**applied 2026-12-24**, contract): column grants on `players` and `predictions`, drop public reads of `webhook_events` and `signups_players`, own-rows-or-admin on `player_claims` and `signups_events`. **Apply only after the code is deployed.** A rolled-back dry run in prod passed for anon, member and non-member.
- **Trade-offs:**
  - Signed-in non-members can still list *unclaimed* profiles by real name (`get_claimable_players`), so they can find and claim their own profile.
  - `/join` referrer picking shows nicknames to applicants.
- **Open:**
  - ~~The `is_public` toggle is now meaningless.~~ Removed from Edit profile in the Dashboard review (7). Column dropped 2026-12-24 (`20261228000003`).
  - ~~The `player_claims` "admins can …" ALL policy has no USING clause.~~ Dropped in the privacy contract (2026-12-24).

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

### 2. [x] `/players` and `/players/[id]` Player browse and profile
- **Files:** `src/app/players/page.tsx` (~125), `src/app/players/[id]/` (`page.tsx` ~150, `ProfileHero`, `PartnersCard`, `MatchHistory`), `src/lib/usePlayerProfile.ts`
- **Tables:** players (public columns + directory), player_rating_events, matches, match_teams, match_sets, events. RPCs `get_player_summary`, `get_latest_ratings`, `get_player_directory`.
- **Decisions (2026-12-24):**
  - **Browse:**
    - Shows every player, most recently active first, with live search and "Show more" (30 at a time). It makes 3 requests.
    - Re-roll and the random subset are removed. It now uses `SiteHeader` and no light-mode classes.
  - **Cards (`PlayerDiscoveryCard`, a "trading card"):**
    - Header: a band that shows activity (a cyan glow if the player played in the last 30 days, otherwise slate; no rainbow per-player hues, by user decision), with an inline sparkline (last 12 ledger ratings), the avatar (photo for members, initials otherwise), the rating and its 30-day ▲/▼ change.
    - Body: name and nickname, a streak chip (3 or more in a row), last-5 form dots and win %.
    - Footer: go-to partner × matches, "Since <year>", and match count · last played with an activity dot (played in the last 30 days).
    - **No rank** (user decision).
    - Data comes from one cached RPC, `get_player_cards` (via `usePlayerCards`), so the page makes 2 requests in total.
    - The grid is 2 / 3 / 4 columns.
  - **Profile keeps:** hero (rating, Matches/Wins/Win rate), preferred side, country + WhatsApp (members only, via the directory), most played partners, and match history with filters and infinite scroll.
  - **Profile removes:** the "Most Recent · event" strip and the 5-point sparkline.
  - **Profile adds:**
    - The full rating chart (`ProgressionSection` with `showMatchCards={false}`, over all ledger events).
    - W–L on partner chips.
    - Rivalries (`RivalriesSection`).
    - Stats come from `useDashboardStats(..., Infinity)`, the same derivation as the dashboard.
  - **Code:**
    - `usePlayerProfile` replaces `usePlayerProfileStats` + `useMatchSetsLoader` (both deleted). It loads one player rather than all of them.
    - Filters no longer write eager `event=all&type=all` defaults into the URL.
    - The partner-photo privacy issue is fixed by the lockdown.

### 3. [x] `/leaderboard` (removed, merged into `/players`)
- **Files (deleted):** `src/app/leaderboard/` (`page.tsx`, `loading.tsx`), `src/components/LeaderboardView.tsx`, `src/lib/leaderboardData.ts`
- **Tables:** none of its own; it read players, player_rating_events, matches, match_teams and events.
- **Decisions (2026-12-24):**
  - **Removed the page** (user decision). `next.config.ts` redirects `/leaderboard` to `/players?sort=rating` (307), so old links still work.
  - **Lost:** per-event (season) and per-match-type standings. `get_player_cards` is all-time only. If season standings are wanted, they belong on the event page (5).
  - **Also gone:** a likely bug where the all-time view read `match_teams` and the ledger without paging, past the 1000-row API cap.
  - **`/players` toolbar** (`src/app/players/PlayersToolbar.tsx`):
    - Search is a round icon that expands into a pill input. `/` opens it; `Esc` or × clears and closes it; blurring while empty closes it. On mobile the open pill covers the title row. A cyan dot marks an active query while it is closed.
    - The sort menu is a popover with an icon and a hint per option, keyboard navigable (arrows, `Esc`).
    - Sorts (`src/app/players/playerSort.ts`, tested in `src/__tests__/lib/playerSort.test.ts`): on fire (30-day change, default), recently active, top rated, win % (10+ matches to qualify), most matches, hot streak, new faces (debut). Ties break by rating, then name. Players with no value go last.
    - `?sort=` and `?q=` live in the URL through `history.replaceState`, so there is no route refetch; the default sort writes no param.
  - **Cards:** still no rank numbers (Page 2 decision). Instead `PlayerDiscoveryCard` takes `highlight`, which puts a cyan pill on the stat the list is sorted by. The streak sort shows streaks of 1 or more, and the new-faces sort shows "Debut <Mon YYYY>". Cards deal in with a short staggered animation (`animate-card-in` in `globals.css`, motion-safe only) when the sort changes.
  - **Podium** (`src/app/players/PlayerPodium.tsx`, user request): with any sort other than Recently active, and not while searching, the top 3 get large medal cards above the grid. 1st sits in the middle and raised on desktop, and full width on top on mobile with 2nd and 3rd side by side below it. Each card has a gold, silver or bronze spotlight, a giant rank numeral, a medal-ring avatar (1st's ring pulses), the sorted stat in big gradient numbers, three side stats, form dots and the rating sparkline. The grid continues from 4th. The podium is skipped if any of the top 3 has no value for the sort.
  - **Default sort is On fire** (30-day rating gain), a user decision so the podium shows on arrival. Top rated is always biased to the same strong players, and a streak can be stale if the player stopped playing. Only players with a rating change in the last 30 days have a value, so it is always current. Everyone else follows in recency order, which also covers quiet months. The On fire podium needs a positive gain. "Recently active" is now `?sort=active`.

### 4. [x] `/matches` Match feed and calendar
- **Files:** `src/app/matches/` (`page.tsx` ~250, `MatchesToolbar`, `MatchFilters`, `MatchFeed`, `MatchCalendar`, `matchParams.ts`), `src/lib/matchIndex.ts`, `src/lib/matchDetails.ts`, `src/lib/useMatchIndex.ts`, `src/lib/urlParams.ts`. Tests: `src/__tests__/lib/matchIndex.test.ts`.
- **Tables:** matches, match_teams, match_sets, events. It no longer reads `match_player_ratings` (`MatchCard` doesn't show pre-ratings).
- **Decisions (2026-12-24):**
  - **Why:** the old calendar fitted full team names into tiny month cells, only covered 2 months back and 1 ahead, and needed a separate mobile agenda. Prod has ~920 matches since 2024-07, 25–50 a month, at most 4–7 a day and almost nothing scheduled ahead, so the calendar is really a way to browse results.
  - **Page:** `SiteHeader` and the new dark/cyan look. The title row has a **Calendar | Feed** switch (`?view=feed`) and a **Filter** popover. Active filters show as removable chips with a result count.
  - **Feed:** every match, newest first, grouped by day under sticky headers ("Wed, Dec 9 · 2 matches · venues"). The headers stick below the measured nav. **Upcoming** (scheduled, today or later) is pinned on top and hidden when empty. Infinite scroll loads 20 at a time, with a Load more fallback. Undated matches come last. Removed: the 10/25/50 select.
  - **Calendar (heat grid, user decision; the default view since 2026-12-24, user request):**
    - A strip of month bars covers every month since the first match, and tapping one jumps to it.
    - The month card has ◀ ▶ and Today, plus stats: matches, players, bagels (6-0 sets) and the busiest day.
    - The grid runs Monday first. Each day glows cyan by match count (0 / 1 / 2–3 / 4+), with a sky dot for scheduled matches and a ring for today.
    - The selected day's `MatchCard`s sit beside the grid on desktop and below it on mobile. The default day is the latest day with matches up to today.
    - Arrow keys move the day, across months too.
    - `?month=` and `?day=` are in the URL. The same grid is used at 375px, so there is no separate agenda.
  - **Filters (user decision: all of them):**
    - Event (only events that have matches), type (group, duel, semis, finals, kotc) and up to 2 players (an inline search on `usePlayers`, nicknames for visitors).
    - With 2 players, both must have played. Head to head (W–L on opposite sides) and the record as partners are shown above the list.
    - `MatchCard` highlights the first player.
    - Everything is in the URL via the shared `replaceParams` (moved out of `/players`). Defaults write no params.
  - **Data:** one cached light index of every match (8 columns, paged past the 1000-row cap) handles filtering, grouping and counts on the client. Card data (`loadMatchDetails`) is loaded only for the ids on screen and cached per identity directory, so sign-in or sign-out reloads it. The player → matches index (all `match_teams` ids) loads only when a player filter is set. **If either index gets slow, move it into an RPC.**
  - **Deleted:** `src/components/MatchCalendar.tsx`, `MatchPreview.tsx`, `TeamPlayerLine.tsx` and `src/lib/useMatches.ts` (only this page used them). `BackToHome` stays because `/courts` uses it.
  - **Not done:** stale `scheduled` matches in the past (e.g. Nov 27 and Dec 2) still show as "scheduled" in the feed and calendar. That is an admin data issue, so check it in the Admin › Matches review (13).

### 5. [x] `/events` and `/events/[event_id]` Events, registration and payment
- **Files:**
  - List: `src/app/events/page.tsx`, `EventCards.tsx`, `PlayerFaces.tsx`, `eventDisplay.ts`
  - Detail: `src/app/events/[event_id]/` (`page.tsx` ~190, `EventHero`, `EventSignupSection`, `useEventSignups`, `EventStats`, `EventStandings`, `EventMatches`, `EventRoster`)
  - Stats: `src/lib/eventStats.ts` (pure, tested in `src/__tests__/lib/eventStats.test.ts`) and `src/lib/useEventStats.ts`
  - Signup UI kept: `EventSignupCta`, `EventPairSignupModal`, `EventSignupConfirmModal`, `PendingPaymentPanel`
- **APIs:** `events` (GET only), `events/[id]` (GET only), `events/[id]/signups`, `events/my-signups`, `events/register`, `events/[id]/pairs/*`, `events/[id]/signups/me/cancel`, `payments/create-link`
- **Tables:** events, signups_events, event_signup_pairs, payments, players; plus matches, match_teams and match_sets for stats
- **Decisions (2026-12-24):**
  - **Navbar:** Events is back (Players · Matches · Events · Courts), by user decision.
  - **Propose an event removed** (user decision). Events are planned offline with the user and created in Admin › Events. Deleted `ProposeEventModal`, `POST /api/events` and the `newEventProposed` email.
  - **List:**
    - Open, live and upcoming events get large featured cards ("Now & next") with a Sign up / View CTA and the viewer's signup chip (`my-signups` now returns `statusByEvent`).
    - Everything else is grouped by year as compact cards: type, dates, matches · players, and the **most wins** leader (W–L, "+N tied").
  - **Display status from dates** (`displayStatus`): a stored `completed` wins; otherwise the dates decide. This fixes stale rows like the Duo Cup (`upcoming` in the DB, ran Oct 17 – Dec 11) without a data edit.
  - **No champions:** `type = 'finals'` marks a whole finals stage (3–14 matches over days), and seasons 6 and 9–11 have no finals rows, so matches can't say who won. To show champions, store them explicitly (e.g. an admin-entered `event_champions` / `events.champion_player_ids`). Open follow-up.
  - **Detail page:**
    - Hero with the status, pairs, rated and rating-range chips, plus a facts row (entry, format, and the signup deadline and pool while upcoming).
    - The signup card shows while registration is open or the viewer has a live signup or invite. It has the same flows as before: solo, partner invite, accept/decline, withdraw, PayMongo payment and the `?payment=success` banner. The partner's paid status now comes from the API for everyone, not just managers.
    - Stats row: matches, players, sets, bagels.
    - Standings: W–L and win % per player (top 10, Show all). This restores the per-season standings lost with `/leaderboard`.
    - The latest 6 matches, with a link to `/matches?event=<id>&view=feed`.
    - The roster shows only until the event is completed.
    - About + rating details. `notes` stays private.
  - **Removed from the detail page** (Admin › Events already does all of it): the inline edit modal, delete, publish/unpublish and draft banners, the creator signup manager (status selects, pending invites, break-up-pair) and "Created by". Admins get a "Manage in admin" link (`/admin?tab=events&event=ID`).
  - **API trims:** `PATCH`/`DELETE /api/events/[id]` and `PATCH /api/events/[id]/signups/[signupId]` were deleted (only the old page used them). `GET /api/events/[id]` shows drafts to admins only. `GET .../signups` lost the creator/manager branch: admins see the roster even when it's hidden.
- **Data notes (no schema change this round):**
  - `event_proposals` has no code. Drop it in a later contract migration.
  - `events.created_by_player_id` is now unused by the app (only historical rows). It can be dropped with `event_proposals`. `pairs/[pairId]` still lets a creator manage pairs, which is harmless.
  - `events.status` is stale-prone; display derives from dates. Consider dropping the column or setting it automatically in the Admin › Events review (13).
  - Payments split (`payments` / `payments_paymongo`) and `signups_events` / `event_signup_pairs` are unchanged. They go to Admin › Events (13), with expand/contract.

### 6. [x] Membership and assessment flows: `/join`, `/assess/[id]` *(was `/register`, `/recruit`, `/recalibrate`)*
- **Now:** `/recruit`, `/recalibrate` and `/register` redirect (`next.config.ts`: to `/dashboard`, `/admin?tab=requests`, `/events`). `/recruit/[signupId]` and `/recalibrate/[id]` are server redirects to `/assess/[id]` for old emails (`application_id` / `legacy_recalibration_id`). Event registration lives on each event's page.
- **One peer assessment:** `assessments` (kind `applicant` | `recalibration`) + `assessment_raters` (migration `20261226000000`). Raters compare the player on `/assess/[id]` (`SurveyModal`); the dashboard lists "You've been asked to rate…"; admins decide in Admin › Requests (`AssessmentSheet`, which also shows the `/assess/[id]` link to copy or share with a ready message, `AssessmentShareLink`): approve an applicant at the raters' average (3+) or an override, keep or update a recalibration (a `recalibration` ledger event), or cancel. Rules in `src/lib/assessment/resolve.ts`.
- **Who rates:** an applicant's named members on `/join` are invited by email at once. A recalibration starts with no raters: the admin adds them from **suggestions** (members who played most with or against the player in the last 180 days, `src/lib/assessment/suggest.ts`, `GET /api/admin/assessments/[id]/suggestions`), or anyone via "Someone else". Adding emails the rater.
- **Emails:** rater invites (`recruitInvitation`, `recalibrationCalibratorAdded`), admins on a recalibration request, the player on a resolved recalibration, and a **welcome** with the starting rating when an applicant is approved as a new player (`memberApproved`).
- **Tables:** players, player_claims, signups_players (= membership applications), assessments, assessment_raters. (The legacy signups_players_referrers, recalibration_requests and recalibration_respondents were dropped 2026-12-24.)
- **Decisions (2026-12-24, user):** 3 ratings to approve (admin tops up or overrides). Recalibration raters are suggested to the admin, never auto-emailed. Welcome approved applicants. Keep the dashboard rating prompt.
- **`/join` redesign (2026-12-24, user):** prod showed 24 of 70 applications matching an existing player (people re-applying instead of claiming) and 48 of 70 sent without signing in (so the approved player wasn't linked).
  - **One question first:** "Have you played a league match before?" → **Claim your profile** (explains that the organizers already made it; sign in, then `ClaimFinder` with likely matches from the account name, then "Yes, this is me"), or **Apply** (new), or **Apply for a friend**. Path in `?path=claim|new|friend` (pushState, so back works; old `?apply=1` maps to `new`).
  - **Apply:** anonymous allowed, sign-in recommended at the top. Required: name, nickname (defaults to the first name), WhatsApp phone (`+63` field that takes `0917…`), **2+ members** (was 1+; the form asks for 3 but sends with 2), picked by real name or nickname but shown as "nickname · First L." (RPC `search_league_players`, only members with an account, since they rate on `/assess`). Optional, folded under Extras: email (signed out or friend), photo (resized in the browser). A submit bar fixed to the bottom on phones says what's still missing.
  - **Duplicate guard:** typing a name whose "First L." or nickname matches an unclaimed profile shows "You may already be in the league" with "That's me, claim it". Admin › Requests also warns ("Might already be in the league: …, an unclaimed profile") and shows "Sent by …" for friend applications.
  - **Friend mode:** never uses the sender's auth email for the applicant; records `signups_players.submitted_by_player_id` / `submitted_by_name`; a signed-in member is prefilled as the first rater.
  - **Status, not a form again:** `GET /api/membership/me` (player, latest claim, application in review with "N of M rated") drives `/join` and the dashboard's unlinked view (`UnlinkedAccount`, replacing `ProfileLinkingPanel`). The apply API returns 409 for an account that's already a member or already has an application in review.
  - Code: `src/components/join/*`, `src/lib/membership/{apply,search}.ts` (tests `membershipApply.test.ts`), `SignInOptions` (shared with `SignInPrompt`). Migration `20261228000000_join_redesign` (expand only) **applied to prod 2026-12-24**.
- **`/assess/[id]` review (2026-12-24):** the survey is a bottom sheet on phones (safe-area padded), players side by side at every width, answer buttons name the winner instead of "Better / Worse", progress bar, Escape closes, "I don't know Migs". The page uses the `/join` styles; the note box is 16px on phones. Copy says it takes about a minute.
- **Still open:** clearer names than `signups_*` (cross-cutting). ~~The `player_claims` admin policy~~ dropped in the privacy contract; ~~the legacy tables~~ dropped in `20261228000001`.

### 7. [x] `/dashboard` Signed-in player home
- **Files:** `src/app/dashboard/` (`page.tsx` ~240, `DashboardHero`, `DashboardTodo` + `useDashboardTodos`, `MyMatches`, `SectionNav`, `ShareCardSheet`, `PartnerInvitePrompt`, `RatingRequestsPrompt`, `RecalibrationRequestModal`). Share card: `src/lib/share/` (`playerCard.ts` pure, `playerCardData.ts` server loader, `playerCardImage.tsx` layout), `src/app/players/[id]/card/route.ts`, `src/app/players/[id]/opengraph-image.tsx`. Tests: `src/__tests__/lib/playerShareCard.test.ts`.
- **Tables:** players (own row via `get_my_player`), matches, match_teams, match_sets, player_rating_events, events, signups_events, payments (server, via `my-signups?detail=1`), event_signup_pairs, assessments, venues. RPCs `get_player_cards`, `get_venue_league_stats`.
- **Was:** 4 tabs (Overview, Peers, Favorites, Predictions), ~4.2k lines, an events chip strip in the hero, its own auth + player fetch.
- **Decisions (2026-12-24, user):**
  - **One scrolling page, easy access to each section:** a sticky chip nav under the site nav (scroll-spy, smooth scroll, reduced-motion aware). Sections: **You** (hero), **To do** (only when something is pending, with a count), **People**, **Courts**, **Matches**, **Rating**, then a "More" footer.
  - **Hero:** photo (tap to change), name, nickname, last-5 form dots, a streak chip (3+), rating with its 30-day change (`get_player_cards`), and Matches · W–L · Win % · Peak. Actions: **Share my card**, Edit profile, Request reassessment, Public profile →.
  - **Shareable stats card (user decision: server image, nickname only):** a PNG built with `next/og` from public data only (the anon client), so it never carries a real name, photo or contact. It shows the nickname, rating + 30-day change, a sparkline, matches, W–L, win %, a streak, last-5 form, best duo (top partner's nickname · matches), home court (most completed matches, sites rolled up to the club) and "Since <year>". Formats: story 1080×1920, post 1080×1350, OG 1200×630. `GET /players/[id]/card?format=story|post|og[&download=1]` (CDN cache 1 h) and `/players/[id]/opengraph-image` (link previews for profiles). The sheet previews it, shares via the phone share sheet (`navigator.share` with the file), falls back to a download, and copies the profile link. The preview URL carries `&v=<matches>-<rating>` so a new result busts the CDN copy.
  - **To do:** partner invites, rating requests, my live event signups (status, "Needs partner", approved-unpaid shows the `PaymentNote`) and events with signups open (Join / Pair up / Verify first). The old "played" chips are gone (that history is on `/events`). `GET /api/events/my-signups?detail=1` returns each live signup with its event and a `paid` flag, so the browser no longer reads `signups_events` or `payments` directly.
  - **People:** the profile's `PartnersCard` (top 5 with W–L) and `RivalriesSection`.
  - **Courts:** `CourtsPassport` (W–L per club, home court marked). It now takes light props (`names`, `clubOf`, `leagueClubs`), so the dashboard gets them from `useClubIndex` (venues + league stats, cached) instead of the full courts payload.
  - **Matches:** my upcoming scheduled matches, then the latest 5 results as `MatchCard`s, and "All my matches" → `/matches?view=feed&players=<id>`.
  - **Rating:** `ProgressionSection` over the whole ledger, as on the profile.
  - **Removed (user decision):** the Peers tab (similar players + the 4-slot win-probability calculator, which stays on `/tools/duel`), the Predictions tab (Predict is linked from the footer), the "Public profile" (`is_public`) toggle, the hero's Preferred schedule button (it moved into Edit profile as a row that opens the schedule editor), the `?tab=` and `?p1..p4` URL state. Old `?tab=` links just land on the page.
  - **No highlights / "year in padel"** this round (user decision).
- **Code:**
  - Uses `useCurrentPlayer` (no inline auth fetch) and `usePlayerProfile` + `useDashboardStats(..., Infinity)`.
  - Moved: `WinProbabilityCalculator` → `src/app/tools/duel/`; `EditScheduleModal`, `SimilarPlayersSection` → `src/components/`; `ProgressionSection`, `RivalriesSection` → `src/components/player/`.
  - Deleted: `HeroSection`, `PartnersSection`, `PredictionsTab`, `usePlayerMatches`, `useUnviewedPredictionResults`, `useUserPredictionHistory`.
  - `get_player_cards` row mapping moved to `src/lib/playerCardStats.ts` so server code can use it. New shared hooks: `useNavHeight` (lifted from `MatchFeed`), `useIsClient`.
  - Lint: fixed the pre-existing errors in the files touched (`RecalibrationRequestModal` now mounts fresh on open; `ProgressionSection` uses `useIsClient`). Repo lint is at 12 errors, all in untouched files.
  - The `recruit_invitation` preference bug was already fixed (it is in `VALID_NOTIF_TYPES`, and prod `player_notification_preferences` has no type constraint). Closed.
- **Not checked:** the signed-in dashboard wasn't clicked through in a browser this session (no member login available). The share-card PNGs, `/players/[id]/opengraph-image` and every affected page were checked on a production build against prod data.

### 8. [x] `/ladder` Solo and duo ladder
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
- **Decisions (2026-12-24, user):** **retired, whole feature.** Admin tabs, `/ladder` (redirects to `/players`), the match-route hooks, dashboard bits, opt-in toggles and ladder emails are gone. The code lives in `archive/ladder/` (excluded from tsconfig, eslint and vitest) with a README covering concepts, tables and how to restore it. The 16 `ladder_*` tables stay as read-only history. Left in place: `players.is_ladder_opt_in`, the ladder notification-preference rows and `public/ladder/*.png` (old emails link to them).
  - **Contract later:** drop the `ladder_*` tables and RPCs, `is_ladder_opt_in`, and the ladder notification types.

### 9. [x] `/predict` Match predictions (archived)
- **Files:** `predict/page.tsx` (449), `PredictMatchCard` (656), `PredictorLeaderboard` (106), `ConfirmPredictionModal`, `rewardDisplay.ts`. Logic is in `src/lib/predictions`, `src/lib/rewards/v1`.
- **Tables:** predictions, prediction_results, matches, match_teams, match_sets, match_player_ratings, players, player_rating_events. RPC `get_predictor_leaderboard`.
- **Decisions:** **Archived 2026-12-24 (user): kept revivable in `archive/predict-tools/`** (see its README). `next.config.ts` redirects to `/dashboard` (307); the dashboard footer links are gone. Data stays in the DB. The public `api/predictions` and `api/predictor-leaderboard` routes went with it. Scoring, voiding and deleting predictions in the admin match routes stays, so editing a past match keeps the history consistent.

### 10. [x] `/tools`, `/tools/duel`, `/tools/find` (archived)
- **Files:**
  - `tools/page.tsx` (74)
  - `tools/duel/page.tsx` (130) + `DuelPoolSection` (306) + `generateFairDuel.ts`
  - `tools/find/page.tsx` (124) + `ScheduleHeatmap` (301)
- **Tables:** players, player_rating_events, player_schedule_preferences. Duel also reads ladder tables.
- **Known issues:** check that people actually use these. Duel overlaps with ladder roulette.
- **Decisions:** **Archived 2026-12-24 (user): kept revivable in `archive/predict-tools/`** (see its README). `next.config.ts` redirects to `/dashboard` (307); the dashboard footer links are gone. Data stays in the DB. Edit profile: the Duel opt-in toggle is hidden; **Preferred schedule stays** (user decision), so Find a game has fresh data if it comes back.

### 11. [x] `/courts` Courts map
- **Files:** `src/app/courts/` (`page.tsx`, `[venue_id]/` with `VenueHero`, `VenueLeague`, `VenueImprove`, `VenueAdminLink`, OG images), `src/components/courts/` (`CourtsExplorer`, `VenueTile`, `CourtsPassport`, `VenueFacts`, map), `src/lib/courts/*` (`explore.ts` filter/sort, `passport.ts`, `usePlayerVenueRecords`). Phases 2–4: `src/components/admin/courts/` (Admin › Courts tab), `src/app/api/admin/courts/*`, `src/app/api/courts/[venueId]/{reviews,photos}`, `VenueReviews`, `VenuePhotos`, `SuggestChangesForm`, `src/lib/courts/{inputs,community,photos,revalidate}.ts`. Tests: `courtsExplore.test.ts`, `courtsInputs.test.ts`. See `docs/courts.md`.
- **Tables:** venues, courts, venue_names, venue_submissions, venue_status_history, plus matches (`venue_id`), match_teams, match_sets for league stats. venue_reviews, venue_photos (+ storage bucket `venue-photos`). RPCs `get_venue_league_stats`, `get_venue_league_players`, `get_venue_review_summary`.
- **Plan (user decisions, 2026-12-24):** keep it simple for visitors; every venue gets its own page; any signed-in user can review and contribute; photos and structured edits need admin approval, reviews go live and admins can hide them. Four phases with a checkpoint after each: (1) simpler page + venue pages + league stats, (2) Admin › Courts editor, queue and match-venue linking, (3) reviews, (4) photos + structured edit suggestions.
- **Decisions (phase 1, 2026-12-24):**
  - **List:** title, one line and an inline stat line (open clubs, open courts, regions, "league played at N") replace the 4 stat tiles. A search icon expands into an input (`/` focuses it). Filters and sort live in a **collapsible panel, collapsed by default**, with removable chips. Venues are a grid of tiles (court-colour header, status, Private / Members only badge, courts + swatches, "N matches" league chip) that link to the venue page. Default sort is **League favourites** (most league matches, closed last); also Most courts and A–Z. The Map | List switch only shows once a venue has coordinates (0 of 34 today). `?venue=x` links redirect to `/courts/x`.
  - **Venue page:** a hero (status, access badge, place, courts, opened, Book button, admin Edit link), **League at this club** (matches, players, games, bagels, date range, "Your record here" for members), **Kings of this court** (most wins, 3+ matches and a win), the latest 3 `MatchCard`s with a link to `/matches?venue=<id>&view=feed`, the club facts (`VenueFacts`, formerly `VenueCard`) and "Suggest an edit". It has its own OG image. It is prerendered per venue with `revalidate = 300`.
  - **Courts passport** (members): the clubs you've played league matches at, with W–L, from the cached match indexes.
  - **Data:** `matches.venue_id` (FK, nullable), resolved from the free-text `matches.venue` by a trigger (`resolve_venue_id`: name or alias, case/space-insensitive), so the admin match tabs are unchanged. Backfill: 892 of 903 linked (11 have no venue). User decisions: "Play Padel" was Greenfield's legacy label (matches relabelled; alias kept), "Play Padel Pavilion" is its own venue (separate site a block away, coordinates to add), "Unilab" is a private court (new venue, `access = 'Private'`), the one "Prosmash" match is Prosmash Makati. Informal labels (MPC BGC, ACC, Warehouse 71, MPC Arcovia, Palm Beach) became aliases. The backfill didn't bump `matches.updated_at`.
  - **Private vs public flag:** the existing `venues.access` column (`Public` / `Members` / `Private` / `Unknown`); the UI shows Private and Members only.
  - **Removed:** `VenueList` (replaced by tiles), `BackToHome` (no users left), the venue modal.
  - **Also:** `SiteHeader` keeps a tab active on its detail pages (`/courts/x`, `/players/x`, `/events/x`).
  - **Admin › Courts (phase 2):** a new admin tab with three sections. **Venues:** edit every field, paste a Google Maps link (or "lat, lng") for coordinates with a preview and a "check on Maps" link, edit courts (set N, copy row 1 to all), add/remove history; renaming records the old name. **Review queue:** suggestions with a current → proposed diff and per-field "apply" checkboxes, pending photos (approve / reject / make cover), published photos and reviews (hide / unhide). **Match venues:** unlinked `matches.venue` labels with counts; linking adds an alias and backfills. Every write revalidates `/courts` at once. Admin emails link here.
  - **Reviews (phase 3), removed 2026-12-24 (user decision: "we're not after that"):** 0 reviews existed in prod. Removed from the venue page, tiles, map card and hero (stars), the "Top rated" sort (`?sort=rated` falls back to the default), the review API routes and Admin › Courts. The `venue_reviews` table and `get_venue_review_summary` RPC stay until a contract drop. It was: any signed-in user, 1–5 stars + optional text, one per user per venue, live at once; members appear under their nickname (real name for members via the directory), others pick a display name. Admins hide; editing keeps a hidden review hidden. Stars show on tiles and the hero; "Top rated" sort needs 2+ reviews.
  - **Photos + structured suggestions (phase 4):** signed-in users upload photos (resized in the browser to ≤1600px WebP, 3 MB cap, signed upload URL), held as pending until an admin approves; the cover photo replaces the gradient on the tile and hero. Signed-in users suggest field changes on a prefilled form (only changed fields are sent, stored in `venue_submissions.proposed`); anonymous visitors keep the free-text form.
  - **Data (phases 2–4):** migrations `20261225000001_courts_community` and `20261225000002_review_summary_definer` (applied). `user_id` and moderation columns are never granted to the public; hidden reviews and non-approved photos are filtered by RLS. `npm run courts:verify` checks all of it, plus storage.

### 12. [x] `/reset-password`
- **Files:** `reset-password/page.tsx` (166). No tables.
- **Is it used?** Yes: it is where Supabase's password-reset email lands (`EmailAuthForm` › "Forgot password?"). 13 accounts use email + password, 4 of them active in the last 90 days.
- **Decisions (2026-12-24):** keep it. It now uses `SiteHeader` and the `/join` styles (16px inputs, show/hide password, `autoComplete="new-password"`). Success says "Password updated. You're signed in." with a dashboard button (the old text said "You can now sign in", but the person is already signed in). An expired link explains itself and offers "Send a new link" (`SignInOptions`). `layout.tsx` adds a title and `noindex`.

### 13. [x] `/admin` Admin panel
- **Was:** 13 tabs in ~10k lines (4 match tabs, 3 player tabs, a 1,591-line Events tab, Courts, 4 ladder tabs), light-mode first, status dropdowns and "Calculate" buttons.
- **Decisions (2026-12-24, user):** the admin's job is to set matches, players, courts and events. Ask only what's required, prefill smart defaults, fold optional fields away. Keep the membership inbox and event draft/publish. Remove resend-emails, manual add/pair in events and bulk status selects. Retire the ladder (8). Signups get two independent admin marks, **Approve** and **Mark paid**, recorded by hand; **PayMongo removed**.
- **Done:**
  - **Shell** (`src/components/admin/AdminShell.tsx`, `ui.tsx`): tabs Matches · Players · Events · Courts · Requests (always shown, with a count badge when something is pending, so the tab never pops in after load). `?tab=matches|players|events|courts|requests` with `&match=` / `&event=` deep links; legacy values (`SCHEDULE_MATCH`, `EVENTS`, `MEMBERS`, …) still land. Forms open in a `Sheet` (right drawer on desktop, bottom sheet on mobile).
  - **Matches** (`src/components/admin/matches/`): sections Needs result (past scheduled, oldest first) · Upcoming · Results (player search, event filter). New match: 4 players with type-ahead and win probability, date (today), venue / event / type prefilled from the live event and last used (`localStorage`); time and YouTube folded; "Already played?" takes the score and records it in one go. Match sheet: Enter result (3rd set only on 1–1, live rating preview), Edit score (only when it's the latest match for all 4; reason shown otherwise), details, players (not on completed), forfeit / cancel / delete. `semis` is now accepted.
  - **Server:** `admin/matches/_lib/` (`matchInput`, `matchTeams`, `recordResult`, `reviseEligibility`). `update` is a thin dispatcher; `create` takes optional `sets`; `revise` has a GET eligibility check. Status `assigned` dropped. Deleted unused routes: `matches/[id]/ratings`, `resend-emails`, `admin/ratings` (integrity), `resolve-predictions`, `players/[id]/verify`, `signups/pair`, the manual-add `POST admin/signups`.
  - **Players:** list + sheet. New player needs name and starting rating (prefilled 3.00, the prod median/mode); nickname defaults to the first name; photo folded. Changing a rating warns that it rewrites the `initial_rating` event.
  - **Requests:** claims and applications in one inbox (approve applications with a starting rating). No History toggle: both endpoints return pending items only.
  - **Events:** list (drafts/live/upcoming, past) + sheet. New events need name and start date and save as drafts; fee, signups and page content are folded. Empty fee = free (`requires_payment=false`). `status` is derived from the dates on save. Publish/unpublish and open/close signups are buttons. Roster: pairs grouped, Approve / Decline / Restore, Mark paid (amount = fee, method remembered) and Undo paid.
  - **Payments:** `POST admin/signups/[id]/payment` records a paid `payments` row without touching status, and still sends the player's receipt email. Public side: approved + unpaid shows "Approved · pay the organizer" with `events.payment_instructions` (`PaymentNote`). Deleted `/api/payments/create-link`, `/api/payments/webhook`, `PendingPaymentPanel`, `DashboardBanner` and the `paymentCompleted` / `signupPaymentRequired` emails. Unpaid signups no longer lock the dashboard, tools or recalibration.
  - Caches: `invalidateMatchCaches`, `invalidatePlayerCards`, `invalidateAdminEvents` after admin writes.
  - Tests: `adminMatchForm.test.ts` (score parsing, 3rd-set rule, defaults).
  - **Checklists (2026-12-24, user request):** "ask the minimum, then fill in one category at a time, and see what's still missing", on every panel. The shared pieces are `src/components/admin/steps.tsx`: `StepNav` (progress bar + submenu; each category is done ✓ / to fill (amber) / optional / info, with an unsaved dot), `StepPanel`, `StepActions` (Discard · Save · Save & next) and `firstStep`/`nextStep` (open on the first to-do; next = the next to-do, wrapping round). Tests: `adminSteps.test.ts`.
    - **Courts:** a new venue asks for the name only (Maps link, court count and id are optional). The venue editor has Basics · Location · Photos · Courts · Dates & history · Club & sites · Sources & notes (`courts/venueChecklist.ts`; "to fill" = type/access, map pin + city, a cover photo, courts with colour + cover). The venue list shows "N to fill" or ✓ per club and filters on Needs photo / location / courts / basics. On phones the list and editor take turns. The courts table became cards: a count, "Set all courts" (colour, cover, glass), then per-court tweaks with dates folded away.
    - **Club photos:** admins upload from the Photos category (`POST/PATCH api/admin/courts/venues/[id]/photos`, resized in the browser). They're published at once, and the first one becomes the cover. The cover has a `FocusPicker` (tap/drag/arrow keys) with previews of every crop (tile and map card, club page desktop and phone, gallery). It's saved as `venue_photos.focus_x/focus_y` (object-position %, default 50/50) via `PATCH photos/[id] {action:"focus"}` and applied on `VenueTile`, `ClubMapCard`, `VenueHero` and the gallery. Migration `20261225000004` is applied (2026-12-24). Reads still fall back to centred covers if the columns are ever missing.
    - **Players:** a new player asks for name + rating (nickname = first name), then opens at Photo. Categories are Name & rating · Photo · Account (info). The photo is uploaded with a square crop around the chosen focus (`POST/DELETE api/admin/players/[id]/photo`, bucket `player-avatars`). The list filters on No photo / Not linked.
    - **Events:** a new event asks for name, type and dates. Categories are Name & dates · Signups & fee (incl. open/close) · Event page · Publish (lists what's still to fill; delete lives here) · Roster. Past events mark nothing as to fill.
    - **Matches:** the match sheet has Result · When & where · Players · Didn't go ahead? (or Cancelled). Details and players save in place and move on; result, forfeit, cancel and delete still close the sheet. New match is unchanged (already minimal).
- **Pending:**
  - ~~**Data step:**~~ done 2026-12-24: 13 `pending_payment` signups moved to `accepted` in prod (accepted 40 → 53, 0 `pending_payment` left). No emails sent.
  - **Contract later:** drop `payments_paymongo`, `webhook_events` (if only PayMongo used it) and the `pending_payment` check value; remove `PAYMONGO_*` env vars from Vercel; drop `event_proposals`.
  - Fix the 2 stale past "scheduled" matches from Needs result.
  - Admin write flows not yet exercised against prod by an admin.

### 14. [x] Shared chrome: header, navigation, emails
- **Files:** `src/components/SiteHeader.tsx`, `src/app/layout.tsx`, `src/lib/email/*`
- **Known issues:**
  - *(Corrected 2026-12-23)* An earlier note said `SiteHeader` pulls in ~24 tables. That was wrong. It only queried `matches` and `predictions`, for the Predict dot, and that was removed in the Home review. The header now only checks auth.
  - Nav links live in `NAV_LINKS` in `SiteHeader.tsx`.
  - Check email templates against the rules in `CLAUDE.md`.
- **Decisions (2026-12-24, user):**
  - **Header:** all four links fit beside the logo on phones from 375px (tighter gaps and letter-spacing; below ~340px they scroll). The sign-in dropdown reuses `SignInOptions`, so it now carries the Terms/Privacy note; it closes on Escape or an outside click, has a "New to the league? Join" link, and spans the screen under the bar on phones.
  - **Layout:** `metadataBase` from `SITE_URL`, default title "Padel League PH", `openGraph.siteName`. The description keeps "Men's" (user).
  - **Emails:** one shell, `src/lib/email/layout.ts` (`emailLayout`, `memberFooter`, `adminFooter`, `detailsTable`, `panel`, `para`, `esc`). All 21 templates use it with the same subjects, recipients, preference checks and wording; every user-typed value is now HTML-escaped. Match results gained the "You're receiving this…" line. The prediction-voided email links to `/matches` (Predict is archived). The unsubscribe route now accepts `predictions`: those links used to fail with "Invalid notification type".

---

## Cross-cutting notes

These are things no single page owns. Resolve each one during the page in brackets, or as its own item when it comes up.
- ~~**Payments split by provider**~~ → PayMongo removed in 13; `payments_paymongo` dropped 2026-12-24.
- ~~**Ladder solo/duo duplication**~~ → ladder retired in 8.
- **Identity:** ~~players link to auth by `email`~~ → `players.auth_user_id` (expand, 2026-12-24, `20261228000005`): backfilled 113 links, triggers keep it in step with emails on both sides, `get_my_player` / `is_member` / `my_player_ids` and `selectPlayerForUser` match the id first, email second. **Contract later:** drop the email fallback once every member has signed in since (check `players` with an email but no `auth_user_id`). `admin_users` stays a separate table.
- ~~**`signups_*` naming is confusing**~~ → kept on purpose (user, 2026-12-24); documented as table comments (`20261228000004`) and in CLAUDE.md.
- **Champions aren't stored anywhere** (parked by the user 2026-12-24). Matches can't tell who won an event (see 5). Add an explicit record if we want champions on events, players or home.
- **Flat `src/lib`:** ~40 `useX` hooks plus loose files. Group them by domain as each page's code is touched.
- **Data access spread out:** ~22 page/component files call Supabase directly. Move those queries into data modules when the page is reviewed.
- ~~**Duplicate / legacy code:**~~ (2026-12-24)
  - `src/lib/ratingCalculator.ts` is not a duplicate: it's the 68-line adapter (formula version switch + flat result) over `ratings/v3/calculate.ts` that the admin match routes use. Kept. `/api/ratings/v3/calculate` is only called by its own test.
  - Supabase clients: 9 call sites → 2 files. Browser: `src/lib/supabase.ts`. Server: `getServerAnonClient` / `getServerUserClient` / `getServerServiceClient` in `src/app/api/_lib/supabase.ts` (admin auth, events routes, courts data and the share card all use them).
- **Tests:** only 12 test files. Add tests around logic before changing it: rating, payments.
- **Rating ledger:** `player_rating_events` is good. Keep it as the model for other ledgers.
- **`players.created_at` is not a join date.** Every row is from the 2026-04-11 import, while matches date back to 2024-07. Use the first completed match, or add a real `joined_at`, for anything about when people joined.
- **Player privacy (members-only identity):** see *0. Privacy lockdown*. Select only `PUBLIC_PLAYER_COLUMNS` from `players` in browser code, and get names/photos through `usePlayerDirectory` / `applyPlayerIdentity`.
- **Lint is green** (0 errors, 2026-12-24). Keep it that way: for client-only rendering use `useIsClient`; for fetch hooks key the result by its input and derive `loading` instead of resetting state in an effect (see `usePlayers`, `usePlayerRatingEvents`).
