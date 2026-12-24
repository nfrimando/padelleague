import { Suspense } from "react";
import type { Metadata } from "next";
import SiteHeader from "@/components/SiteHeader";
import JoinFlow from "@/components/join/JoinFlow";

export const metadata: Metadata = {
  title: "Join | Padel League PH",
  description: "Claim your Padel League PH profile, or apply to join as a new member.",
};

export default function JoinPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#0E1523] text-white">
      <SiteHeader />
      <main className="flex-1">
        <Suspense fallback={null}>
          <JoinFlow />
        </Suspense>
      </main>
    </div>
  );
}
