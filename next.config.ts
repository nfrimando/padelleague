import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // The leaderboard was folded into /players (sort by rating) in the 2026-12 revamp.
      { source: "/leaderboard", destination: "/players?sort=rating", permanent: false },
      // The ladder was retired in the 2026-12 admin revamp (code in archive/ladder).
      // Only the page: public/ladder/*.png tier icons stay, since past emails link to them.
      { source: "/ladder", destination: "/players", permanent: false },
      // Predict and Tools (Duel roulette, Find a game) are archived, revivable (code in
      // archive/predict-tools). Temporary redirects so they can come back at the same URLs.
      { source: "/predict", destination: "/dashboard", permanent: false },
      { source: "/tools", destination: "/dashboard", permanent: false },
      { source: "/tools/:path*", destination: "/dashboard", permanent: false },
      // Peer ratings moved to /assess/[id] and Admin › Requests (2026-12 membership revamp).
      // /recruit/[signupId] and /recalibrate/[id] are server redirects (old emails link there).
      { source: "/recruit", destination: "/dashboard", permanent: false },
      { source: "/recalibrate", destination: "/admin?tab=requests", permanent: false },
      // Event registration happens on each event's page.
      { source: "/register", destination: "/events", permanent: false },
    ];
  },
};

export default nextConfig;
