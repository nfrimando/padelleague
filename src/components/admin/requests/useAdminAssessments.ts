"use client";

import { useCallback, useEffect, useState } from "react";
import type { AssessmentKind } from "@/lib/assessment/resolve";
import { adminFetch } from "../ui";

export type AdminAssessment = {
  id: number;
  kind: AssessmentKind;
  player_id: number | null;
  requested_at: string;
  rating_at_request: number | null;
  computed_average: number | null;
  requestor_notes: string | null;
  subject: {
    name: string | null;
    nickname: string | null;
    image_link: string | null;
    email: string | null;
    contact: string | null;
  };
  rater_count: number;
  rated_count: number;
};

/** Pending peer assessments (applicants + recalibrations) for Admin › Requests. */
export function useAdminAssessments() {
  const [assessments, setAssessments] = useState<AdminAssessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const json = await adminFetch<{ assessments: AdminAssessment[] }>("/api/admin/assessments");
      setAssessments(json.assessments ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await reload();
    })();
  }, [reload]);

  return { assessments, loading, error, reload };
}
