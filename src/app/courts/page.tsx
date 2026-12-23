import type { Metadata } from "next";
import { Suspense } from "react";
import BackToHome from "@/components/BackToHome";
import CourtsExplorer, { CourtsExplorerStatic } from "@/components/courts/CourtsExplorer";
import { getCourtsData } from "@/lib/courts/data";
import { SITE_URL } from "@/lib/siteConfig";

// Re-render at most every 5 minutes, so dashboard edits show up without a deploy.
export const revalidate = 300;

const TITLE = "Padel courts in the Philippines";
const DESCRIPTION =
  "Every padel court in the Philippines, open and closed, on one map. Court counts, colours, cover and opening dates — and you can suggest corrections.";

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
  return (
    <>
      <BackToHome />
      <main className="mx-auto w-full max-w-7xl px-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-6 sm:px-6">
        <header className="mb-5">
          <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">{TITLE}</h1>
          <p className="mt-1 max-w-2xl text-sm text-[#8A9BBA]">
            Every venue we know of, open and closed. Spotted something wrong or missing? Open a venue and suggest an edit.
          </p>
        </header>

        {/* The URL-aware explorer reads useSearchParams, which can't be prerendered. The static
            fallback (same markup, no filters) is what goes into the HTML. */}
        <Suspense fallback={<CourtsExplorerStatic data={data} />}>
          <CourtsExplorer data={data} />
        </Suspense>

        <footer className="mt-10 space-y-1 border-t border-[#162032] pt-4 text-xs text-[#687FA3]">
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
