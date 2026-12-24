-- Document the two confusingly named signup tables (decision 2026-12-24: keep the names).

comment on table public.signups_players is
  'Membership applications from /join (one row per person applying to join the league; signups_players.status). Not event signups.';

comment on table public.signups_events is
  'Event registrations: a player signing up for an event (status applied -> accepted; payment is a separate payments row).';
