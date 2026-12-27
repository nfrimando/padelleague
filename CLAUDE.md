@AGENTS.md

# Padel League PH

A Next.js web app for a competitive padel league in the Philippines. Members can view matches, stats, ratings, and player rankings. New members express interest to join; existing members register for events set up by organizers.

## Ongoing: Codebase Revamp

We are revamping the app **page by page** in place (not a rewrite). For each page we decide which features to keep, change or remove, check the tables behind it, and clean up its code. **Before any revamp, refactor or cleanup work, read [`docs/REVAMP.md`](docs/REVAMP.md).** It holds the page checklist, the review steps, what's next and the progress log. Keep it updated as pages are done. Until a domain is migrated, the rules below still apply to it.

## Data Model

Core tables: `players`, `matches`, `match_teams`, `match_sets`, `match_player_ratings`, `player_rating_events`, `events`, `signups_events`, `signups_players`, `player_claims`, `payments`, `admin_users`. (The PayMongo, ladder and legacy assessment tables were dropped on 2026-12-24; backups outside the repo.)

- Players link to sign-ins by `players.auth_user_id` (= `auth.users.id`), with the email as a fallback for rows not linked yet. DB triggers keep it in step: setting a player's email links that sign-in, and a sign-in's email change carries over to `players.email` (migration `20261228000005`). Server code finds the caller's player with `selectPlayerForUser` (`src/app/api/_lib/currentPlayer.ts`), never `.eq("email", user.email)`. The column is not readable from the browser.
- Match structure: `matches` → `match_teams` (team 1 & 2) → each team has `player_1_id` + `player_2_id`
- Member-made matches (maker–checker): members create matches they play in (`matches.created_by_player_id`; null = admin) through `/api/matches*`. A posted score is a claim in `match_reports` (`pending` → `confirmed` | `disputed` | `withdrawn`; one open per match); the match stays `scheduled` until a player on the **other** team confirms (`/api/matches/[id]/confirm`) or an admin saves the result, both via `recordMatchResult`, which closes the report. Never complete a match from a report any other way. Cards show an open report as "unconfirmed" (`MatchWithTeams.pending_report`, loaded by `loadMatchDetails`). Rules in `src/lib/memberMatch.ts`; report helpers (`closeOpenReport`, `clearMatchResult`) in `src/app/api/admin/matches/_lib/reports.ts`. Reporter ids and dispute notes are server-only.
- Per-match rating calc is stored in `match_player_ratings` with `formula_name` (prefer `v3` > `v2` when multiple exist). This is the historical record of *each match's* `rating_pre`/`rating_post`.
- Events are stored in `events` table. "Seasons" are main events, but other types exist.
- `matches.venue` is the free-text label admins type; `matches.venue_id` links it to the court map (`venues`). A DB trigger resolves the label to a venue by name or `venues.aliases`, so never set `venue_id` by hand unless overriding. Add an alias to link a new label (or use Admin › Courts › Match venues).
- Court map type vs access: `venues.venue_type` is what the place is (Club, Resort, Multi-sport, Public court, Residential, Rental, Private home, Institution) and `venues.access` is who can play (Public, Members, Residents, Guests, Private, Unknown). Residential, Rental and Private home keep only an approximate pin (~1 km) and no place or booking link: the DB trigger `venues_protect_homes` enforces it. Labels: `venueTypeLabel` / `venueTypeTag` / `accessBadge` (`src/lib/courts/explore.ts`). See `docs/courts.md`.
- Court map sites: `venues.parent_venue_id` makes a venue a *site* (second location) of a club: one tile/page per club, a map pin per site, league stats roll up (`get_venue_league_stats`). Never show booking or directions: the league is independent of the clubs.
- Court map wiki: any signed-in user adds clubs (name + location only) and edits unverified ones live, through `/api/courts/venues*`; every edit lands in `venue_revisions` (admin Undo in Admin › Courts › Recent edits). Pages credit the community: "Added by X · improved by Y" (`Venue.contributors`, loaded server-side in `data.ts`; `contributorShort`/`contributorFull` in `explore.ts`) as player nicknames, never a name, email or user id. Admin edits are never credited (the league is never highlighted); unverified clubs with no credit invite people to add what they know. `venues.verified_at` (admin-set) shows a badge and locks the club for the community (changes by email). Courts follow their club's status: closing a club closes its courts, other changes move the courts that matched the old status (`courtsFollowingVenue`). Admins confirm or adjust them in a dialog (`CourtsFollowDialog`, sent as `court_statuses` on the venue PATCH); the community form updates them in place. Shared writes in `src/lib/courts/write.ts`, rules in `src/lib/courts/wiki.ts`.
- Court map community: `venue_photos` (pending until approved, admin uploads live at once; files in storage bucket `venue-photos`; `focus_x`/`focus_y` = the cover's focal point, render with `photoFocus`), `venue_submissions.proposed` (structured field changes). Public writes go through `/api/courts/*` server routes; `user_id` is never exposed. Reviews were removed on 2026-12-24 (`venue_reviews` dropped).
- Admin access is checked against the `admin_users` table
- `signups_players` = membership applications from `/join`; `signups_events` = event registrations (names kept on purpose; table comments say so).
- Event signups: **Approve** (`signups_events.status` `applied` → `accepted`) and **Mark paid** (a `payments` row with `status='paid'`) are independent admin marks, recorded by hand. There is no online payment. `pending_payment` is retired (the DB no longer accepts it; code that still maps it to `accepted` is harmless).
- The ladder is retired: its code is in `archive/ladder/` (outside the build; see its README). Don't import from it.
- Predict and Tools (Duel roulette, Find a game) are archived, revivable, in `archive/predict-tools/` (outside the build; see its README). `/predict` and `/tools*` redirect to `/dashboard`. Don't import from it. Their data stays (`predictions`, `prediction_results`, `player_schedule_preferences`), and the admin match routes still score, void or delete predictions for past matches.

## Player Rating Events Ledger

`player_rating_events` is the **chronological ledger** of every rating-changing event for a player and the **source of truth for a player's current/effective rating and rating progression**. One row per event: `event_type` (`initial_rating` | `match_win` | `match_loss` | future types), `rating_before/after/delta`, `source_type`/`source_id` (e.g. `'match'` + match_id), `occurred_at`, `metadata` (jsonb, e.g. `{ "formula": "v3" }`).

**Sync (automatic):** DB triggers (`supabase/migrations/20260617000002_*`) mirror the two existing sources into the ledger — `match_player_ratings` → `match_win`/`match_loss` events (best formula priority, one row per player+match), and `players.initial_rating` → the `initial_rating` event. Match deletion cascades through the trigger. **You never write match/initial ledger rows by hand.**

**RULE — new rating sources:** any feature that changes a player's rating *outside* matches/initial rating (recalibration, admin adjustment, bonus, penalty) **MUST insert its own `player_rating_events` row** with a descriptive `event_type` + `metadata`. All progression UIs must handle unknown `event_type` values gracefully (see `describeRatingEvent` in `src/lib/ratingEventDisplay.ts`).

## Player Rating Resolution

A player's **current/effective rating** is the most recent `player_rating_events.rating_after` (ordered by `occurred_at` desc, then `created_at` desc). The `initial_rating` event is the baseline origin, so there is no separate fallback step — read it via `usePlayerRatingEvents` (client) or the ledger query in `resolvePreMatchRatings` (server). At match completion, the pre-match rating is the latest `rating_after` *excluding that match's own event*, so non-match rating shifts are respected.

**Per-match historical pre-ratings** for *display inside a specific match* (`buildPreMatchRatingLookup` / `matchAssembly`) still read `match_player_ratings.rating_pre` — those are recorded facts about that match, not the player's current rating.

Apply the ledger rule everywhere current rating / progression is read — win probability, dashboard, player profiles, player cards (incl. the /players sorts).

## Player Privacy (members-only identity)

Only signed-in **members** (a sign-in linked to a `players` row) and admins see players' real names, photos and contact details. Everyone else sees **nicknames and initials**. This is enforced by DB column grants (contract migration `20261224000002`).

- Browser code may select only `PUBLIC_PLAYER_COLUMNS` / `PUBLIC_PLAYER_EMBED` from `players` (`src/lib/playerPrivacy.ts`). Never select or filter on `name`, `email`, `image_link`, `phone_*`, `country` or `preferred_side` from the browser.
- Get identity through the directory: `usePlayerDirectory` / `loadPlayerDirectory` / `withPlayerIdentities` (`src/lib/usePlayerDirectory.ts`), and `applyPlayerIdentity` / `applyTeamIdentities`. Server-rendered data is masked with `EMPTY_DIRECTORY`, and the client overlays it (`overlayPlayerIdentitiesDeep`).
- The signed-in user's own row comes from `fetchPlayerByEmail` → RPC `get_my_player`.
- API routes that return players to possibly-anonymous callers via the service client must use `maskPlayerForViewer` / `callerIsMember` (`src/app/api/_lib/viewerPrivacy.ts`).
- `players.is_public` was dropped (2026-12-24). Nothing unlocks identity for visitors.

## Rating System

V3 is an ELO-inspired algorithm in `src/lib/ratings/v3/calculate.ts`:

1. **Expected win probability (EWP)** — from average team ratings using ELO formula
2. **Actual performance** — percentage of total games won across all sets (not just sets won)
3. **Reward curve** — scaled by how much a team outperformed their EWP
4. **Win floor** — winners always gain at least `+0.08`
5. **Symmetric delta** — loser mirrors winner's delta as negative

This rewards dominant wins (6-0 6-0) over squeaky wins (7-6 7-6).

## Routes

- `/` — public homepage with live stats and recent matches
- `/players` — every player as a "trading card", with search (`?q=`) and sort (`?sort=`: on fire = 30-day rating gain (default; podium for the top 3), recently active, top rated, win %, most matches, streak, new faces); stats from the `get_player_cards` RPC. Replaced the old `/leaderboard`, which now redirects to `/players?sort=rating`
- `/players/[id]` — player profile: hero, full rating chart, partners, rivalries, match history
- `/matches` — every match as a month heat calendar (default; `?month=&day=`) or a day-grouped feed (`?view=feed`, Upcoming pinned on top), with event / type / player filters (`?event=&type=&players=`; 2 players show head to head)
- `/events` — open/live/upcoming events as featured cards, then every past event by year (matches, players, most-wins leader). `/events/[event_id]`: hero, signup (plus a pay-the-organizer note once approved) while open, stats, per-event standings, latest matches, roster. Events are created in Admin › Events (no member proposals). Each event's own teams and awards live in a hand-made static page in `public/` (`/11.html`, `/duo_standings.html`); its path is `events.url_link` (Admin › Events › Event page › Standings page), and the cards and hero link to it when set (`standingsHref`). No app logic computes those standings
- `/courts` — every padel club in the PH: a MapLibre street map (OpenFreeMap) beside club tiles (league favourites first); clicking a tile or pin focuses the club on the map and opens a card linking to its page (`?club=&site=`); collapsed filters (`?q=&region=&status=&type=&cover=&color=&verified=&sort=`); "Add a club" for anyone signed in; a one-line venue/court count and a slim passport row so the map shows at once; on phones an open search takes the whole toolbar row; one finger pans the map and it stays within the Philippines (`maxBounds`). `/courts/[venue_id]`: venue page with league stats at the club, best records, latest matches, photos, facts and "Edit this club" (or "Email a change" when verified). Admins edit everything in Admin › Courts. Runbook: `docs/courts.md`
- `/dashboard` — the signed-in member's page: one scroll with a sticky jump nav (You · Rating · Courts · Matches · To do · People). Hero with **Add match** and **Share my card**, the To do lists member matches to post / confirm / dispute / cancel (`MyMatchTodos`), the rating chart, courts passport, upcoming + latest matches, to-dos (invites, rating requests, my signups, open events), partners + rivals
- `/players/[id]/card?format=story|post|og` — the player's shareable stats card as a PNG (nickname and public stats only; also the profile's `opengraph-image`)
- `/join` — asks "played before?" first: claim your profile (`?path=claim`), apply (`?path=new`) or apply for a friend (`?path=friend`). Application needs name, nickname, WhatsApp phone and 2+ members (the form asks for 3; `search_league_players`, nickname + "First L." only); warns on an unclaimed look-alike. Signed-in accounts see their status (`GET /api/membership/me`). Code in `src/components/join/`, rules in `src/lib/membership/`
- `/assess/[id]` — a member rates a peer assessment (a new applicant or a recalibration) by comparisons. `/recruit*` and `/recalibrate*` redirect here or to the dashboard / Admin › Requests
- `/admin` — admin panel (gated by `admin_users` table): Matches (rose badge = disputed member scores) · Players · Events · Courts · Requests (count badge when something is pending) (`?tab=…&match=|event=`). A match sheet can confirm or reject a member-posted score and **undo a result** (completed/forfeit → scheduled or cancelled: removes sets, ratings, predictions and re-anchors chains); a completed match must be undone before it can be deleted. Built from `src/components/admin/ui.tsx` (`Sheet`, `Field`, `MoreOptions`, `Segmented`, `ConfirmButton`, `adminFetch`): ask only what's required, prefill defaults, fold optional fields. Match result logic lives in `src/app/api/admin/matches/_lib/`

