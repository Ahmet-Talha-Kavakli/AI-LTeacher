import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// GET /api/learn/dashboard
// One-stop payload for the Learn tab:
//   - active track/pack the user is currently enrolled in
//   - all units in that pack + user's progress
//   - profile stats (total_xp, current_streak)
//
// If user has no active enrollment (never finished onboarding), returns
// active=null and the mobile UI prompts them to pick a pack.

export async function GET(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;

  const admin = supabaseAdmin();

  // 1. Active enrollment
  const { data: enrollments } = await admin
    .from("user_track_progress")
    .select("language, parent_type, parent_id, tracks(code)")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("enrolled_at", { ascending: false })
    .limit(1);

  const enrollment = enrollments?.[0] ?? null;

  // 2. Profile stats
  const { data: profile } = await admin
    .from("profiles")
    .select("total_xp, current_streak, last_active_date")
    .eq("id", user.id)
    .maybeSingle();

  if (!enrollment) {
    return Response.json({
      active: null,
      units: [],
      profile: {
        total_xp: profile?.total_xp ?? 0,
        current_streak: profile?.current_streak ?? 0,
        last_active_date: profile?.last_active_date ?? null,
      },
    });
  }

  // 3. Look up the pack's title
  const parentTable =
    enrollment.parent_type === "scenario_pack" ? "scenario_packs" : "cefr_levels";
  const { data: parentRow } = await admin
    .from(parentTable)
    .select("id, title_i18n")
    .eq("id", enrollment.parent_id)
    .maybeSingle();

  // 4. Units + user progress (parallel)
  const [unitsRes, progressRes] = await Promise.all([
    admin
      .from("units")
      .select(
        "id, title_i18n, concept_topic, order_index, estimated_duration_min, xp_reward"
      )
      .eq("parent_type", enrollment.parent_type)
      .eq("parent_id", enrollment.parent_id)
      .eq("is_active", true)
      .order("order_index", { ascending: true }),
    admin
      .from("user_unit_progress")
      .select("unit_id, status, quiz_score, quiz_attempts, completed_at")
      .eq("user_id", user.id),
  ]);

  if (unitsRes.error) {
    return Response.json(
      { error: "units_fetch_failed", detail: unitsRes.error.message },
      { status: 500 }
    );
  }

  const progressByUnit = new Map(
    (progressRes.data ?? []).map((p) => [p.unit_id, p])
  );

  // Merge with lock/available logic
  const units = (unitsRes.data ?? []).map((u, idx, arr) => {
    const explicit = progressByUnit.get(u.id);
    if (explicit) {
      return {
        ...u,
        status: explicit.status,
        quiz_score: explicit.quiz_score,
        quiz_attempts: explicit.quiz_attempts,
        completed_at: explicit.completed_at,
      };
    }
    const isFirst = idx === 0;
    const prev = arr[idx - 1];
    const prevProg = prev ? progressByUnit.get(prev.id) : null;
    const prevDone = prevProg?.status === "completed";
    return {
      ...u,
      status: (isFirst || prevDone ? "available" : "locked") as "available" | "locked",
      quiz_score: null,
      quiz_attempts: 0,
      completed_at: null,
    };
  });

  const trackCode =
    (enrollment.tracks as { code?: "hedef" | "akademi" } | { code?: "hedef" | "akademi" }[] | null) &&
    (Array.isArray(enrollment.tracks) ? enrollment.tracks[0]?.code : (enrollment.tracks as { code?: string })?.code);

  return Response.json({
    active: {
      parent_type: enrollment.parent_type,
      parent_id: enrollment.parent_id,
      parent_title_i18n: parentRow?.title_i18n ?? {},
      language: enrollment.language,
      track_code: trackCode ?? "hedef",
    },
    units,
    profile: {
      total_xp: profile?.total_xp ?? 0,
      current_streak: profile?.current_streak ?? 0,
      last_active_date: profile?.last_active_date ?? null,
    },
  });
}
