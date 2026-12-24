# Court map (/courts) — runbook

The public map of padel venues lives at **padelph.org/courts**. Data is in seven Supabase tables plus one storage bucket.
After the first import, **Supabase is the master copy**. The workbook is only for bulk loads and for filling gaps.

| Table | What it holds | Public? |
|---|---|---|
| `venues` | One row per venue. `venue_id` is a permanent slug; `name` is always the current name. | Yes, except `notes`, `confidence` |
| `courts` | One row per physical court. | Yes, except `notes` |
| `venue_names` | Past names, with `used_from` / `used_until`. | Yes |
| `venue_status_history` | Opened, expanded, closed, renamed and other events. | Yes, except `detail` |
| `venue_submissions` | "Suggest an edit" / "Add a missing club" requests; `proposed` holds structured field changes from signed-in users. | **No** — server-only |
| `venue_reviews` | **Unused** since 2026-12-24 (reviews removed from the site; 0 rows). Drop in a contract migration. | Yes, except `user_id`, `hidden`; hidden rows are invisible |
| `venue_photos` | Uploaded photos; file in storage bucket `venue-photos`. | Approved only, without `user_id`, `status` |

Court counts ("recorded", "open") are always calculated from `courts`; they are never stored.

**Sites (one club, several locations):** a venue with `parent_venue_id` set is a *site* of that club: a second
location with its own coordinates, courts and matches (e.g. Play Padel Pavilion is a site of Play Padel Greenfield).
The site shows one tile and one page for the club, and a pin per site on the map. League stats for the club include its sites. `/courts/<site>` redirects to the club.
`site_label` is the short name shown per location ("Pavilion"). Set both in **Admin › Courts › Venues** ("Site of" and "Site name").
Only one level: a site can't have sites (a trigger enforces it). Photos belong to the club, not the site.

**Surface colours:** Blue, Green, Pink, Red, Grey, Purple, Orange, Terracotta, Black, Other.

**No booking or directions:** the league is independent of every club, so the site shows how the league has used each
court, not how to book it. `booking_url` is still stored (admin only) but isn't shown or suggestable.

**League link:** `matches.venue_id` points at `venues`. A trigger fills it from the free-text `matches.venue`
(matching `venues.name` or any `venues.aliases`, ignoring case and extra spaces). If a new match label shows up
unlinked, link it in **Admin › Courts › Match venues** (adds the alias and backfills). The SQL fallback:

```sql
update venues set aliases = array_append(aliases, 'New label') where venue_id = '…';
update matches set venue_id = resolve_venue_id(venue) where venue = 'New label';
```

League stats per venue come from `get_venue_league_stats()` and `get_venue_league_players(venue_id)`.
Two fixed lists (check constraints, migration `20261226000001`):

- `venues.venue_type`, **what the place is**: `Club`, `Resort`, `Multi-sport`, `Public court`, `Residential` (condo, village or subdivision amenity), `Rental` (Airbnb-style house or villa), `Private home`, `Institution` (shown as "Company / school", e.g. Unilab). The legacy `Private club` is still accepted until a contract drop; the site shows it as Club.
- `venues.access`, **who can play**: `Public`, `Members`, `Residents`, `Guests` (resort, hotel or rental guests), `Private` (by invitation) or `Unknown`.

Tiles, the map card and the venue hero show the type next to the place (except a plain Club) and an access badge ("Members only", "Residents only", "Guests only", "Private"). `/courts` filters by type (`?type=`).

**Homes keep only an approximate location.** For `Residential`, `Rental` and `Private home`, the trigger `venues_protect_homes` rounds the pin to 2 decimals (about 1 km) and clears `google_place_id` and `booking_url` on every write, because anon can read `venues` directly. The venue page says the location is approximate. Don't work around it by putting exact coordinates or listing links in other public columns (sources, aliases, photos' captions).
Edits made in **Admin › Courts** show on the site at once. A direct dashboard/SQL edit appears within **5 minutes** and needs no deploy.

**Day to day, use Admin › Courts** (`/admin?tab=COURTS`, or the Edit link on a venue page). The SQL recipes below remain as a fallback.

## Dates

Every date that may be partial is a real date plus a precision column. The site never shows more than the precision says.

| You know | Store date | Precision | Shown as |
|---|---|---|---|
| Exact day | `2023-10-13` | `Exact` | 13 Oct 2023 |
| Month only | `2025-07-01` (always the 1st) | `Month` | Jul 2025 |
| Year only | `2022-01-01` (always 1 Jan) | `Year` | 2022 |
| "It existed by this day" | `2025-05-14` | `No later than` | by 14 May 2025 |
| Nothing | null | null | Date unknown |

