# Tier Ladder — design reference

Status (as of 2026-10-04): schema, match logging, the star-progression sync, the weekly roulette, the full cycle lifecycle (**close** *and* **start**), the self-serve **auto-queue** (Cycle 2) and the **Duo Ladder** are all built. Still deferred: `challenge` matches.

## The mechanic

An individual ("solo") tier ladder — Bronze, Silver, Gold, etc. Every match is still played as doubles, but ladder progression tracks each player independently, not the pairing.

- Everyone starts in a tier based on their current ELO.
- Each tier has two stars. Win a match → gain a star. Lose → drop a star.
- At 2 stars, a win promotes you to the next tier, landing at 0 stars there.
- **Promotion cushion**: your first loss right after a promotion doesn't count against you.
- **Own-tier matches**: play anyone in your tier; both winners gain a star, both losers drop one (symmetric, same as the existing rating system treats all 4 players by team result).
- **Challenge matches**: challenge someone one tier above. Lopsided on purpose — only the challenger's stars move (win = +1, lose = -1). The higher-ranked defender's standing never changes, win or lose. Prevents strong players from farming easy stars off people below them, and removes any incentive to dodge a challenge.
- Two ways to get a match: self-arranged with anyone in your tier, or a weekly roulette that randomly assigns a match with a week to play it (roulette automation is future work).
- Everything runs in **cycles**. At the end of a cycle everyone is re-allocated from scratch: an admin sets a rating threshold per tier, every player is placed by their current ELO against those thresholds, and the climb starts again. (An earlier design had everyone *drop* a tier, floored by ELO. That was **superseded** when cycle start was built — pure threshold placement is simpler to explain and lets the thresholds themselves absorb a season's rating inflation. See *Cycle start*.)

**Duo Ladder** (added for Cycle 2): a second, separate ladder where fixed pairs climb together. See *Duo ladder* below. The solo ladder's "can't partner with the same person until every 3rd match" rule is still enforced manually, outside the codebase.

## Why this shape

- Ladder progression is modeled as an **append-only ledger** (`ladder_standing_events`), exactly mirroring the existing `player_rating_events` pattern documented in `CLAUDE.md`: history is the source of truth, current state = latest row per player per cycle (ordered by `occurred_at desc, created_at desc`). This is a direct fit because "each player's history" *is* the ledger, and it's already the established convention in this codebase — see `src/lib/usePlayerRatingEvents.ts`, `src/lib/ratingLedger.ts`.
- Ladder matches are still real doubles matches — `matches`/`match_teams`/`match_sets` remain the single source of truth for what was played and are **never modified**. A satellite table (`ladder_matches`) hangs off `matches.match_id` to record ladder-specific context, mirroring how this codebase already does match-adjacent context via satellite tables (`match_player_ratings`, `payments_paymongo`) instead of growing the core `matches` row.

## Tables

### `ladder_tiers` — the ladder definition (global, not per-cycle)
| column | type | notes |
|---|---|---|
| id | bigint identity PK | |
| name | text unique | e.g. "Bronze" |
| rank | integer unique, `> 0` | 1 = lowest tier |
| elo_floor | numeric, `>= 0`, default 0 | the **default** floor, used by any cycle with no `ladder_cycle_tiers` snapshot |
| created_at / updated_at | timestamptz | |

Seeded with **placeholder** rows, replaced by the real 0/1.5/3/4.5/6 scale in `20260718000005`.

This table holds tier **identity** (`id`/`name`/`rank`) — that is what `ladder_standing_events` and `ladder_cycle_results` reference. Since cycle start (below) lets an admin set floors per cycle, `elo_floor` here is only a fallback; the live floors come from `ladder_cycle_tiers`. Tier icons are filename-bound (`public/ladder/<name>.png`), so renaming a tier needs new art.

### `ladder_cycles` — one row per ladder season
| column | type | notes |
|---|---|---|
| id | bigint identity PK | |
| label | text | |
| status | text, `upcoming\|active\|completed`, default `upcoming` | |
| starts_at / ends_at | timestamptz | `CHECK (ends_at > starts_at)` when both set |
| created_at / updated_at | timestamptz | |

Partial unique index enforces at most one `active` cycle at a time:
```sql
CREATE UNIQUE INDEX ladder_cycles_uniq_active ON public.ladder_cycles ((status)) WHERE status = 'active';
```

### `ladder_matches` — satellite table marking a match as ladder-relevant
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| match_id | bigint, unique, FK → `matches.match_id` | existence of a row = this match counts toward the ladder |
| cycle_id | bigint, FK → `ladder_cycles.id` | |
| match_kind | text, `own_tier\|challenge` | |
| challenger_player_id | bigint, FK → `players.player_id`, nullable | set only when `match_kind='challenge'`; identifies whose stars are at stake |
| created_at / updated_at | timestamptz | |

`CHECK`: `challenger_player_id` is set iff `match_kind='challenge'`. Index on `cycle_id`.

Note: that `challenger_player_id` is actually one of the 4 players seated in `match_teams` for the match is an **app-layer invariant** (validated at the API layer like other cross-table match constraints in this codebase), not enforceable via a table CHECK.

`matches.type`: proposal is to reuse the existing `'duel'` value (already in the `type` CHECK, currently unused anywhere in the app) for ladder matches rather than widening the CHECK — not yet confirmed.

### `ladder_cycle_tiers` — the thresholds a cycle runs under (added 2026-10-01)

| column | type | notes |
|---|---|---|
| cycle_id | bigint, FK → `ladder_cycles.id` `ON DELETE CASCADE` | PK is `(cycle_id, tier_id)` |
| tier_id | bigint, FK → `ladder_tiers.id` | |
| elo_floor | numeric, `>= 0` | the floor this cycle placed players by |
| created_at | timestamptz | |

Written once by `startLadderCycle`; read by `fetchTiersForCycle` (`src/lib/ladder/ladderCycleTiers.ts`),
which overlays these floors onto the `ladder_tiers` rows. A cycle with no snapshot falls back to
`ladder_tiers.elo_floor` — that is how Cycle 1 behaved before the migration backfilled it, and it is
also the deliberate degradation if the table is missing entirely (migrations here are applied by
hand, so the code can reach production first; `/ladder` must not go down for that window).

**Why a snapshot and not just editing `ladder_tiers`.** Same reason `ladder_cycle_results`
denormalizes `tier_name`/`tier_rank`: the global rows have already been deleted and reseeded once,
and without a per-cycle record there is no way to say what cutoffs a past cycle actually ran under.
Only floors are per-cycle — the tier set itself stays global.

Only `placeByRating` ever consumes `elo_floor`, so only its callers need cycle-scoped tiers
(`ensureLadderPlacement`, `startLadderCycle`, and `/ladder`'s display). `ladderStandingSync`,
`ladderCycleClose`, `ladderRoulette` and `useCurrentLadderStanding` use id/name/rank only and keep
selecting `ladder_tiers` directly.

### `ladder_standing_events` — the ledger (source of truth for standings + history)
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| cycle_id | bigint, FK → `ladder_cycles.id` | |
| player_id | bigint, FK → `players.player_id` | |
| event_type | text, no CHECK | `cycle_start \| match_win \| match_loss \| promotion \| cycle_reset \| future...` — deliberately open, mirrors `player_rating_events` so unknown types stay safe to add. Progression UIs must handle unknown `event_type` gracefully (same rule as `describeRatingEvent`). |
| tier_before_id | bigint, FK → `ladder_tiers.id`, nullable | null for a player's first row in a cycle |
| tier_after_id | bigint, FK → `ladder_tiers.id` | |
| stars_before | smallint, `0..2`, nullable | |
| stars_after | smallint, `0..2` | |
| cushion_available | boolean, default false | carried forward each row — reading the latest row alone tells you if the promotion-loss cushion is still unused |
| source_type | text | `match \| cycle_seed \| cycle_reset` |
| source_id | text | `matches.match_id` (as text) when `source_type='match'` |
| occurred_at | timestamptz | |
| metadata | jsonb | e.g. `{"cushion_consumed": true}` |
| created_at | timestamptz | |

Rules:
- Current standing for player+cycle = latest row ordered by `(occurred_at desc, created_at desc)` — same trick `fetchLatestRatingsByPlayerIds` uses for ratings.
- A win crossing 2 stars is **one row** with `event_type='promotion'` (not a separate win + promotion pair), so "latest row = current state" stays true.
- A cushion-consuming loss is `event_type='match_loss'` with `metadata.cushion_consumed=true` and `cushion_available` flipped to `false` on that same row.
- `cycle_reset`/new-cycle `cycle_start` rows read the player's live ELO from `player_rating_events` (cross-ledger read) to compute the floor tier.

Indices:
```sql
CREATE INDEX idx_lse_cycle_player_occurred ON public.ladder_standing_events (cycle_id, player_id, occurred_at DESC NULLS LAST, created_at DESC);
CREATE INDEX idx_lse_source ON public.ladder_standing_events (source_type, source_id) WHERE source_id IS NOT NULL;
CREATE UNIQUE INDEX uniq_lse_match ON public.ladder_standing_events (player_id, source_id) WHERE source_type = 'match';
CREATE UNIQUE INDEX uniq_lse_cycle_start ON public.ladder_standing_events (player_id, cycle_id) WHERE event_type = 'cycle_start';
```

### `ladder_cycle_results` — the frozen end-of-cycle record (added 2026-09-30)

Written once by the admin cycle-close action; the permanent source for the tier/star badges on
`/ladder?view=results`.

| column | type | notes |
|---|---|---|
| id | uuid PK | |
| cycle_id | bigint, FK → `ladder_cycles.id` | `UNIQUE (cycle_id, player_id)` |
| player_id | bigint, FK → `players.player_id` | |
| tier_id | bigint, FK → `ladder_tiers.id` | |
| tier_name / tier_rank | text / integer | **denormalized on purpose** — see below |
| stars | smallint, `0..2` | |
| matches_played / wins / losses | integer | completed ladder matches in the cycle |
| overall_rank / tier_position | integer, nullable | NULL unless `badge_eligible` |
| badge_eligible | boolean | `matches_played >= 3` |
| final_rating | numeric, nullable | rating at close, for the record |
| created_at | timestamptz | |

`CHECK`: ranks are set iff `badge_eligible`. Indices on `(cycle_id, overall_rank)` and `(player_id)`.

**Why a table and not a view over the ledger.** The ledger is per-cycle, so a closed cycle's final
standings *are* still readable from it — but `ladder_tiers` is global and mutable and has already
been deleted and reseeded once (`20260718000005` replaced a 0/1000/1200/1400 scale with 0/1.5/3/4.5/6
and added Diamond). A view would silently rewrite past cycles the next time thresholds move, which
defeats the purpose of a permanent badge; hence the denormalized `tier_name`/`tier_rank`. Ranks are
also sort-dependent (they need a full-cycle win tally plus a surname tiebreak), and the 3-match
threshold is a point-in-time judgment worth storing rather than recomputing. This also keeps the
"no SQL view" convention noted under *Read path*.

**Ranks cover badge-eligible players only.** `20260808000000_backfill_ladder_placement_all_players.sql`
placed every rated player into the cycle, so most rows are people who never played — at Cycle 1's
close that was 93 of 153 placed players, against 42 eligible. Ranking everyone would let an idle
seeded player outrank someone who actually played. Ineligible players are still recorded (null ranks,
`badge_eligible = false`) so the threshold stays revisitable.

Ordering is tier rank desc → stars desc → wins desc → surname, extending the in-tier sort `/ladder`
already displayed (`src/lib/ladderData.ts`) so recorded ranks match what players saw. The surname
tiebreak (`getLastNameKey`, now in `src/lib/utils.ts` and shared by both) makes ranks unique 1..N.

## Cycle close

`closeLadderCycle` in `src/lib/ladder/ladderCycleClose.ts`, behind
`POST /api/admin/ladder/cycles/[cycleId]/close` and the admin **Ladder → Cycles** tab. This is the
only writer of `ladder_cycles.status` anywhere.

- Snapshots `ladder_cycle_results` for the cycle, then sets `status='completed'` and `ends_at`.
- `dryRun` computes and returns the snapshot without writing, so an admin reviews the eligibility
  list before committing. `recompute` rebuilds an already-completed cycle's snapshot — needed
  because a post-close score revision re-syncs `ladder_standing_events`. Delete-then-insert keeps
  it idempotent.
- Match tallies come from the same single ledger query the `/ladder` page runs; `uniq_lse_match`
  guarantees one row per player per match, so the counts are exact.
- **Closing leaves no active cycle**, so the roulette and ladder-match creation error until the
  next cycle exists (both hard-require `status='active'`). Intended, and stated in the confirm step
  — the **Start a new cycle** panel directly below it is now the way out.
- Invalidates the `ladder-page-data` cache tag so `/ladder` updates immediately. Note Next 16
  deprecated single-argument `revalidateTag`, and `updateTag` is Server-Action-only, so the route
  passes `{ expire: 0 }`.

## Cycle start

`startLadderCycle` in `src/lib/ladder/ladderCycleStart.ts`, behind
`POST /api/admin/ladder/cycles/start` and the **Start a new cycle** panel in the admin
**Ladder → Cycles** tab (`src/components/admin/LadderStartCyclePanel.tsx`). This is what closes the
lifecycle loop — before it, closing a cycle left the ladder dead until someone hand-inserted the
next `ladder_cycles` row in SQL.

- The admin enters a **rating floor per tier**; thresholds are worked out outside the app. Guards:
  one value per tier, strictly increasing with `rank`, and the lowest tier must be `0` so no rating
  falls off the bottom.
- **Allocation is pure threshold placement.** Every player with a resolvable rating is bucketed by
  `placeByRating` against the new floors. Last cycle's tier is not carried over and nobody is
  force-dropped — the previous standing is loaded for the preview's before → after only.
- Player set matches `20260808000000_backfill_ladder_placement_all_players.sql`: everyone rated,
  regardless of `is_ladder_opt_in` (placement is not enrollment). Unrated players are skipped with a
  warning and get placed later by `ensureLadderPlacement` on their first match or opt-in.
- `dryRun` returns the whole allocation — per-tier distribution and each player's move — without
  writing, so the admin reviews it before committing.
- **Requires no active cycle.** Closing is separately irreversible, so the two are deliberately not
  bundled; the panel says so and points at the Close action.
- **Write order is load-bearing.** The cycle is inserted as `upcoming`, then the
  `ladder_cycle_tiers` snapshot, then the placement rows (chunks of 500), and the flip to `active`
  is **last** — that is the step that arms `ladder_cycles_uniq_active` and makes the cycle visible
  to the roulette, match creation and `/ladder`. A failure partway leaves an inert `upcoming` row,
  not a half-placed live cycle. This is why `fetchActiveCycle` now falls back only to the latest
  **completed** cycle, never to `upcoming`.
- Placement rows are `event_type='cycle_start'` with `source_type='cycle_reset'` —
  **not** `event_type='cycle_reset'`. Keeping `cycle_start` preserves the `uniq_lse_cycle_start`
  partial unique index as a duplicate guard and reuses the label `describeLadderEvent` already
  renders; `source_type` carries the "this came from a reset, not a mid-cycle seed" fact.
  `metadata` records `seed_rating`, `previous_cycle_id`, `previous_tier_id`, `previous_stars`.
- Invalidates the `ladder-page-data` cache tag, same `{ expire: 0 }` form as the close route.

### Star bands

Stars are no longer a hardcoded 0.5 from the tier floor. `placeByRating` splits each tier into
**equal thirds** (0★ / 1★ / 2★) derived from the tier's own width — next floor minus this floor,
with the open-ended top tier borrowing the width of the tier below it. Admin-entered thresholds of
any width therefore still divide cleanly.

With the 1.5-wide tiers the ladder has run on since `20260718000005`, thirds are 0.5 — **identical**
to the old formula, so the change shifted no existing placement. `src/__tests__/lib/ladderPlacement.test.ts`
pins that parity across the whole rating range. The divide carries an epsilon (`1e-9`) because both
the band and the offset are floating-point subtractions of admin-entered decimals: a rating sitting
exactly on a band edge otherwise lands a hair under it (3.4 against a 3.0–3.6 tier divides to
1.9999999999999991 and floors to 1★ instead of 2★).

## Auto-queue (Cycle 2)

Self-serve matchmaking that sits alongside the roulette. A player clicks **Join the queue** on
`/ladder`; when 4 players are waiting in the same tier they're matched into an `assigned` ladder
match with a **10-day play-by deadline** (`QUEUE_PLAY_WINDOW_DAYS` in
`src/lib/ladder/ladderQueueShared.ts`).

**Schema** (`20261004000000..2`):
- `ladder_queue_entries`: one row per queue *ticket*. Its `status` is `waiting`, `matched`, `withdrawn` or `removed`. `queued_at` sets the queue order. `uniq_lqe_one_waiting` allows one waiting ticket per player.
- `ladder_matches` gains:
  - `source='queue'`
  - `play_by_at`
  - `cancel_reason` (`backout | deadline_expired | admin_cancelled`), `cancelled_at` and `cancelled_by_player_id`
- Two service-role-only functions handle the writes that must be atomic:
  - `ladder_queue_create_match` locks the 4 tickets, re-checks they're still waiting, and creates the match, teams, `ladder_matches` row and the `matched` flip. It returns NULL when another caller already took those tickets.
  - `ladder_queue_cancel_match` cancels the match and requeues.

**Ticket lifecycle.** A ticket's job ends at `matched`. From then on the match owns the outcome, and entries never record whether it was played or cancelled. When a queue match is cancelled, each player who wasn't at fault gets a **new** `waiting` ticket that copies the old `queued_at`, which is what "keeps their place" means, and points back via `requeued_from_entry_id`. Tickets are never flipped back to `waiting`.

| Cancel path | Who is requeued | Strike |
|---|---|---|
| Player backs out (`/api/ladder/queue/matches/[id]/backout`) | the other 3 | yes, the backer-out |
| Admin expires an overdue match (Queue tab → **Expire**, only once `play_by_at` has passed) | **nobody**; all 4 rejoin by hand | no; the admin docks stars for whoever was at fault |
| Admin sets status `cancelled` in Update Match | all 4 | no |

**One at a time.** A player can't join the queue while holding any open (`assigned`/`scheduled`) ladder match from any source. That check lives in `joinLadderQueue`, because it spans tables.

**Team split** reuses `buildRouletteGroups`, so partner-repeat avoidance and rating balance match the roulette's.

**Strikes are derived, not stored.** A strike is a `ladder_matches` row with `cancel_reason='backout'` (`fetchBackoutCounts`). Nothing acts on strikes automatically. Admins penalize case by case. Admins can correct the count by hand: `ladder_strike_adjustments` (`20261013000000`) is an append-only table of ±1 rows (`player_id` or `duo_id`, `reason`, `admin_user_id`), and `fetchBackoutCounts` / `fetchDuoBackoutCounts` fold it in via `addStrikeAdjustments` (`src/lib/ladder/ladderStrikes.ts`), floored at 0. Removing a strike from someone at 0 is refused. A missing table means no adjustments.

**Admin acting on a player's behalf** (for members who can't use `/ladder` themselves), all in the admin Queue / Duos tabs:
- Queue: `POST /api/admin/ladder/queue/add` `{playerId, autoRequeue?}` and `/duo-queue/add` `{duoId}` call the same `joinLadderQueue` / `joinDuoQueue` as self-serve (duo with `playerId: null`, so `queued_by_player_id` is NULL). `autoRequeue: true` turns the player's auto-requeue on first.
- Auto-requeue: `POST /api/admin/ladder/queue/auto-requeue` `{playerId, enabled}` mirrors the self-serve toggle (turning it on also queues an idle player). The Queue tab has an "auto" toggle on each waiting row and an **Auto-requeue** section listing everyone with it on (waiting / in a match / not queued).
- Back out: `POST /api/admin/ladder/queue/matches/[id]/backout` and `/duo-queue/matches/[id]/backout` `{playerId}` are a real `backout` cancel: the strike lands on that player (or that member's duo) and the others are requeued.
- Strikes: `POST /api/admin/ladder/strikes/adjust` `{playerId | duoId, delta, reason}`.

**Admin star adjustment** (`applyAdminStarAdjustment`, admin **Ladder → Queue** tab):
- Each adjustment is its own `ladder_standing_events` row: `event_type='admin_adjustment'`, `source_type='admin'`, with `metadata.{delta, reason, admin_user_id}`.
- +1 behaves exactly like a win.
- −1 behaves exactly like a loss, cushion included: a penalty at 0★ spends an unused cushion before it demotes. Penalties never skip the cushion.
- The revise route refuses to revise a match if a non-match ladder event (such as an adjustment) was recorded after it for any of its players. Otherwise the re-sync would overwrite the adjustment.

**Tier moves while waiting.** `syncLadderStandingsForMatch` and admin adjustments call `syncWaitingEntriesToStanding`. It moves a waiting ticket to the player's new tier, keeping `queued_at`, and runs matchmaking there.

**Admin email.** Every queue-formed match (solo and duo) also emails `ADMIN_NOTIFICATION_EMAIL` (`notifyAdminLadderQueueMatchAssigned`, sent from `sendLadderMatchAssignedEmails` / `sendDuoMatchAssignedEmails` when `source='queue'`).

**`/ladder` cache.** `/ladder` data is cached under `LADDER_PAGE_CACHE_TAG` (120s). `revalidateLadderPage()` (`src/lib/ladderData.ts`) expires it whenever queue matchmaking creates a match, a queue match is cancelled, and after every admin match create / update / revise / delete / teams write, so assigned matches show on the strip immediately.

**Nothing expires automatically.** There is no cron. The admin Queue tab marks matches past `play_by_at` as **Overdue**; **Expire** calls `expireQueueMatch`, which cancels the match as `deadline_expired`, requeues nobody, and emails all 4 (`ladder_queue_updates`).

**Backing out** shows a warning that it is subject to penalties, in the confirm modal and in the match-assigned email.

**Cycle close** marks all waiting tickets `removed` / `cycle_closed`. Requeues skip inactive cycles.

The queue is independent of `players.is_ladder_opt_in`, which remains the roulette-draw flag.

### Auto-requeue (solo only)

`players.ladder_auto_requeue` (`20261015000000`) is a per-player preference toggled from the `/ladder` queue panel (`POST /api/ladder/queue/auto-requeue`). It persists across cycles.
- **When it fires:** the admin Update Match route calls `requeueAfterMatch` after a solo ladder match in the active cycle goes from `assigned`/`scheduled` to `completed` or `forfeit`. It runs after the standings sync, so a promoted or demoted player is queued in their new tier. Re-saving a finished match and `revise` never requeue anyone.
- **Back of the line:** each opted-in player gets a fresh ticket through `joinLadderQueue` (`queued_at = now`). Its guards make a repeat call a no-op.
- **Turning it on while idle** also joins the queue straight away.
- **Turned on/off by an admin** too (Queue tab), on the player's behalf.
- **Turned off by:** the player; leaving the queue; backing out (the backer-out only); an admin **Expire** (all 4). An admin removing someone from the queue leaves it alone.
- **Reminders:** the panel copy in every state, the match-assigned email (`autoRequeuePlayerIds`), and an "auto" marker in the admin Queue tab.
- Duo ladder: not covered yet.

## Duo ladder

A second ladder running in the **same cycles** as the solo one. Two players form a fixed **duo**, queue together, and the duo has its own tier + stars. Same tiers, same 2-star / cushion / promotion rules (`computeNextLadderStanding` is reused unchanged).

**Decisions**
- Duo matches move **only the duo's** standing — never either player's solo stars. ELO ratings update normally for every match.
- Duos form by **invite → accept** (or an admin creates one directly). A player can be in **many duos**, but only **one** of their duos may be waiting in the duo queue or holding an open duo match at a time.
- A duo is placed by the **average** of its two players' current ratings (`player_rating_events` ledger) against **duo-specific floors** set per cycle (`ladder_cycle_duo_tiers`, entered in the Start-a-cycle panel next to the solo floors).
- A player may hold a solo ladder match and a duo match at the same time — separate ladders.

**Why separate tables.** About ten solo read paths (`findOpenLadderMatch`, the roulette history, `fetchPendingLadderMatches`, `fetchBackoutCounts`, the revise guard, `ladder_queue_cancel_match`, …) assume every `ladder_matches` / `ladder_standing_events` row is solo, and none filter. A mode column would have needed a filter in each, and every miss is a silent bug. Separate `ladder_duo_*` tables keep solo correct untouched, and a missing duo table simply means "duo ladder off". Only `ladder_tiers` and `ladder_cycles` are shared.

**Schema** (`20261005000000..3`)
| table | mirrors | notes |
|---|---|---|
| `ladder_duos` | — | One row per unordered pair **forever** (`player_low_id < player_high_id`, UNIQUE). Status `pending → active → dissolved` (or `declined` / `withdrawn` / `expired`). An unanswered invite **expires after 7 days** (`DUO_INVITE_EXPIRY_DAYS`); expiry is lazy — `expireStaleDuoInvites` flips stale rows at the start of invite / accept / decline / withdraw and the player and admin duo reads, no cron (`20261005000004`). Re-inviting a pair revives its row, so dissolve-and-reform can't reset standing or re-arm the cushion mid-cycle. RLS only exposes `active`/`dissolved`. |
| `ladder_cycle_duo_tiers` | `ladder_cycle_tiers` | Duo floors per cycle. Backfilled from the solo snapshot for a cycle already active when the migration lands. |
| `ladder_duo_standing_events` | `ladder_standing_events` | The duo ledger, keyed by `duo_id`. Same unique guards (`uniq_ldse_match`, `uniq_ldse_cycle_start`). |
| `ladder_duo_matches` | `ladder_matches` | `team1_duo_id` / `team2_duo_id`, `tier_id` (for display), `source manual\|queue`, play-by + cancel fields, `cancelled_by_duo_id` (a backout row = one strike against that **duo**). A trigger makes a match solo **or** duo, never both. |
| `ladder_duo_queue_entries` | `ladder_queue_entries` | One ticket per duo; `UNIQUE(duo_id) WHERE waiting`. |
| `ladder_duo_cycle_results` | `ladder_cycle_results` | Frozen per-duo snapshot, players + duo name denormalized so it survives a dissolve/rename. |

**SQL functions** (service-role only): `ladder_duo_queue_join` (per-player advisory locks, enforces "one of my duos at a time" across duo rows and raises `duo_queue:<code>`), `ladder_duo_queue_create_match` (2 tickets → match; teams come from the duos), `ladder_duo_queue_cancel_match` (backout requeues only the **other** duo; admin cancel requeues both; `deadline_expired` requeues nobody).

**Code**
- Formation: `src/lib/ladder/ladderDuos.ts` (invite / accept / decline / withdraw / rename / dissolve / `adminCreateDuo`). An admin-created duo emails both players (`notifyDuoCreatedByAdmin`); re-submitting an already-active pair sends nothing. Dissolve is blocked while the duo holds an open match; an admin `force` dissolve cancels an open *queue* match (opponent requeued). Ledger and results are never deleted.
- Placement: `ladderDuoPlacement.ts` (`placeDuoByRatings`, `ensureDuoPlacement`, `fetchLatestDuoStandings`).
- Sync: `ladderDuoStandingSync.ts`. `syncLadderStandingsForMatch` hands off to it when a match has no solo `ladder_matches` row, so the update/revise routes didn't change. It checks team N still seats duo N before writing the 2 rows. Events come back expanded per player so the result email shows "Duo Ladder Progress".
- Queue: `ladderDuoQueue.ts` (`pickDuoOpponent` avoids an immediate rematch when another duo is waiting). `cancelQueueMatchIfOpen` hands off to the duo version.
- Cycle: `ladderDuoCycle.ts`; `startLadderCycle` takes `duoThresholds`, `closeLadderCycle` writes `ladder_duo_cycle_results` before the status flip. Ranking shares `assignCycleRanks` with solo.
- Read path: `src/lib/ladderDuoData.ts` (same `ladder-page-data` cache tag) → `/ladder?mode=duo` (`LadderDuoView`, `LadderDuoPanel`). Dashboard: `DuoInvitePrompt`.
- Admin: **Ladder → Duos** tab (duo queue, overdue expiry, strikes, ±1★, rename, dissolve, create), duo floors in Start-a-cycle, duo results in the close preview, and a Not ladder / Solo / Duo selector in Schedule Match (`ladderMode`, `createMissingDuos`).
- Guards in admin match routes: revise (duo adjustment after the match → 409), delete (clears duo ledger rows), teams (409 if a duo match's teams change).
- Emails: notif type `ladder_duo_updates` (invite / accepted / declined / dissolved); match-assigned and queue-update emails have a duo mode.

**Forfeits** move no ladder stars in either ladder (unchanged).

## Deliberately deferred

- **The `matches`/`ladder_matches` → `ladder_standing_events` sync trigger** — belongs with match-logging work. Would mirror `sync_pre_match_event`/`trg_sync_match_player_ratings` in `supabase/migrations/20260617000002_player_rating_events_sync.sql`, but is meaningfully harder: rating sync mirrors an already-fully-computed `match_player_ratings` row, while ladder star progression is **stateful** — each match's outcome depends on the player's current tier/stars/cushion, which depends on all prior chronological events for that player. Needs real design attention when built, not solved yet.

## Read path (once schema lands)

No SQL view — this codebase has no view precedent and already solved "latest row per key" client-side in `src/lib/ratingLedger.ts`. Follow the same shape:
- `fetchCurrentLadderStandings(client, cycleId)` — selects `ladder_standing_events` for the cycle ordered by `(occurred_at desc, created_at desc)`, reduces to first-seen-per-`player_id` in JS, joined against `players`/`ladder_tiers` for display — mirrors `fetchLatestRatingsByPlayerIds`.
- `useLadderStandingEvents(playerId)` — parallel to `usePlayerRatingEvents`, for per-player history; pair with a `describeLadderEvent` helper (parallel to `describeRatingEvent`).
- Match-level history (which match, opponents, score) comes from joining `ladder_standing_events.source_id` → `matches.match_id` (optionally via `ladder_matches` for ladder context) → `match_teams`/`match_sets` via the existing `matchAssembly.ts` helpers.

## Migration files (planned)

1. `add_ladder_tiers.sql` — `CREATE TABLE ladder_tiers` + placeholder seed rows.
2. `add_ladder_cycles.sql` — `CREATE TABLE ladder_cycles` + active-cycle partial unique index.
3. `add_ladder_matches.sql` — `CREATE TABLE ladder_matches` + CHECK + index.
4. `add_ladder_standing_events.sql` — `CREATE TABLE ladder_standing_events` + indices/unique guards.
5. `ladder_rls.sql` — RLS + public `SELECT` grants/policies on all four new tables, mirroring `supabase/migrations/20260617000003_player_rating_events_rls.sql`. `matches` is untouched — no RLS change needed there.

Full plan (with exact SQL) captured at `/Users/nigelrimando/.claude/plans/the-mechanics-it-s-a-composed-conway.md` as of this writing — that's a local, non-repo path, so this file is the durable copy.
