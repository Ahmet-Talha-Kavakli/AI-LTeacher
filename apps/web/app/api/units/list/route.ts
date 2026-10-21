import { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// Returns all units in a pack (scenario_pack or cefr_level), plus the
// caller's user_unit_progress rows for those units. Used by the Learn tab
// to render the pack's unit list with lock/progress state.
//
// Query params:
//   parent_type=scenario_pack|cefr_level
//   parent_id=<uuid>

const Query = z.object({
  parent_type: z.enum(["scenario_pack", "cefr_level"]),
  parent_id: z.string().uuid(),
});

export async function GET(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;

  const { searchParams } = new URL(req.url);
  const parsed = Query.safeParse({
    parent_type: searchParams.get("parent_type"),
    parent_id: searchParams.get("parent_id"),
  });
  if (!parsed.success) {
    return Response.json({ error: "bad_query", details: parsed.error.format() }, { status: 400 });
  }

  const admin = supabaseAdmin();

  // Fetch units
  const { data: units, error: unitsErr } = await admin
    .from("units")
    .select(
      "id, title_i18n, concept_topic, concept_topic_desc, order_index, estimated_duration_min, xp_reward"
    )
    .eq("parent_type", parsed.data.parent_type)
    .eq("parent_id", parsed.data.parent_id)
    .eq("is_active", true)
    .order("order_index", { ascending: true });

  if (unitsErr) {
    return Response.json({ error: "units_fetch_failed", detail: unitsErr.message }, { status: 500 });
  }

  const unitIds = (units ?? []).map((u) => u.id);

  // Fetch user progress for these units in one query
  const { data: progress, error: progErr } =
    unitIds.length > 0
      ? await admin
          .from("user_unit_progress")
          .select("unit_id, status, quiz_score, quiz_attempts, completed_at")
          .eq("user_id", user.id)
          .in("unit_id", unitIds)
      : { data: [], error: null };

  if (progErr) {
    return Response.json(
      { error: "progress_fetch_failed", detail: progErr.message },
      { status: 500 }
    );
  }

  const progressByUnit = new Map(
    (progress ?? []).map((p) => [
      p.unit_id,
      {
        status: p.status,
        quiz_score: p.quiz_score,
        quiz_attempts: p.quiz_attempts,
        completed_at: p.completed_at,
      },
    ])
  );

  // Determine lock/available state:
  //   First unit → available if no progress; else honor progress row.
  //   Nth unit → available iff previous unit is completed; else locked.
  //   Overrides never downgrade an explicit progress row.
  const merged = (units ?? []).map((u, idx) => {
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
    if (idx === 0) {
      return { ...u, status: "available" as const, quiz_score: null, quiz_attempts: 0, completed_at: null };
    }
    const prev = units![idx - 1];
    const prevProg = progressByUnit.get(prev.id);
    const prevDone = prevProg?.status === "completed";
    return {
      ...u,
      status: (prevDone ? "available" : "locked") as "available" | "locked",
      quiz_score: null,
      quiz_attempts: 0,
      completed_at: null,
    };
  });

  return Response.json({ units: merged });
}
