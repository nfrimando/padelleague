import { redirect } from "next/navigation";
import { getServerServiceClient } from "@/app/api/_lib/supabase";

// Old recruit invitation emails link here. The application's peer assessment lives at /assess/[id].
export default async function LegacyRecruitPage({ params }: { params: Promise<{ signupId: string }> }) {
  const { signupId } = await params;
  const { data } = await getServerServiceClient()
    .from("assessments")
    .select("id")
    .eq("application_id", signupId)
    .maybeSingle();
  redirect(data?.id ? `/assess/${data.id}` : "/dashboard");
}
