#!/usr/bin/env node
// Prove what an anonymous visitor can and can't do with the /courts tables.
// Uses ONLY the public (anon) key that every browser already has. Write attempts target rows
// that don't exist, so this never changes data even if a rule were wrong.
//
//   npm run courts:verify
//
// Exit code 0 = every check passed.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY not set.");
  process.exit(2);
}
const base = `${url}/rest/v1`;
const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

const checks = [
  // [description, method, path, body, expectAllowed]
  ["read public venue columns", "GET", "/venues?select=venue_id,name,status,city&limit=1", null, true],
  ["read public court columns", "GET", "/courts?select=court_id,venue_id,status,surface_color&limit=1", null, true],
  ["read past names", "GET", "/venue_names?select=venue_id,name&limit=1", null, true],
  ["read public history columns", "GET", "/venue_status_history?select=venue_id,event,event_date,source&limit=1", null, true],
  ["read venues.notes", "GET", "/venues?select=notes&limit=1", null, false],
  ["read venues.confidence", "GET", "/venues?select=confidence&limit=1", null, false],
  ["read venues with select=*", "GET", "/venues?limit=1", null, false],
  ["read courts.notes", "GET", "/courts?select=notes&limit=1", null, false],
  ["read venue_status_history.detail", "GET", "/venue_status_history?select=detail&limit=1", null, false],
  ["read venue_submissions", "GET", "/venue_submissions?select=id&limit=1", null, false],
  ["read venue_submissions.contact_private", "GET", "/venue_submissions?select=contact_private&limit=1", null, false],
  ["insert into venue_submissions", "POST", "/venue_submissions", { change_type: "Other", details: "verify-anon", new_venue_name: "verify-anon" }, false],
  ["set review_status", "PATCH", "/venue_submissions?id=eq.-1", { review_status: "Approved" }, false],
  ["delete a submission", "DELETE", "/venue_submissions?id=eq.-1", null, false],
  ["update a venue", "PATCH", "/venues?venue_id=eq.verify-anon-none", { name: "x" }, false],
  ["insert a venue", "POST", "/venues", { venue_id: "verify-anon-none", name: "x", status: "Open" }, false],
  ["delete a venue", "DELETE", "/venues?venue_id=eq.verify-anon-none", null, false],
  ["update a court", "PATCH", "/courts?court_id=eq.verify-anon-none", { status: "Closed" }, false],
  // League link + community (migrations 20261225000000 / 000001)
  ["read matches.venue_id", "GET", "/matches?select=match_id,venue_id&limit=1", null, true],
  ["call get_venue_league_stats", "POST", "/rpc/get_venue_league_stats", {}, true],
  ["call get_venue_review_summary", "POST", "/rpc/get_venue_review_summary", {}, true],
  ["read public review columns", "GET", "/venue_reviews?select=id,venue_id,player_id,author_name,rating,body&limit=1", null, true],
  ["read venue_reviews.user_id", "GET", "/venue_reviews?select=user_id&limit=1", null, false],
  ["read venue_reviews.hidden", "GET", "/venue_reviews?select=hidden&limit=1", null, false],
  ["read venue_reviews with select=*", "GET", "/venue_reviews?limit=1", null, false],
  ["insert a review", "POST", "/venue_reviews", { venue_id: "acc", user_id: "00000000-0000-0000-0000-000000000000", author_name: "x", rating: 5 }, false],
  ["update a review", "PATCH", "/venue_reviews?id=eq.-1", { hidden: false }, false],
  ["read public photo columns", "GET", "/venue_photos?select=id,venue_id,storage_path,caption&limit=1", null, true],
  ["read venue_photos.user_id", "GET", "/venue_photos?select=user_id&limit=1", null, false],
  ["read venue_photos.status", "GET", "/venue_photos?select=status&limit=1", null, false],
  ["insert a photo row", "POST", "/venue_photos", { venue_id: "acc", storage_path: "acc/00000000-0000-0000-0000-000000000000.webp" }, false],
  ["upload to venue-photos", "POST", "storage:/object/venue-photos/acc/00000000-0000-0000-0000-000000000000.webp", "x", false],
  // Wiki (migration 20261227000001)
  ["read venues.verified_at", "GET", "/venues?select=venue_id,verified_at&limit=1", null, true],
  ["read venues.verified_by", "GET", "/venues?select=verified_by&limit=1", null, false],
  ["read venues.created_by", "GET", "/venues?select=created_by&limit=1", null, false],
  ["read venue_revisions", "GET", "/venue_revisions?select=id&limit=1", null, false],
  ["insert a revision", "POST", "/venue_revisions", { venue_id: "acc", kind: "edit" }, false],
  ["verify a venue", "PATCH", "/venues?venue_id=eq.verify-anon-none", { verified_at: "2026-01-01T00:00:00Z" }, false],
];

let failed = 0;
for (const [desc, method, path, body, expectAllowed] of checks) {
  const target = path.startsWith("storage:") ? `${url}/storage/v1${path.slice("storage:".length)}` : base + path;
  const payload = typeof body === "string" ? body : body ? JSON.stringify(body) : undefined;
  const res = await fetch(target, {
    method,
    headers: typeof body === "string" ? { ...headers, "Content-Type": "image/webp" } : headers,
    body: payload,
  });
  const text = await res.text();
  const allowed = res.ok;
  const pass = allowed === expectAllowed;
  if (!pass) failed++;
  const detail = allowed ? `HTTP ${res.status}` : `HTTP ${res.status} ${(text.match(/"message":"([^"]+)"/) ?? [])[1] ?? ""}`;
  console.log(`${pass ? "PASS" : "FAIL"}  ${expectAllowed ? "can   " : "cannot"} ${desc.padEnd(40)} ${detail}`);
}
console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
