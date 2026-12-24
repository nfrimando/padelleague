import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // The leaderboard was folded into /players (sort by rating) in the 2026-12 revamp.
      { source: "/leaderboard", destination: "/players?sort=rating", permanent: false },
      // The ladder was retired in the 2026-12 admin revamp (code in archive/ladder).
      // Only the page: public/ladder/*.png tier icons stay, since past emails link to them.
      { source: "/ladder", destination: "/players", permanent: false },
    ];
  },
};

export default nextConfig;