## Reuse First

**Components** — use these before adding new variants:

- `MatchCard` — renders a single match with teams, score, and badges (an unconfirmed member score included)
- `AddMatchButton` / `AddMatchSheet` (`src/components/matches/`) — the members' "+ Add match" (nav, dashboard, `/matches`); `MyMatchTodos` + `useMyOpenMatches` for the dashboard; call `memberMatchesChanged()` after any member match write
- `PlayerCard` — player avatar, name, rating badge, optional sparkline
- `PlayerDiscoveryCard` — grid card for the players browse page
- `TeamCard` — team block with two players for match detail views
- `MatchFiltersCard` — event + type filter selectors (reuse on all match/player pages)
- `SiteHeader` — sticky nav; accepts `rightSlot` for context-specific actions
- `PlayerSearchBox` — search input with dropdown suggestions
- `ProgressionSection`, `RivalriesSection` (`src/components/player/`) — rating chart over ledger events; per-opponent W–L. Used by the dashboard and profile
- `CourtsPassport` — a member's W–L per club; takes `names`/`clubOf`/`leagueClubs` (from the courts data or `useClubIndex`)
- `EditProfileModal` (includes the Preferred schedule row → `EditScheduleModal`)

**Hooks** — use these before writing new fetch logic:

Auth / current user:
- `src/lib/useViewerIsMember.ts` — is the viewer a member (cached; backed by the directory)
- `src/lib/useCurrentPlayer.ts` — **always use this first** when any component needs to know the signed-in user or their player record. Returns `{ user, player, isLinked, isLoading }`. `isLinked` is `true` when the auth email maps to a row in `players`. Never re-implement this fetch inline.
- `src/lib/useNavHeight.ts` — the sticky site nav's height, for things that stick below it. `src/lib/useIsClient.ts` — client-only rendering without setState-in-effect
- `src/lib/useAuthUser.ts` — fast, UI-only "is someone signed in?" (local session, no network, module-cached). Use for nav/CTA chrome that must not flicker; use `useCurrentPlayer` when you need the player row.

