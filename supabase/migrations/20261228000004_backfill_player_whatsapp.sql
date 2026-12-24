-- Backfill players' WhatsApp numbers from their membership applications.
--
-- Until now, approving an application (signups_players) created the player without the
-- WhatsApp number the applicant gave (applicant_contact, stored as "+63 9171234567").
-- Approval now copies it (approveApplicant.ts); this fills in the players approved before.
--
-- Only applications linked to the player (signups_players.player_id) are used, newest first,
-- and only players with no number of their own are touched. Same parsing as splitPhone()
-- in src/lib/membership/apply.ts: "+CC rest", a doubled "+63 +63…" code and a PH trunk 0
-- are fixed; anything that doesn't parse is skipped.

with src as (
  select distinct on (sp.player_id)
    sp.player_id,
    substring(trim(sp.applicant_contact) from '^(\+\d{1,4})\s') as code,
    trim(substring(trim(sp.applicant_contact) from '^\+\d{1,4}\s+(.*)$')) as rest
  from public.signups_players sp
  where sp.player_id is not null
    and nullif(trim(sp.applicant_contact), '') is not null
  order by sp.player_id, sp.created_at desc
),
digits as (
  select player_id, code,
    case
      -- "+63 +639171234567": drop the repeated code.
      when rest like '+%' and regexp_replace(rest, '\D', '', 'g') like (substring(code from 2) || '%')
        then substring(regexp_replace(rest, '\D', '', 'g') from length(code))
      else regexp_replace(rest, '\D', '', 'g')
    end as num
  from src
  where code is not null
),
parsed as (
  select player_id, code,
    case when code = '+63' and num like '0%' then substring(num from 2) else num end as num
  from digits
)
update public.players p
set phone_country_code = parsed.code,
    phone_number = parsed.num
from parsed
where p.player_id = parsed.player_id
  and nullif(trim(p.phone_number), '') is null
  and (
    (parsed.code = '+63' and parsed.num ~ '^\d{9,10}$')
    or (parsed.code <> '+63' and parsed.num ~ '^\d{6,14}$')
  );

-- Applied 2026-12-24 (28 players). The same day, after admin review, 8 more players were
-- filled by hand from cancelled applications that matched them by exact full name but were
-- never linked (player_id 20, 28, 33, 35, 38, 58, 94, 133). Not repeated here on purpose:
-- name matches need a human check.
