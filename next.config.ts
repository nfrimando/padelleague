import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // The leaderboard was folded into /players (sort by rating) in the 2026-12 revamp.
      { source: "/leaderboard", destination: "/players?sort=rating", permanent: false },
    ];
  },
};

export default nextConfig;