Players:
- `src/lib/usePlayers.ts` — list of players (supports `onlyActivePlayers`, `orderByName`, custom `select`)
- `src/lib/usePlayerSearch.ts` — client-side filter by name/nickname
- `src/lib/usePlayerMatchCounts.ts` — match counts + latest rating (latest rating overridden from the `player_rating_events` ledger)
- `src/lib/usePlayerProfile.ts` — one player's profile data (identity-applied player, matches with teams and sets, ledger events). Derive stats with `useDashboardStats`.
- `src/lib/usePlayerCards.ts` — card stats for every player (form, streak, sparkline, 30-day change, top partner), one cached RPC call. No identity fields. Row mapping in `src/lib/playerCardStats.ts` (server-safe)
- `src/lib/share/` — the shareable player card: `playerCard.ts` (pure shaping, sizes, `shareCardUrl`), `playerCardData.ts` (server loader, anon client only, cached), `playerCardImage.tsx` (`renderShareCard`)
- `src/lib/usePlayerDirectory.ts` — member-only identity directory (see Player Privacy)
- `src/lib/usePlayerRatingEvents.ts` — **the ledger hook**: a player's rating events (oldest→newest) + `latestRating`. Use for current rating + progression. Pair with `describeRatingEvent` (`src/lib/ratingEventDisplay.ts`) to render hover detail.