The database rejects a date without a precision (and the reverse), a `Month` date that isn't the 1st,
and a `Year` date that isn't 1 January. `No later than` always needs a full day.

---

## Club photos

Admins add photos in **Admin › Courts › (venue) › Photos**: tap *Upload photos* (several at once is fine).
They're resized in the browser, go live at once, and the venue's first photo becomes the cover.
Under *Cover photo*, tap or drag on the photo to set what must stay in view. The previews show every crop
(tile and map card, club page on desktop and phone, gallery). Press *Save focus*. The star on another photo makes it the cover.
The focal point is stored as `venue_photos.focus_x` / `focus_y` (CSS object-position %, 50/50 = centre).
Photos sent by signed-in users still wait for approval (Review queue, or the venue's Photos category).

## Review a submission or photo

You get an email for each suggestion and photo; the subject is `Court map <change type>: <venue> (#id)`.

1. Open **Admin › Courts › Review queue**.
2. **Suggestions:** read the details and source. A signed-in suggestion shows current → proposed per field; tick the fields to apply and press Approve (it writes them and records the approval). Free-text ones: make the change in Venues, then Approve. Reject keeps the row as a record; Reopen undoes either.
3. **Photos:** Approve publishes; Reject deletes the file and the row; Make cover puts it on the tile and hero (one cover per venue).

`contact_private` is never shown on the site; use it only to follow up.

## Record a closure

Use **SQL Editor** (replace the ids and dates):

```sql
update venues set status = 'Closed', closed_on = '2026-11-01', closed_precision = 'Month'
where venue_id = 'mpc-bgc';

update courts set status = 'Closed', removed_on = '2026-11-01', removed_precision = 'Month'
where venue_id = 'mpc-bgc';

insert into venue_status_history (venue_id, event, event_date, date_precision, detail, source)
values ('mpc-bgc', 'Closed', '2026-11-01', 'Month', 'internal note', 'https://link-to-source');
```

If you don't know when it closed, leave `closed_on` and `closed_precision` null. The page then says
"Closing date unknown". Use `Temporarily closed` for a pause.

## Record a rename

`venue_id` never changes; the database refuses it.

```sql
-- 1. Keep the old name.
insert into venue_names (venue_id, name, used_from, used_from_precision, used_until, used_until_precision, source)
values ('arcovia', 'Manila Padel Club Arcovia', '2024-01-01', 'Year', '2026-03-01', 'Month', 'https://…');

-- 2. Set the new current name.
update venues set name = 'The Padel Club (Arcovia)' where venue_id = 'arcovia';

-- 3. Optional history entry.
insert into venue_status_history (venue_id, event, event_date, date_precision, source)
values ('arcovia', 'Renamed', '2026-03-01', 'Month', 'https://…');
```

Informal names that were never official ("Arcovia Padel Club") go in `venues.aliases` instead:
`update venues set aliases = array_append(aliases, 'New alias') where venue_id = '…';`

## Add a venue

```sql
insert into venues (venue_id, name, status, city, province, region, opened_on, opened_precision,
                    venue_type, access, booking_url, last_checked, source_1)
values ('iloilo-padel', 'Iloilo Padel Club', 'Open', 'Iloilo City', 'Iloilo', 'Western Visayas',
        '2026-06-01', 'Month', 'Club', 'Public', 'https://…', current_date, 'https://…');

insert into courts (court_id, venue_id, court_label, cover, status) values
  ('iloilo-padel-1', 'iloilo-padel', 'Court 1', 'Roofed', 'Open'),
  ('iloilo-padel-2', 'iloilo-padel', 'Court 2', 'Roofed', 'Open');

insert into venue_status_history (venue_id, event, event_date, date_precision, source)
values ('iloilo-padel', 'Opened', '2026-06-01', 'Month', 'https://…');
```

- `venue_id`: lowercase letters, digits and single hyphens. Choose it once; it's the page URL (`/courts/iloilo-padel`).
- Fixed lists (the database enforces these):
  - status: `Open, Unconfirmed, Planned, Temporarily closed, Closed`
  - cover: `Indoor, Roofed, Outdoor, Unknown`
  - surface_color: `Blue, Green, Pink, Red, Grey, Purple, Orange, Black, Other`
  - color_basis: `Published, From court name, From photo, Seen in person`
- If you add an opening date, keep `venues.opened_on` and the history `Opened` row in step (the import checks this).

## Delete a venue

Only for a venue added by mistake, such as a duplicate or a test. If a real club shut down, use *Record a closure*: its page and history stay.

Open **Admin › Courts › Venues**, pick the venue, then **Delete venue** at the bottom and confirm. It is refused while league matches are linked to it (relink them in *Match venues*, or mark it Closed) or while it has sites. It deletes the venue's courts, former names, history, photos (rows and files) and suggestions. If the venue is still in the workbook, remove it there too, or the next import adds it back.

## Add coordinates

A venue appears on the map only when it has **both** `latitude` and `longitude`; until then the list shows
"Location pending". In Google Maps, right-click the venue and click the coordinates to copy them:

```sql
update venues set latitude = 14.5534, longitude = 121.0496 where venue_id = 'play-mckinley';
```

The database rejects coordinates outside the Philippines, which catches swapped values.

---

## Rerun the workbook import

1. Export the Sheet as `.xlsx` to `data/padel-courts.xlsx`. The `data/` folder is gitignored.
2. Dry run, which is read-only:

   ```bash
   npm run courts:import
   ```

   It lists bad rows (nothing is written while there are errors), then the plan for each table:
   - `+` new
   - `~` changed (shows old → new)
   - `!` **conflict**: edited in Supabase since the last import and different in the sheet
   - `=` only in Supabase (always kept; the import never deletes)
3. If there are conflicts, copy the Supabase values into the sheet and dry-run again.
   Only use `--force` if the sheet should win.
4. Write: `npm run courts:import -- --apply`. It asks you to type the project ref.

`npm run courts:import -- --offline` validates the file without connecting.
The import never reads or writes `venue_submissions`. It needs `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`,
which is used only on your machine.

**Date cells:** keep date columns as plain text (`2025`, `2025-07`, `2025-07-14`). If Sheets turns them into real
dates, the import warns and still checks them against the precision.

## Check security

```bash
npm run courts:verify
```

Uses only the public key. It proves an anonymous visitor:
- can read public venue data, league stats and the review summary,
- can't read notes, confidence, history detail, any submission, review `user_id`/`hidden`, hidden reviews or pending photos,
- can't change anything, and can't upload to the `venue-photos` bucket.

It's safe to run any time. Write attempts target rows that don't exist.

## Spam protection on suggestions

`POST /api/courts/submissions` (server-side validation) uses:
- a hidden honeypot field (silently ignored if it's filled),
- a minimum of 3 seconds to fill the form,
- at most **5 per IP per hour** and **60 in total per hour**.

The IP is stored only as an HMAC hash (`ip_hash`). The email goes to `ADMIN_NOTIFICATION_EMAIL` through Resend.
To change the limits, edit `SUBMISSION_LIMITS` in `src/lib/courts/submission.ts`.

Photos need sign-in: at most 12 photo uploads per user per day and 20 pending photos per user
(`PHOTO_LIMITS` in `src/lib/courts/community.ts`).

## Code map

- Pages: `src/app/courts/` (`page.tsx`, `loading.tsx`, `opengraph-image.tsx`) and `src/app/courts/[venue_id]/` (venue page + OG image)
- UI: `src/components/courts/`. `phMapData.ts` is generated.
- Data and logic: `src/lib/courts/`
- Admin: `src/components/admin/courts/` (tab UI) and `src/app/api/admin/courts/*` (all writes call `revalidateCourts`)
- Public API: `src/app/api/courts/submissions/route.ts`, `src/app/api/courts/[venueId]/photos/route.ts`
- Scripts: `scripts/courts/`
- Schema: `supabase/migrations/20261223000000_add_venues_courts.sql`, league link `20261225000000_courts_league_link.sql`, community `20261225000001_courts_community.sql` + `20261225000002_review_summary_definer.sql`, sites + Terracotta `20261225000003_courts_sites_terracotta.sql`

**Map:** a MapLibre street map on the free OpenFreeMap dark style (OpenStreetMap data, no key, no usage limit; attribution is shown on the map). Every club is the same colour; nearby pins cluster when zoomed out. Clicking a pin or a club tile flies to it and opens a card with the league numbers and the club page link. The open club is in the URL (`?club=&site=`).

**Boundary data** (used only by the `/courts` share image) comes from geoBoundaries gbOpen PHL ADM1 + ADM3 (NAMRIA / PSA / OCHA Philippines, CC BY 3.0 IGO).
It is credited in the page footer. To regenerate, download the two `simplifiedGeometryGeoJSON` files and run
`node scripts/courts/build-ph-map.mjs <ADM1.geojson> <ADM3.geojson>`.

**Dev-only fake coordinates:** `COURTS_FAKE_COORDS=1 npm run dev` puts every unlocated venue on an obvious fake grid
so you can work on the map. They are in memory only. They never load when `NODE_ENV=production`, so `next build`,
`next start` and Vercel never use them.

**Timeline:** deliberately not built yet. Only 14 of 32 venues have an opening date, and no court has an `added_on`
date, so a running court total over time would imply knowledge we don't have.
