import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// GET /api/units/[id]/quiz
// Returns all quiz questions for a unit, ordered by order_index.
// Pre-translated i18n so no Opus call. Ligt endpoint.

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;

  const { id } = await ctx.params;

  const { data, error } = await supabaseAdmin()
    .from("unit_quiz_questions")
    .select("id, question_i18n, choices, correct_index, explanation_i18n, order_index, difficulty")
    .eq("unit_id", id)
    .order("order_index", { ascending: true });

  if (error) {
    return Response.json({ error: "quiz_fetch_failed", detail: error.message }, { status: 500 });
  }

  return Response.json({ questions: data ?? [] });
}