Matches:
- `src/lib/useMatchIndex.ts` — `useMatchIndex` (a light, cached row for every match, for filtering/grouping/counting), `usePlayerMatchIndex` (lazy player→matches index), `useMatchDetails(ids)` (card data for just those ids). Pure helpers in `src/lib/matchIndex.ts` (`filterIndex`, `groupByDay`, `monthCounts`, `dayCounts`, `upcoming`, `headToHead`); loader `loadMatchDetails` in `src/lib/matchDetails.ts`
- `src/lib/urlParams.ts` — `replaceParams`: write query params via `history.replaceState` (no route refetch)
- `src/lib/matches.ts` — `filterMatchesByEventAndType`, `getEventsFromMatches`, `ALL_MATCH_FILTER`
- `src/lib/matchAssembly.ts` — `assembleMatchesWithTeamsAndSets`, `buildPreMatchRatingLookup`, `groupByMatchId`

Events:
- `src/lib/useEventStats.ts` — per-event match/player counts and the rosters for standings, from the cached match indexes. Pure helpers in `src/lib/eventStats.ts` (`summarizeEvents`, `eventStandings`, `buildMatchRosters`); display helpers in `src/app/events/eventDisplay.ts` (`displayStatus` derives status from dates — use it instead of raw `events.status`)
- `src/lib/useEventMap.ts` — shared event id→label lookup (cached in memory, avoid duplicate fetches)

