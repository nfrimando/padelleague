# Prod schema baseline

Snapshot of the `public` schema in prod on **2026-12-24**, after the contract cleanup, privacy lockdown and ladder-preference cleanup. It's the reference for later migrations: compare against it to see what changed.

Regenerate read-only with `supabase db query --linked` from a scratch workdir (catalog queries on `pg_class`, `pg_attribute`, `pg_proc`, `pg_policies`, `information_schema.triggers`, plus `count(*)` per table). No row data is stored here.

## Row counts

| Table | Rows | RLS |
|---|---:|:-:|
| `admin_users` | 6 | on |
| `assessment_raters` | 319 | on |
| `assessments` | 88 | on |
| `courts` | 90 | on |
| `event_signup_pairs` | 27 | on |
| `events` | 17 | on |
| `match_player_ratings` | 3080 | on |
| `match_reports` | 0 | on |
| `match_sets` | 1797 | on |
| `match_teams` | 1806 | on |
| `matches` | 903 | on |
| `payments` | 44 | on |
| `player_claims` | 95 | on |
| `player_notification_preferences` | 100 | on |
| `player_rating_events` | 3260 | on |
| `player_schedule_preferences` | 1729 | on |
| `players` | 178 | on |
| `prediction_results` | 858 | on |
| `predictions` | 946 | on |
| `signups_events` | 100 | on |
| `signups_players` | 71 | on |
| `teams` | 40 | on |
| `venue_names` | 6 | on |
| `venue_photos` | 15 | on |
| `venue_revisions` | 8 | on |
| `venue_status_history` | 24 | on |
| `venue_submissions` | 0 | on |
| `venues` | 40 | on |

## Functions (RPCs)

- `courts_map_touch()`
- `get_claimable_players() [definer]`
- `get_latest_ratings(p_ids bigint[])`
- `get_my_player() [definer]`
- `get_player_cards()`
- `get_player_directory() [definer]`
- `get_player_summary(p_ids bigint[])`
- `get_pre_match_ratings(p_match_id bigint, p_player_ids bigint[])`
- `get_predictor_leaderboard() [definer]`
- `get_similar_players(p_player_id integer, p_window integer) [definer]`
- `get_venue_league_players(p_venue_id text)`
- `get_venue_league_stats()`
- `is_admin() [definer]`
- `is_member() [definer]`
- `matches_set_venue_id()`
- `moddatetime()`
- `my_player_ids() [definer]`
- `normalize_venue_label(p text)`
- `resolve_venue_id(p_label text)`
- `rls_auto_enable() [definer]`
- `search_league_players(q text) [definer]`
- `set_updated_at()`
- `sync_pre_match_event(p_player_id bigint, p_match_id bigint) [definer]`
- `trg_sync_initial_rating() [definer]`
- `trg_sync_match_player_ratings() [definer]`
- `venues_check_site_depth()`
- `venues_lock_id()`
- `venues_protect_homes()`

## Tables

### `admin_users`

`user_id` uuid not null, `created_at` timestamp with time zone not null, `email` text, `updated_at` timestamp with time zone not null, `revoked_at` timestamp with time zone

Triggers: trg_admin_users_set_updated_at

Policies:
- SELECT "users can read own admin row" (authenticated)

### `assessment_raters`

`id` bigint not null, `assessment_id` bigint not null, `rater_player_id` bigint not null, `rating` numeric, `notes` text, `survey_answers` jsonb, `invited` boolean not null, `added_by` uuid, `submitted_at` timestamp with time zone, `legacy_referrer_id` uuid, `legacy_respondent_id` bigint, `created_at` timestamp with time zone not null, `updated_at` timestamp with time zone not null

### `assessments`

