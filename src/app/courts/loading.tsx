import BackToHome from "@/components/BackToHome";

export default function LoadingCourtsPage() {
  return (
    <>
      <BackToHome />
      <main className="mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6" aria-busy="true">
        <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">Padel courts in the Philippines</h1>
        <p className="mt-1 text-sm text-[#687FA3]">Loading courts…</p>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-[74px] rounded-xl border border-[#22304a] bg-[#0B111C] motion-safe:animate-pulse" />
          ))}
        </div>
        <div className="mt-6 h-[120px] rounded-xl border border-[#22304a] bg-[#0B111C]/60" />
        <div className="mt-4 flex flex-col gap-6 lg:grid lg:grid-cols-2">
          <div className="aspect-[520/907] max-h-[78vh] rounded-xl bg-[#0B111C] motion-safe:animate-pulse" />
          <div className="h-96 rounded-xl border border-[#22304a] bg-[#0B111C] motion-safe:animate-pulse" />
        </div>
      </main>
    </>
  );
}