Courts:
- `src/lib/courts/data.ts` — server loaders (`getCourtsData`, `getVenue`, `getVenueLeaguePlayers`), cached with tag `courts`; league stats come from `get_venue_league_stats`
- `src/lib/courts/inputs.ts` — shared venue/court validation, Maps-link coordinate parser, partial dates; `community.ts` (photo limits + types), `photos.ts` (`photoUrl`), `revalidate.ts` (`revalidateCourts` after any write)
- `src/lib/courts/explore.ts` — list filter/sort/labels; `src/lib/courts/usePlayerVenueRecords.ts` — the signed-in member's W–L per venue; `src/lib/courts/useClubIndex.ts` — club names, site→club map and league club count, cached (for the passport off `/courts`)

Admin:
- `src/components/admin/steps.tsx` — the admin checklist: `StepNav` (categories as a submenu marked done / to fill / optional), `StepPanel`, `StepActions` (Save & next), `useStep`/`nextStep`. Every record editor uses it: ask the minimum to create, then fill one category at a time
- `src/components/admin/FocusPicker.tsx` — tap/drag a photo's focal point with crop previews (object-position %); `src/lib/shrinkPhoto.ts` resizes (optionally square-crops) uploads in the browser
- `src/components/admin/useAdminLookups.ts` — `useAdminEvents` (+ `invalidateAdminEvents`), `useEventOptions`, `useVenueNames`, `usePlayerOptions`
- `src/components/admin/matches/matchForm.ts` — pure score parsing, rating preview and new-match defaults
- Peer assessments: `src/lib/assessment/` (`resolve.ts` approval rules, `survey.ts` comparisons, `suggest.ts` suggested raters), `src/components/assessment/` (`SurveyModal`, `SurveyTrail`), admin UI `src/components/admin/requests/AssessmentSheet.tsx`; server helpers in `src/app/api/assessments/_lib/`
- After admin writes call `invalidateMatchCaches` (`useMatchIndex.ts`) / `invalidatePlayerCards` so lists refresh

## Coding Principles

**Scope** — keep changes minimal and focused. No unrelated refactors, no speculative abstractions.

