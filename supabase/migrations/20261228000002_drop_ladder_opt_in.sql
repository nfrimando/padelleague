-- Drop the last ladder column. Apply after the code that stopped selecting it
-- (PUBLIC_PLAYER_COLUMNS without is_ladder_opt_in) is deployed, together with or after
-- the privacy contract 20261224000002 (whose column grant no longer lists it).
-- Values were backed up to ~/Documents/padelleague-backups/2026-12-24-contract/.

alter table public.players drop column is_ladder_opt_in;