`id` bigint not null, `kind` text not null, `application_id` uuid, `player_id` bigint, `status` text not null, `outcome` text, `rating_at_request` numeric, `requestor_notes` text, `computed_average` numeric, `resolved_rating` numeric, `admin_notes` text, `requested_at` timestamp with time zone not null, `resolved_at` timestamp with time zone, `resolved_by` uuid, `legacy_recalibration_id` bigint, `created_at` timestamp with time zone not null, `updated_at` timestamp with time zone not null

### `courts`

`court_id` text not null, `venue_id` text not null, `court_label` text, `surface_color` text, `color_basis` text, `cover` text, `glass` text, `status` text not null, `added_on` date, `added_precision` text, `removed_on` date, `removed_precision` text, `notes` text, `created_at` timestamp with time zone not null, `updated_at` timestamp with time zone not null, `imported_at` timestamp with time zone

Triggers: courts_touch

Policies:
- SELECT "Public read courts" (anon, authenticated)

### `event_signup_pairs`

`id` uuid not null, `event_id` bigint not null, `initiator_player_id` bigint not null, `invitee_player_id` bigint not null, `status` text not null, `invited_by_player_id` bigint, `responded_at` timestamp with time zone, `created_at` timestamp with time zone not null, `updated_at` timestamp with time zone not null

### `events`

`event_id` bigint not null, `name` text, `event_type` text not null, `registration_fee` numeric(10,2) not null, `registration_status` text not null, `status` text not null, `start_date` date, `end_date` date, `created_at` timestamp with time zone not null, `updated_at` timestamp with time zone not null, `deleted_at` timestamp with time zone, `requires_payment` boolean not null, `image_url` text, `description` text, `payment_instructions` text, `url_link` text, `restrictions` jsonb, `event_url` text, `visibility` text not null, `created_by_player_id` bigint, `signup_deadline` date, `player_limit` integer, `format` text, `notes` text, `signup_list_visible` boolean not null, `is_rated` boolean not null, `rating_details` text, `signup_mode` text not null

Policies:
- ALL "Admins can insert events" (authenticated)
- SELECT "Enable read access for all users" (public)
- DELETE "events_admin_delete" (authenticated)
- INSERT "events_admin_insert" (authenticated)
- UPDATE "events_admin_update" (authenticated)
- SELECT "events_read" (public)

### `match_player_ratings`

`rating_id` uuid not null, `player_id` bigint not null, `match_id` bigint not null, `rating_pre` numeric not null, `rating_post` numeric not null, `result` text not null, `formula_name` text not null, `created_at` timestamp with time zone, `updated_at` timestamp with time zone not null

Triggers: set_match_player_ratings_updated_at, sync_match_player_ratings

Policies:
- INSERT "Admins can insert matches" (authenticated)
- SELECT "Enable read access for all users" (public)

### `match_reports`

Added 2026-12-24 (`20261229000001`). `id` bigint not null, `match_id` bigint not null, `sets` jsonb not null, `reported_by_player_id` bigint, `reported_team` smallint not null, `status` text not null, `reviewed_by_player_id` bigint, `reviewed_by_admin` uuid, `reviewed_at` timestamp with time zone, `dispute_note` text, `created_at` timestamp with time zone not null

Index: one open (`pending`/`disputed`) report per match. Column grant to anon/authenticated: `id, match_id, sets, reported_team, status, created_at` only; no browser writes.

Policies:
- SELECT "Public read match_reports" (anon, authenticated)

### `match_sets`

`set_id` bigint not null, `match_id` bigint not null, `set_number` smallint not null, `team_1_games` smallint not null, `team_2_games` smallint not null, `updated_at` timestamp with time zone not null

Triggers: set_match_sets_updated_at

Policies:
- INSERT "Admins can insert matches" (authenticated)
- SELECT "Enable read access for all users" (public)

### `match_teams`

`uuid` uuid not null, `match_id` bigint not null, `player_1_id` bigint, `player_2_id` bigint, `team_number` smallint, `sets_won` smallint, `updated_at` timestamp with time zone not null

