import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// GET /api/leaderboard/top?limit=10
// All-time leaderboard by total_xp. Returns:
//   - top: [{ rank, id, username, display_name, avatar_url, total_xp }]
//   - me: { rank, xp } — where the caller sits (rank null if 0 XP)
//
// Note: this is intentionally the "all-time" board. We may add weekly/monthly
// scopes later; for now one board keeps the surface simple.

export async function GET(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;

  const url = new URL(req.url);
  const limitParam = Number.parseInt(url.searchParams.get("limit") ?? "10", 10);
  const limit = Math.min(Math.max(1, Number.isFinite(limitParam) ? limitParam : 10), 50);

  const admin = supabaseAdmin();

  const [topRes, meRes] = await Promise.all([
    admin
      .from("profiles")
      .select("id, username, display_name, avatar_url, total_xp")
      .gt("total_xp", 0)
      .order("total_xp", { ascending: false })
      .limit(limit),
    admin
      .from("profiles")
      .select("total_xp")
      .eq("id", user.id)
      .maybeSingle(),
  ]);

  if (topRes.error) {
    return Response.json(
      { error: "leaderboard_failed", detail: topRes.error.message },
      { status: 500 }
    );
  }

  const myXp = meRes.data?.total_xp ?? 0;
  let myRank: number | null = null;
  if (myXp > 0) {
    const { count: higherCount } = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .gt("total_xp", myXp);
    myRank = (higherCount ?? 0) + 1;
  }

  const top = (topRes.data ?? []).map((row, i) => ({
    rank: i + 1,
    id: row.id,
    username: row.username ?? "learner",
    display_name: row.display_name ?? row.username ?? "learner",
    avatar_url: row.avatar_url ?? null,
    total_xp: row.total_xp ?? 0,
    is_me: row.id === user.id,
  }));

  return Response.json({
    top,
    me: {
      id: user.id,
      xp: myXp,
      rank: myRank,
    },
  });
}