**Safety** — always null-safe with Supabase data (`data?.field ?? null`). After edits, verify there are no TypeScript errors.

**Supabase clients** — never call `createClient` outside `src/lib/supabase.ts` (browser) and `src/app/api/_lib/supabase.ts` (server: `getServerAnonClient`, `getServerUserClient`, `getServerServiceClient`).

**Admin routes** — always use `getAuthorizedAdminClient` from `src/app/api/admin/_lib/auth.ts` for admin endpoints.

**Email notifications** — always `await` and chain `.catch()`. Never fire-and-forget. Pattern:
```ts
await notifyXxx(...).catch((err) => console.error("[email] ...", err));
```
Always include the person's name in the subject line (e.g. `"New Player Claim: ${name}"`) to prevent Gmail threading separate notifications.

**Email layout** — build every email with `emailLayout` + `memberFooter` (players) or `adminFooter` (admins) from `src/lib/email/layout.ts`, and pass every user-typed value through `esc()`. Don't hand-write the HTML shell, button or footer.

**Email rate limit** — Resend enforces 2 requests/second. The `sendEmail` helper in `src/lib/email/send.ts` enforces a 1.5s minimum gap between sends using module-level state. Do **not** add per-notification delays — they live in `sendEmail` only. Never send emails in parallel (`Promise.all`) from within a single request.

Every transactional email sent to players must:
1. **Anti-threading subject** — include a unique detail in the subject (player name, match date, opponent names, or similar) so Gmail/Outlook never collapses separate notifications into the same thread.
2. **Unsubscribe footer** — always render a subtle, low-contrast one-liner at the bottom of the email body: `You're receiving this because you're a Padel League PH member. <a href="...">Unsubscribe</a>` linking to the player's unsubscribe URL (token-based, no auth required).
3. **Respect preferences** — before sending, check the player's notification preferences (stored in `player_notification_preferences` or equivalent). Skip the send if the player has opted out of that notification category.

**Edit Profile — notification preferences** — the `EditProfileModal` must include a section for email notification preferences (e.g. match results, rating updates, event reminders). Persist preference changes to the DB and read them back on open. New players default to all notifications enabled.

**URL state** — filter state lives in query params (`?event=X&type=Y`). Use `searchParams.toString()` as the single source of truth. Don't set eager defaults that overwrite explicit URL params on load. When linking to another player on `/players`, preserve existing params and only replace `playerId`.

## UI Principles

**Dark mode only** — no conditional `dark:` classes, no `bg-white` or `text-black`. All UI assumes a dark background. Use slate/zinc/neutral grays, muted text, subtle borders.

**Responsive — all screens** — every UI feature must work on mobile (375px+) and desktop. Always use responsive Tailwind breakpoints (`sm:`, `md:`) instead of fixed multi-column layouts. Multi-column grids must collapse: use `flex flex-col sm:grid` or `grid-cols-1 sm:grid-cols-2` patterns so content stacks on mobile. Content extends edge-to-edge with `px-4`. No horizontal scroll. Sticky/fixed elements must account for safe-area insets (`safe-area-inset-*`) on iOS. Calendar falls back to an agenda list; cards stack vertically.

**No layout jumps** — use loading overlays on mounted containers, not unmounting.

**Subtle affordances** — hover/focus styles only. No loud badges unless explicitly requested. Keyboard-visible focus rings.

**Cursor affordances** — every interactive element must signal clickability. `<button>` elements get `cursor: pointer` globally via CSS. For non-button clickable elements (`div`, `span`, etc. with `onClick`), always add `cursor-pointer`. For modal backdrops that close on click, always add `cursor-pointer`. For disabled buttons, always add `cursor-not-allowed` (use `disabled:cursor-not-allowed` on the button itself).

## Commands

```bash
npm run dev      # Start local dev server (http://localhost:3000)
npm run build    # Production build
npm run lint     # ESLint
```

## Next.js Note

This repo uses Next.js 16. Before introducing any framework-level changes, consult `node_modules/next/dist/docs/` and check for deprecations. APIs, conventions, and file structure may differ from older Next.js versions.
