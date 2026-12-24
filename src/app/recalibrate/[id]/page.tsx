import { redirect } from "next/navigation";
import { getServerServiceClient } from "@/app/api/_lib/supabase";

// Old recalibration emails link here. Recalibrations are peer assessments at /assess/[id].
export default async function LegacyRecalibratePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const legacyId = Number(id);
  if (!Number.isInteger(legacyId) || legacyId <= 0) redirect("/dashboard");
  const { data } = await getServerServiceClient()
    .from("assessments")
    .select("id")
    .eq("legacy_recalibration_id", legacyId)
    .maybeSingle();
  redirect(data?.id ? `/assess/${data.id}` : "/dashboard");
}
