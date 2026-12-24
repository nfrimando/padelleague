# Predict and Tools (archived 2026-12-24, revivable)

`/predict` and `/tools` (Duel roulette, Find a game) were archived in the page-by-page revamp
(`docs/REVAMP.md`, pages 9 and 10). The user may bring them back, so they are kept whole, not
deleted. The code lives here, **outside the build**: `tsconfig`, eslint and vitest all ignore
`archive/`. The paths under `archive/predict-tools/src/` mirror where each file used to live in `src/`.
`next.config.ts` redirects `/predict`, `/tools` and `/tools/*` to `/dashboard` (307, temporary).

## What they were

- **Predict (`/predict`).** Members picked the winner of upcoming matches. Each pick was locked
  with its win probability (`pick_probability`) at the time. When the match was completed, a correct
  pick scored `100 × ((1−p)/p)` points (reward system `v1`, `src/lib/rewards/v1`), so backing
  the underdog paid more. It also had a predictor leaderboard (RPC `get_predictor_leaderboard`)
  and prediction counts per match. 946 predictions by the time it was archived; 12 people predicted
  in its last 90 days.
- **Duel roulette (`/tools/duel`).** Members who opted in (`players.is_duel_roulette_opt_in`)
  formed a pool. "Roll" put you on team 1 and picked three others so the match was close to
  50/50 by rating (`generateFairDuel`), plus a win-probability calculator and a weekly schedule
  alignment grid.
- **Find a game (`/tools/find`).** A heatmap of when members usually play, from everyone's
  Preferred schedule (`player_schedule_preferences`), filterable by a rating range (`?min=&max=`).

## What stayed in `src/` (and why)

- **Match-flow hooks:** `src/lib/predictions/{resolveMatchPredictions,voidMatchPredictions}.ts`,
  `src/lib/rewards/v1`, the `predictionVoided` email. The admin match routes still score, void or
  delete predictions when a past match is completed, revised, re-teamed, cancelled or deleted, so
  the history stays consistent.
- **Preferred schedule:** `EditScheduleModal`, `usePlayerSchedules`, `src/lib/scheduleGrid.ts`,
  `api/players/schedule-preferences`. Members still fill it in (user decision), so Find a game has
  fresh data if it comes back.
- `api/players/profile` still accepts `is_duel_roulette_opt_in` (harmless). The toggle is gone from
  Edit profile.

## Data (still in the DB)

`predictions`, `prediction_results`, `player_schedule_preferences`, `players.is_duel_roulette_opt_in`;
RPC `get_predictor_leaderboard`. Under the privacy lockdown, browsers can read
`predictions` without `email`, and players through `PUBLIC_PLAYER_COLUMNS` only. The archived hooks
already do that.

## How to revive

1. Move the files back to the same paths under `src/` (`git mv archive/predict-tools/src/<path> src/<path>`).
2. Remove the `/predict` and `/tools` redirects in `next.config.ts`.
3. Restore the entry points: the dashboard footer links (Predict, Duel roulette, Find a game; see git
   history of `src/app/dashboard/page.tsx`) or a nav entry, and the Duel opt-in toggle in
   `EditProfileModal` (`is_duel_roulette_opt_in`).
4. Run `npm run build` / lint / tests. Check the code against anything renamed in `src/` since the
   archive (imports of `@/lib/...`, `@/components/...`).
