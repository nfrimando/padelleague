import type { Metadata } from "next";
import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
import CourtsExplorer, { CourtsExplorerStatic } from "@/components/courts/CourtsExplorer";
import CourtsStats from "@/components/courts/CourtsStats";
import { getCourtsData } from "@/lib/courts/data";
import { formatExactDate } from "@/lib/courts/dates";
import { SITE_URL } from "@/lib/siteConfig";

// Re-render at most every 5 minutes, so dashboard edits show up without a deploy.
export const revalidate = 300;

const TITLE = "Padel courts in the Philippines";
const DESCRIPTION =
  "Every padel court in the Philippines, open and closed, on one map. Court counts, colours, cover and opening dates. Anyone signed in can add or edit a club.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: `${TITLE} | Padel League PH`,
  description: DESCRIPTION,
  alternates: { canonical: "/courts" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/courts", siteName: "Padel League PH", type: "website" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export default async function CourtsPage() {
  const data = await getCourtsData();
  const { totals } = data;
  const asOf = formatExactDate(data.asOf);
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl px-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-6 sm:px-6">
        <header className="mb-5">
          <h1 className="text-2xl font-black italic uppercase tracking-tighter text-white sm:text-3xl">Padel courts</h1>
          <p className="mt-1 max-w-2xl text-sm text-[#8A9BBA]">
            Every padel club in the Philippines, and where the league plays. Tap a club to find it on the map. Missing one? Add it: it takes a name and a map link.
          </p>
          {!data.error && (
            <>
              <CourtsStats totals={totals} />
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#687FA3]">
                <span><b className="font-black tabular-nums text-[#C8D3E6]">{totals.regions}</b> regions</span>
                {totals.leagueVenues > 0 && (
                  <span>
                    the league has played at <b className="font-black tabular-nums text-[#00C8DC]">{totals.leagueVenues}</b>
                  </span>
                )}
                <span>A club with several locations counts as one venue.</span>
              </p>
            </>
          )}
        </header>

        {/* The URL-aware explorer reads useSearchParams, which can't be prerendered. The static
            fallback (same markup, no filters) is what goes into the HTML. */}
        <Suspense fallback={<CourtsExplorerStatic data={data} />}>
          <CourtsExplorer data={data} />
        </Suspense>

        <footer className="mt-10 space-y-1 border-t border-[#162032] pt-4 text-xs text-[#687FA3]">
          <p>
            {totals.venues} venues recorded, open and closed{asOf ? `, as of ${asOf}` : ""}. Anyone signed in can add a club or
            edit one; verified clubs are checked by the league and changed by email.
          </p>
          <p>
            Built by{" "}
            <a href="https://nigelrimando.com" target="_blank" rel="noopener noreferrer" className="text-[#8A9BBA] underline-offset-2 hover:text-[#00C8DC] hover:underline">
              Nigel Rimando
            </a>
            . Compiled from club websites, booking pages and news reports; each venue lists its sources.
          </p>
          <p>
            Boundaries:{" "}
            <a href="https://www.geoboundaries.org" target="_blank" rel="noopener noreferrer" className="hover:text-[#00C8DC] hover:underline">geoBoundaries</a>
            {" "}(NAMRIA, PSA, OCHA Philippines),{" "}
            <a href="https://creativecommons.org/licenses/by/3.0/igo/" target="_blank" rel="noopener noreferrer" className="hover:text-[#00C8DC] hover:underline">CC BY 3.0 IGO</a>
            , simplified.
          </p>
        </footer>
      </main>
    </>
  );
}
