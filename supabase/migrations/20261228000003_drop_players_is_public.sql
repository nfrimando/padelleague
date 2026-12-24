-- Contract: drop players.is_public (2026-12-24).
--
-- The "public profile" toggle stopped unlocking anything with the privacy lockdown
-- (members-only identity, 20261224000002) and was removed from Edit profile. No function,
-- view or policy reads it. Its column grant goes with the column.
--
-- Apply ONLY after the code that stops selecting it (PUBLIC_PLAYER_COLUMNS without
-- is_public) is deployed: the old bundle selects it and would get 400s.
-- Backup of (player_id, is_public): ~/Documents/padelleague-backups/2026-12-24-contract/players_is_public.json

alter table public.players drop column if exists is_public;
