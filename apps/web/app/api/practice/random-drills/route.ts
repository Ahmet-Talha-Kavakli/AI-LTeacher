import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// GET /api/practice/random-drills?limit=10
// Returns N random drill prompts sourced from the user's completed / quiz-passed
// units. Powers the "Vocab review" mode in the Practice tab — the learner sees
// mixed drills across everything they've unlocked, weighted toward NEWLY passed
// units (the last 5 units get 2x sampling weight).
//
// Response shape:
//   { prompts: DrillPrompt[], from_unit_count: number }
// Each prompt carries `unit_id` so the mobile client can attribute correct
// answers back if we later want per-unit review stats.

type Prompt = {
  stem: string;
  expected_response: string;
  hint?: string;
  unit_id: string;
};

export async function GET(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;

  const url = new URL(req.url);
  const limit = Math.min(Math.max(1, Number.parseInt(url.searchParams.get("limit") ?? "10", 10)), 30);

  const admin = supabaseAdmin();

  // 1. Load user's completed/quiz-passed unit IDs.
  const { data: progress, error: pErr } = await admin
    .from("user_unit_progress")
    .select("unit_id, status, completed_at")
    .eq("user_id", user.id)
    .in("status", ["quiz_passed", "completed"])
    .order("completed_at", { ascending: false });

  if (pErr) {
    return Response.json({ error: "progress_lookup_failed", detail: pErr.message }, { status: 500 });
  }

  const unitIds = (progress ?? []).map((p) => p.unit_id);
  if (unitIds.length === 0) {
    return Response.json({ prompts: [], from_unit_count: 0 });
  }

  // Newer-first bias: the 5 most-recently-passed units get double weight in the
  // sample pool. Everything else is single-weight.
  const recent = new Set(unitIds.slice(0, 5));

  // 2. Fetch drill practice items from those units.
  const { data: items, error: iErr } = await admin
    .from("unit_practice_items")
    .select("unit_id, item_type, payload")
    .in("unit_id", unitIds)
    .eq("item_type", "drill");

  if (iErr) {
    return Response.json({ error: "drill_lookup_failed", detail: iErr.message }, { status: 500 });
  }

  // 3. Flatten drill payload → individual prompts, tagged with unit_id.
  const pool: Prompt[] = [];
  for (const item of items ?? []) {
    const payload = item.payload as { prompts?: Array<{ stem?: string; expected_response?: string; hint?: string }> } | null;
    const prompts = payload?.prompts ?? [];
    const weight = recent.has(item.unit_id) ? 2 : 1;
    for (const p of prompts) {
      if (!p?.stem || !p?.expected_response) continue;
      for (let i = 0; i < weight; i++) {
        pool.push({
          stem: p.stem,
          expected_response: p.expected_response,
          hint: p.hint,
          unit_id: item.unit_id,
        });
      }
    }
  }

  // 4. Shuffle + take the first N — but dedupe by stem so weighted duplicates
  // don't crowd the return list.
  const shuffled = pool.sort(() => Math.random() - 0.5);
  const seen = new Set<string>();
  const chosen: Prompt[] = [];
  for (const p of shuffled) {
    const key = p.stem.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    chosen.push(p);
    if (chosen.length >= limit) break;
  }

  return Response.json({
    prompts: chosen,
    from_unit_count: unitIds.length,
  });
}
