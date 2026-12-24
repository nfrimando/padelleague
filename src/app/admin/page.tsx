"use client";

import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
import { AdminShell } from "@/components/admin/AdminShell";

export default function AdminPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#0A101C] text-slate-200">
      <SiteHeader />
      <Suspense>
        <AdminShell />
      </Suspense>
    </div>
  );
}