Triggers: set_match_teams_updated_at

Policies:
- INSERT "Admins can insert matches" (authenticated)
- SELECT "Enable read access for all users" (public)

### `matches`

`match_id` bigint not null, `created_at` timestamp with time zone not null, `date_local` date, `time_local` time without time zone, `venue` text, `type` text not null, `winner_team` smallint, `event_id` bigint, `status` text not null, `updated_at` timestamp with time zone not null, `reminder_sent_at` timestamp without time zone, `youtube_link` text, `result_recorded_at` timestamp with time zone, `venue_id` text, `created_by_player_id` bigint (added 2026-12-24, `20261229000001`)

Triggers: matches_set_venue_id, set_matches_updated_at

Policies:
- INSERT "Admins can insert matches" (authenticated)
- SELECT "Enable read access for all users" (public)

### `payments`

`id` uuid not null, `signup_id` uuid not null, `player_id` bigint, `event_id` bigint not null, `amount` numeric(10,2) not null, `currency` text not null, `method` text not null, `status` text not null, `reference_number` text, `notes` text, `paid_at` timestamp with time zone, `recorded_by` text, `created_at` timestamp with time zone not null, `updated_at` timestamp with time zone not null

### `player_claims`

`id` uuid not null, `player_id` bigint not null, `claimed_by_email` text not null, `claimed_by_name` text, `status` text not null, `created_at` timestamp with time zone not null, `reviewed_at` timestamp with time zone, `notes` text

Policies:
- SELECT "read own player_claims or admin" (authenticated)

### `player_notification_preferences`

`player_id` bigint not null, `notif_type` text not null, `subscribed` boolean not null, `updated_at` timestamp with time zone not null

### `player_rating_events`

`id` uuid not null, `player_id` bigint not null, `event_type` text not null, `rating_before` numeric, `rating_after` numeric not null, `rating_delta` numeric, `source_type` text, `source_id` text, `occurred_at` timestamp with time zone, `metadata` jsonb, `created_at` timestamp with time zone not null

Policies:
- SELECT "Public read player_rating_events" (anon, authenticated)

### `player_schedule_preferences`

`player_id` bigint not null, `day_of_week` smallint not null, `start_hour` smallint not null

Policies:
- SELECT "Anyone can read schedule preferences" (public)

### `players`

`player_id` bigint not null, `created_at` timestamp with time zone not null, `name` text, `nickname` text, `image_link` text, `updated_at` timestamp with time zone not null, `initial_rating` numeric, `email` text, `is_profile_complete` boolean not null, `phone_country_code` character varying(10), `phone_number` character varying(20), `country` character varying(2), `is_public` boolean not null, `is_notifications_subscribed` boolean not null, `preferred_side` text, `shirt_size` character varying, `ig_handle` text, `is_duel_roulette_opt_in` boolean not null

Triggers: sync_initial_rating, trg_players_set_updated_at

Policies:
- SELECT "Enable read access for all users" (public)
- DELETE "admins can delete players" (authenticated)
- INSERT "admins can insert players" (authenticated)
- UPDATE "admins can update players" (authenticated)

### `prediction_results`

`id` uuid not null, `user_pick_id` uuid not null, `reward_system_version` text not null, `prediction_model_version` text not null, `was_correct` boolean not null, `points_awarded` numeric not null, `created_at` timestamp with time zone

Policies:
- SELECT "Enable read access for all users" (public)

### `predictions`

`id` uuid not null, `email` text not null, `player_id` bigint, `match_id` bigint, `type` text not null, `prediction` smallint not null, `pick_probability` numeric not null, `created_at` timestamp with time zone, `updated_at` timestamp with time zone, `voided_at` timestamp with time zone, `void_reason` text not null

Policies:
- SELECT "Enable read access for all users" (public)

### `signups_events`

