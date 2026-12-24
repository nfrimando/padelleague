# Ladder (retired 2026-12-24)

The tier ladder was retired in the admin revamp (`docs/REVAMP.md`, pages 8 and 13). Its code lives
here, **outside the build**: `tsconfig`, eslint and vitest all ignore `archive/`. The paths under
`archive/ladder/src/` mirror where each file used to live in `src/`.

Full design notes: [`docs/ladder.md`](docs/ladder.md).

## What it was

- **Solo ladder.** Each player climbs tiers (Bronze → Diamond) independently, even though every match
  is doubles. Each tier has 2 stars: a win gains one, a loss drops one, and at 2 stars a win
  promotes you. The first loss after a promotion is cushioned. Strikes penalised no-shows.
- **Duo ladder.** Fixed pairs ("duos") climb together on a separate ledger. It was used for the
  Padel League Duo Cup (34 matches, Oct–Dec 2026).
- **Cycles.** Seasons of the ladder. At cycle start, an admin set a rating floor per tier and
  everyone was placed by their current rating. At cycle close, final ranks were frozen.
- **Queue / roulette.** Players queued up (solo or duo), and the queue built matches automatically
  (status `assigned`), with a deadline to play them. Roulette, an earlier weekly random draw, was
  already disabled.
- **Standings ledger.** `ladder_standing_events` (and `ladder_duo_standing_events`) are append-only
  ledgers, the same model as `player_rating_events`. Current standing = latest row per player per cycle.
- **Hooks into matches.** The admin match routes recorded `ladder_matches` / `ladder_duo_matches`
  when a match was scheduled. On completion they synced standings, re-queued players and added a
  "Ladder progress" block to the result email. All of this was removed from `src/`.

## Tables (still in the DB, read-only history)

`ladder_tiers`, `ladder_cycles`, `ladder_cycle_tiers`, `ladder_cycle_duo_tiers`, `ladder_matches`,
`ladder_standing_events`, `ladder_cycle_results`, `ladder_strike_adjustments`,
`ladder_queue_entries`, `ladder_duos`, `ladder_duo_matches`, `ladder_duo_standing_events`,
`ladder_duo_cycle_results`, `ladder_duo_queue_entries`.

RPCs: `ladder_queue_create_match`, `ladder_queue_cancel_match`, `ladder_duo_queue_join`,
`ladder_duo_queue_create_match`, `ladder_duo_queue_cancel_match`, `ladder_duo_lock_members`,
`ladder_duo_members_busy`, `ladder_match_mode_exclusive`.

Also left in place: the `players.is_ladder_opt_in` column, the `ladder_*` notification-preference
types (so old unsubscribe links still resolve), and the tier icons in `public/ladder/*.png`, which
past result emails link to.

Nothing writes to these tables any more. A later contract migration can drop them. Export them
first if the history matters.

## Restoring

1. Move the files back to their `src/` paths. `git log --follow` on any file shows where it lived.
2. Restore `getLastNameKey` in `src/lib/utils.ts`; the ladder ranks use it as a tiebreak. It was
   removed because nothing else used it.
3. Re-add the hooks. See the git history of `src/app/api/admin/matches/*` (before the 2026-12-24
   admin revamp), `src/app/admin/page.tsx`, `src/app/dashboard/HeroSection.tsx`,
   `src/components/EditProfileModal.tsx` and `src/lib/email/notifications/matchCompleted.ts`.
4. Remove the `/ladder` redirect in `next.config.ts`.
