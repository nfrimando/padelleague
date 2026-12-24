import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import VenueFacts from "@/components/courts/VenueFacts";
import { clubVenueIds } from "@/lib/courts/assemble";
import { getCourtsData, getVenue, getVenueCommunity, getVenueLeaguePlayers } from "@/lib/courts/data";
import { SITE_URL } from "@/lib/siteConfig";
import VenueHero from "./VenueHero";
import VenueLeague from "./VenueLeague";
import VenueLocations from "./VenueLocations";
import VenueImprove from "./VenueImprove";
import VenuePhotos from "./VenuePhotos";

// Same freshness as /courts: dashboard and admin edits show within 5 minutes (admin edits at once).
export const revalidate = 300;

type Params = { params: Promise<{ venue_id: string }> };

export async function generateStaticParams() {
  const { venues } = await getCourtsData();
  return venues.map((v) => ({ venue_id: v.venue_id }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { venue_id } = await params;
  const v = await getVenue(venue_id);
  if (!v) return { title: "Club not found | Padel League PH" };
  const where = [v.city, v.province].filter(Boolean).join(", ");
  const courts = v.courtsRecorded ? `${v.courtsRecorded} padel court${v.courtsRecorded === 1 ? "" : "s"}` : "Padel courts";
  const league = v.league?.matches ? ` ${v.league.matches} league matches played here.` : "";
  const description = `${courts}${where ? ` in ${where}` : ""}. Status, court colours, cover and league stats.${league}`;
  const title = `${v.name}${where ? ` · ${where}` : ""}`;
  return {
    metadataBase: new URL(SITE_URL),
    title: `${title} | Padel League PH`,
    description,
    alternates: { canonical: `/courts/${v.venue_id}` },
    openGraph: { title, description, url: `/courts/${v.venue_id}`, siteName: "Padel League PH", type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function VenuePage({ params }: Params) {
  const { venue_id } = await params;
  const venue = await getVenue(venue_id);
  if (!venue) notFound();
  // A site's URL opens its club's page.
  if (venue.venue_id !== venue_id) redirect(`/courts/${venue.venue_id}#locations`);
  const [players, community] = await Promise.all([
    venue.league?.matches ? getVenueLeaguePlayers(venue.venue_id) : Promise.resolve([]),
    getVenueCommunity(venue.venue_id),
  ]);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl px-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-4 sm:px-6">
        <Link
          href="/courts"
          className="mb-3 inline-flex items-center gap-1 text-xs font-bold text-[#687FA3] transition-colors hover:text-[#00C8DC]"
        >
          <ChevronLeft size={14} /> All courts
        </Link>

        <VenueHero venue={venue} />

        <div className="mt-6 flex flex-col gap-8 lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start">
          <div className="min-w-0 space-y-8">
            <VenuePhotos venueId={venue.venue_id} venueName={venue.name} photos={community.photos} />
            <VenueLeague venueId={venue.venue_id} siteIds={clubVenueIds(venue)} league={venue.league} players={players} />
          </div>
          <aside className="min-w-0 space-y-6">
            {/* Unverified clubs ask for edits first; a verified club's "Email a change" stays at the end. */}
            {!venue.verified_at && <VenueImprove venue={venue} />}
            <VenueLocations venue={venue} />
            <section className="rounded-2xl border border-[#687FA3]/15 bg-[#121b2c] p-4 sm:p-5">
              <h2 className="mb-4 text-[11px] font-black uppercase tracking-[0.2em] text-[#687FA3]">The club</h2>
              <VenueFacts venue={venue} />
            </section>
            {venue.verified_at && <VenueImprove venue={venue} />}
          </aside>
        </div>
      </main>
    </>
  );
}