`id` uuid not null, `player_id` bigint, `event_id` bigint not null, `status` text not null, `created_at` timestamp with time zone not null, `updated_at` timestamp with time zone not null, `applicant_name` text, `applicant_contact` text, `applicant_email` text, `pair_id` uuid, `looking_for_partner` boolean not null

Policies:
- SELECT "read own signups_events or admin" (authenticated)

### `signups_players`

`id` uuid not null, `player_id` bigint, `status` text not null, `applicant_name` text, `applicant_nickname` text, `applicant_contact` text, `applicant_email` text, `created_at` timestamp with time zone not null, `updated_at` timestamp with time zone not null, `notes` text, `referrer_id` bigint, `applicant_image_url` text, `submitted_by_player_id` bigint, `submitted_by_name` text

### `teams`

`team_id` bigint not null, `created_at` timestamp with time zone, `event_id` bigint not null, `team_name` text not null, `icon` text, `captain_player_id` bigint, `co_captain_player_id` bigint, `final_rank` integer, `updated_at` timestamp with time zone not null

Triggers: set_teams_updated_at

Policies:
- ALL "Admins can insert teams" (authenticated)

### `venue_names`

`id` bigint not null, `venue_id` text not null, `name` text not null, `used_from` date, `used_from_precision` text, `used_until` date, `used_until_precision` text, `source` text, `created_at` timestamp with time zone not null, `updated_at` timestamp with time zone not null, `imported_at` timestamp with time zone

Triggers: venue_names_touch

Policies:
- SELECT "Public read venue_names" (anon, authenticated)

### `venue_photos`

`id` bigint not null, `venue_id` text not null, `storage_path` text not null, `width` integer, `height` integer, `caption` text, `credit_name` text, `user_id` uuid, `status` text not null, `is_cover` boolean not null, `created_at` timestamp with time zone not null, `reviewed_at` timestamp with time zone, `focus_x` smallint not null, `focus_y` smallint not null

Policies:
- SELECT "Public read approved photos" (anon, authenticated)

### `venue_revisions`

`id` bigint not null, `venue_id` text not null, `user_id` uuid, `is_admin` boolean not null, `kind` text not null, `before` jsonb, `after` jsonb, `created_at` timestamp with time zone not null, `reverted_at` timestamp with time zone, `reverted_by` uuid

### `venue_status_history`

`id` bigint not null, `venue_id` text not null, `event` text not null, `event_date` date, `date_precision` text, `detail` text, `source` text, `import_key` text, `created_at` timestamp with time zone not null, `updated_at` timestamp with time zone not null, `imported_at` timestamp with time zone

Triggers: venue_status_history_touch

Policies:
- SELECT "Public read venue_status_history" (anon, authenticated)

### `venue_submissions`

`id` bigint not null, `submitted_at` timestamp with time zone not null, `venue_id` text, `new_venue_name` text, `change_type` text not null, `details` text, `source_url` text, `contact_private` text, `review_status` text not null, `ip_hash` text, `proposed` jsonb, `user_id` uuid, `reviewed_at` timestamp with time zone

### `venues`

`venue_id` text not null, `name` text not null, `status` text not null, `city` text, `province` text, `region` text, `confidence` text, `opened_on` date, `opened_precision` text, `closed_on` date, `closed_precision` text, `venue_type` text, `access` text, `operator` text, `aliases` text[] not null, `booking_url` text, `latitude` numeric(9,6), `longitude` numeric(9,6), `google_place_id` text, `last_checked` date, `source_1` text, `source_2` text, `notes` text, `created_at` timestamp with time zone not null, `updated_at` timestamp with time zone not null, `imported_at` timestamp with time zone, `parent_venue_id` text, `site_label` text, `verified_at` timestamp with time zone, `verified_by` uuid, `created_by` uuid

Triggers: venues_check_site_depth, venues_lock_id, venues_protect_homes, venues_touch

Policies:
- SELECT "Public read venues" (anon, authenticated)
