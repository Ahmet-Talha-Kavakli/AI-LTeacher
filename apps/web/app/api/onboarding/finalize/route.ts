import { NextRequest } from "next/server";
import { FinalizeOnboardingRequest } from "@ailt/shared";
import { requireUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// Called by mobile at the end of onboarding, after user has:
//   1. Answered "why are you learning?" (motivation)
//   2. Completed placement quiz (optional — may skip)
//   3. Reviewed recommendation
//   4. Selected a package (may differ from recommendation)
//
// This route:
//   - Uses the DB helper recommend_package_for_motivation() to compute
//     the system's recommended pack/level for this motivation
//   - Writes the user_onboarding_answers row (motivation + recommendation + user's actual selection)
//   - Enrolls the user in user_track_progress for the selected pack
//   - Marks the first unit of that pack as 'available' in user_unit_progress
//   - Returns the first unit id so mobile can navigate straight into it

export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;

  const body = await req.json().catch(() => null);
  const parsed = FinalizeOnboardingRequest.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "bad_request", details: parsed.error.format() },
      { status: 400 }
    );
  }

  const { language, motivation, selected_pack_type, selected_pack_id } = parsed.data;
  const admin = supabaseAdmin();

  // 1. Recommendation lookup via RPC
  const { data: rec, error: recErr } = await admin.rpc("recommend_package_for_motivation", {
    p_motivation: motivation,
    p_language: language,
  });
  if (recErr || !rec || rec.length === 0) {
    return Response.json({ error: "recommendation_failed" }, { status: 500 });
  }
  const recommendation = rec[0] as {
    track_code: "hedef" | "akademi";
    parent_type: "scenario_pack" | "cefr_level";
    parent_id: string;
  };

  // 2. Resolve selected pack: verify it exists and get its track
  const selectedTable = selected_pack_type === "scenario_pack" ? "scenario_packs" : "cefr_levels";
  const { data: selectedPack, error: selErr } = await admin
    .from(selectedTable)
    .select("id")
    .eq("id", selected_pack_id)
    .eq("is_active", true)
    .maybeSingle();
  if (selErr || !selectedPack) {
    return Response.json({ error: "invalid_selection" }, { status: 400 });
  }

  // Selected track = "hedef" iff scenario_pack, else "akademi"
  const selectedTrackCode = selected_pack_type === "scenario_pack" ? "hedef" : "akademi";

  // Look up track_id for the selected pack (for user_track_progress FK)
  const { data: track, error: trackErr } = await admin
    .from("tracks")
    .select("id")
    .eq("code", selectedTrackCode)
    .single();
  if (trackErr || !track) {
    return Response.json({ error: "track_lookup_failed" }, { status: 500 });
  }

  // Look up track_id for the RECOMMENDED pack
  const { data: recTrack, error: recTrackErr } = await admin
    .from("tracks")
    .select("id")
    .eq("code", recommendation.track_code)
    .single();
  if (recTrackErr || !recTrack) {
    return Response.json({ error: "rec_track_lookup_failed" }, { status: 500 });
  }

  // 3. Write user_onboarding_answers (upsert — allow re-onboarding)
  const { error: answerErr } = await admin.from("user_onboarding_answers").upsert(
    {
      user_id: user.id,
      motivation,
      recommended_track_id: recTrack.id,
      recommended_pack_or_level_type: recommendation.parent_type,
      recommended_pack_or_level_id: recommendation.parent_id,
      selected_pack_or_level_id: selected_pack_id,
      answered_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
  if (answerErr) {
    return Response.json({ error: "answer_insert_failed", detail: answerErr.message }, { status: 500 });
  }

  // 4. Enroll in user_track_progress (upsert to allow re-enrollment)
  const { error: enrollErr } = await admin.from("user_track_progress").upsert(
    {
      user_id: user.id,
      language,
      track_id: track.id,
      parent_type: selected_pack_type,
      parent_id: selected_pack_id,
      is_active: true,
      enrolled_at: new Date().toISOString(),
    },
    { onConflict: "user_id,language,parent_type,parent_id" }
  );
  if (enrollErr) {
    return Response.json({ error: "enroll_failed", detail: enrollErr.message }, { status: 500 });
  }

  // 5. Find first unit of the selected pack, mark 'available' in user_unit_progress
  const { data: firstUnit } = await admin
    .from("units")
    .select("id")
    .eq("parent_type", selected_pack_type)
    .eq("parent_id", selected_pack_id)
    .eq("is_active", true)
    .order("order_index", { ascending: true })
    .limit(1)
    .maybeSingle();

  let firstUnitId: string | null = null;
  if (firstUnit) {
    firstUnitId = firstUnit.id as string;
    // Upsert progress row as 'available'. If already exists (re-onboarding),
    // don't downgrade completed → available.
    const { data: existing } = await admin
      .from("user_unit_progress")
      .select("status")
      .eq("user_id", user.id)
      .eq("unit_id", firstUnitId)
      .maybeSingle();

    if (!existing) {
      await admin.from("user_unit_progress").insert({
        user_id: user.id,
        unit_id: firstUnitId,
        status: "available",
        last_seen_at: new Date().toISOString(),
      });
    }
  }

  return Response.json({
    recommended_pack_id: recommendation.parent_id,
    selected_pack_id,
    first_unit_id: firstUnitId,
  });
}
