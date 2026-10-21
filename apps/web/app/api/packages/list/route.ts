import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// Returns all active packages (Hedef scenario_packs + Akademi cefr_levels)
// with i18n titles. Used by the onboarding package-select screen and
// (later) by the settings screen if the user wants to switch/add a track.
//
// Not gated by placement completion — a user may browse before placement.

type PackageRow = {
  track: "hedef" | "akademi";
  parent_type: "scenario_pack" | "cefr_level";
  id: string;
  code: string;
  title_i18n: Record<string, string>;
  description_i18n: Record<string, string>;
  order_index: number;
  recommended_for_motivations: string[];
  meta: {
    // hedef packs → target_duration_weeks
    // akademi levels → unit_count_target + cumulative_hours_estimate
    target_duration_weeks?: number;
    unit_count_target?: number;
    cumulative_hours_estimate?: number;
  };
};

export async function GET(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;

  const admin = supabaseAdmin();

  const [packsRes, levelsRes] = await Promise.all([
    admin
      .from("scenario_packs")
      .select(
        "id, code, title_i18n, description_i18n, order_index, target_duration_weeks, recommended_for_motivations"
      )
      .eq("is_active", true)
      .order("order_index", { ascending: true }),
    admin
      .from("cefr_levels")
      .select(
        "id, code, title_i18n, description_i18n, order_index, unit_count_target, cumulative_hours_estimate, recommended_for_motivations"
      )
      .eq("is_active", true)
      .order("order_index", { ascending: true }),
  ]);

  if (packsRes.error) {
    return Response.json({ error: "packs_fetch_failed", detail: packsRes.error.message }, { status: 500 });
  }
  if (levelsRes.error) {
    return Response.json(
      { error: "levels_fetch_failed", detail: levelsRes.error.message },
      { status: 500 }
    );
  }

  const packages: PackageRow[] = [
    ...(packsRes.data ?? []).map((p) => ({
      track: "hedef" as const,
      parent_type: "scenario_pack" as const,
      id: p.id,
      code: p.code,
      title_i18n: p.title_i18n as Record<string, string>,
      description_i18n: p.description_i18n as Record<string, string>,
      order_index: p.order_index,
      recommended_for_motivations: (p.recommended_for_motivations ?? []) as string[],
      meta: { target_duration_weeks: p.target_duration_weeks },
    })),
    ...(levelsRes.data ?? []).map((l) => ({
      track: "akademi" as const,
      parent_type: "cefr_level" as const,
      id: l.id,
      code: l.code,
      title_i18n: l.title_i18n as Record<string, string>,
      description_i18n: l.description_i18n as Record<string, string>,
      order_index: l.order_index,
      recommended_for_motivations: (l.recommended_for_motivations ?? []) as string[],
      meta: {
        unit_count_target: l.unit_count_target,
        cumulative_hours_estimate: l.cumulative_hours_estimate,
      },
    })),
  ];

  return Response.json({ packages });
}
