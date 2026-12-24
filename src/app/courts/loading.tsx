import SiteHeader from "@/components/SiteHeader";

export default function LoadingCourtsPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6" aria-busy="true">
        <h1 className="text-2xl font-black italic uppercase tracking-tighter text-white sm:text-3xl">Padel courts</h1>
        <p className="mt-1 text-sm text-[#687FA3]">Loading courts…</p>
        <div className="mt-8 flex gap-2">
          <div className="h-10 w-10 rounded-full bg-[#162032]" />
          <div className="h-10 w-24 rounded-full bg-[#162032]" />
        </div>
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="h-[136px] rounded-2xl border border-[#687FA3]/15 bg-[#121b2c] motion-safe:animate-pulse" />
          ))}
        </div>
      </main>
    </>
  );
}
