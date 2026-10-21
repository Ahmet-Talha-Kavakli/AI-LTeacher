import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// GET /api/units/[id]/practice
// Returns all practice items for a unit. Payload shape varies by item_type
// (drill, conversation_role, reading_task, writing_task, listening) — mobile
// renders each accordingly.

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;

  const { id } = await ctx.params;

  // Fetch caller's tier to filter locked items client-side
  const { data: profile } = await supabaseAdmin()
    .from("profiles")
    .select("subscription_tier")
    .eq("id", user.id)
    .maybeSingle();
  const tier = profile?.subscription_tier ?? "free";

  const { data, error } = await supabaseAdmin()
    .from("unit_practice_items")
    .select("id, item_type, payload, required_tier, min_track_variant, order_index")
    .eq("unit_id", id)
    .order("order_index", { ascending: true });

  if (error) {
    return Response.json(
      { error: "practice_fetch_failed", detail: error.message },
      { status: 500 }
    );
  }

  const items = (data ?? []).map((item) => ({
    ...item,
    is_unlocked: tierMeetsRequired(tier, item.required_tier),
  }));

  return Response.json({ items, tier });
}

function tierMeetsRequired(
  tier: string,
  required: "free" | "plus" | "pro"
): boolean {
  const order: Record<string, number> = { free: 0, plus: 1, pro: 2 };
  return (order[tier] ?? 0) >= (order[required] ?? 0);
}
