import { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// POST /api/units/[id]/complete-quiz
// Body: { score: number 0..1, variant_used: 'sprint'|'standard'|'mastery' }
// - Updates user_unit_progress.quiz_score, quiz_attempts++, sets status
// - If score >= 0.6 → sets status='quiz_passed' (unlocks practice)
// - If unit has practice items → user must complete some to reach 'completed'
//   (currently: quiz_passed marks completion for MVP; will refine later)
// - Marks status='completed' on quiz_pass (MVP), unlocks next unit
// - Writes an xp_event with the unit's xp_reward

const Body = z.object({
  score: z.number().min(0).max(1),
  variant_used: z.enum(["sprint", "standard", "mastery"]),
});

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;

  const { id } = await ctx.params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "bad_body", details: parsed.error.format() }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const passed = parsed.data.score >= 0.6;

  // Fetch unit for xp_reward and parent lookup (for next-unit unlock)
  const { data: unit, error: unitErr } = await admin
    .from("units")
    .select("id, xp_reward, parent_type, parent_id, order_index")
    .eq("id", id)
    .maybeSingle();
  if (unitErr || !unit) {
    return Response.json({ error: "unit_not_found" }, { status: 404 });
  }

  // Current progress row (may not exist yet)
  const { data: existing } = await admin
    .from("user_unit_progress")
    .select("quiz_attempts, quiz_score, status")
    .eq("user_id", user.id)
    .eq("unit_id", id)
    .maybeSingle();

  const attempts = (existing?.quiz_attempts ?? 0) + 1;
  const bestScore = Math.max(existing?.quiz_score ?? 0, parsed.data.score);
  const status = passed ? "completed" : "concept_done";

  await admin.from("user_unit_progress").upsert(
    {
      user_id: user.id,
      unit_id: id,
      status,
      variant_used: parsed.data.variant_used,
      quiz_score: bestScore,
      quiz_attempts: attempts,
      completed_at: passed ? new Date().toISOString() : null,
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: "user_id,unit_id" }
  );

  let xpAwarded = 0;
  let nextUnitId: string | null = null;
  let streakBefore = 0;
  let streakAfter = 0;
  let streakIsRecord = false;
  let streakChanged = false;

  if (passed) {
    // Only award XP once — check if this is the first time we're passing
    const alreadyCompleted =
      existing?.status === "completed" || existing?.status === "quiz_passed";

    // Load current profile snapshot (streak + xp)
    const { data: profile } = await admin
      .from("profiles")
      .select("total_xp, current_streak, longest_streak, last_active_date")
      .eq("id", user.id)
      .maybeSingle();

    streakBefore = profile?.current_streak ?? 0;

    // Streak update — one advance per day. Uses server-side ISO date; if we
    // switch to per-user timezones later, do the day math on the tz here.
    const today = new Date().toISOString().slice(0, 10);
    const last = profile?.last_active_date ?? null;
    if (last === today) {
      // Already active today; streak unchanged
      streakAfter = streakBefore;
    } else if (last && isYesterday(last, today)) {
      streakAfter = streakBefore + 1;
      streakChanged = true;
    } else {
      streakAfter = 1;
      streakChanged = true;
    }

    const longestBefore = profile?.longest_streak ?? 0;
    const newLongest = Math.max(longestBefore, streakAfter);
    streakIsRecord = streakAfter > longestBefore && streakAfter > 1;

    if (!alreadyCompleted) {
      xpAwarded = unit.xp_reward;
      await admin.from("xp_events").insert({
        user_id: user.id,
        source: "unit_complete",
        amount: xpAwarded,
        metadata: { unit_id: id },
      });
    }

    // One profile update covering xp + streak fields.
    await admin
      .from("profiles")
      .update({
        total_xp: (profile?.total_xp ?? 0) + xpAwarded,
        current_streak: streakAfter,
        longest_streak: newLongest,
        last_active_date: today,
      })
      .eq("id", user.id);

    // Unlock next unit in the same parent
    const { data: next } = await admin
      .from("units")
      .select("id")
      .eq("parent_type", unit.parent_type)
      .eq("parent_id", unit.parent_id)
      .eq("is_active", true)
      .gt("order_index", unit.order_index)
      .order("order_index", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (next) {
      nextUnitId = next.id as string;
      await admin.from("user_unit_progress").upsert(
        {
          user_id: user.id,
          unit_id: nextUnitId,
          status: "available",
          last_seen_at: new Date().toISOString(),
        },
        { onConflict: "user_id,unit_id", ignoreDuplicates: true }
      );
    }
  }

  return Response.json({
    passed,
    score: parsed.data.score,
    best_score: bestScore,
    attempts,
    xp_awarded: xpAwarded,
    next_unit_id: nextUnitId,
    streak: {
      before: streakBefore,
      after: streakAfter,
      changed: streakChanged,
      is_new_record: streakIsRecord,
    },
  });
}

// Local day-arithmetic helper. Given two ISO-date strings (YYYY-MM-DD), returns
// true iff `a` is exactly one calendar day before `b`.
function isYesterday(a: string, b: string): boolean {
  const da = new Date(`${a}T00:00:00Z`).getTime();
  const db = new Date(`${b}T00:00:00Z`).getTime();
  return db - da === 86_400_000;
}
