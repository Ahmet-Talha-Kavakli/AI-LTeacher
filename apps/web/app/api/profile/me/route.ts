import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// GET /api/profile/me
// Returns the current user's profile card payload for the Profile tab:
//   - identity: username, display_name, avatar_url, native_language
//   - stats: total_xp, current_streak, longest_streak
//   - derived: rank (position in the total_xp leaderboard), trophies (units passed)
//
// Rank is computed via a `count(*)` of profiles with strictly higher xp; O(1)
// index scan via profiles_xp_idx, cheap enough to do live.

export async function GET(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;

  const admin = supabaseAdmin();

  const [profileRes, rankRes, trophiesRes, primaryLangRes] = await Promise.all([
    admin
      .from("profiles")
      .select("username, display_name, avatar_url, total_xp, current_streak, longest_streak, last_active_date, subscription_tier, native_language")
      .eq("id", user.id)
      .maybeSingle(),
    admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .gt("total_xp", 0)
      .filter("id", "not.eq", user.id),
    admin
      .from("user_unit_progress")
      .select("unit_id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .in("status", ["quiz_passed", "completed"]),
    admin
      .from("user_languages")
      .select("language, accent, current_level")
      .eq("user_id", user.id)
      .eq("is_primary", true)
      .maybeSingle(),
  ]);

  const profile = profileRes.data;
  const myXp = profile?.total_xp ?? 0;

  // Only rank users with any XP; rest are unranked
  let rank: number | null = null;
  if (myXp > 0) {
    const { count: higherCount } = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .gt("total_xp", myXp);
    rank = (higherCount ?? 0) + 1;
  }

  const email = (user as { email?: string | null }).email ?? null;
  const usernameFallback = email ? email.split("@")[0].slice(0, 20) : "learner";

  return Response.json({
    id: user.id,
    email,
    username: profile?.username ?? usernameFallback,
    display_name:
      profile?.display_name ?? profile?.username ?? usernameFallback,
    avatar_url: profile?.avatar_url ?? null,
    subscription_tier: profile?.subscription_tier ?? "free",
    native_language: profile?.native_language ?? null,
    stats: {
      total_xp: myXp,
      current_streak: profile?.current_streak ?? 0,
      longest_streak: profile?.longest_streak ?? 0,
      last_active_date: profile?.last_active_date ?? null,
      rank,
      trophies: trophiesRes.count ?? 0,
    },
    primary_language: primaryLangRes.data
      ? {
          language: primaryLangRes.data.language,
          accent: primaryLangRes.data.accent,
          current_level: primaryLangRes.data.current_level,
        }
      : null,
  });
}
