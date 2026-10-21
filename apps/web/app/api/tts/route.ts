import { NextRequest } from "next/server";
import { z } from "zod";
import crypto from "node:crypto";
import { requireUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 30;

// POST /api/tts
// Body: { text: string, accent?: string, model?: string }
//
// Returns a public URL to an ElevenLabs-generated MP3 of the text. Cached in
// the `tts-cache` Supabase Storage bucket by a hash of (text + voice_id) so
// repeat plays cost nothing.
//
// Auth: any authenticated user. Rate-limited generously (~30 misses/min) since
// cache hits are free — most plays should hit cache.

const Body = z.object({
  text: z.string().min(1).max(1200),
  accent: z.string().optional(), // "en-US", "en-GB", "en-SCT", "en-AU"
  model: z.string().optional(),
});

type Payload = z.infer<typeof Body>;

const BUCKET = "tts-cache";

function voiceIdForAccent(accent?: string): { id: string; label: string } | null {
  const table: Record<string, { env: string; label: string }> = {
    "en-US": { env: "ELEVENLABS_VOICE_EN_US", label: "en-US" },
    "en-GB": { env: "ELEVENLABS_VOICE_EN_GB", label: "en-GB" },
    "en-SCT": { env: "ELEVENLABS_VOICE_EN_SCT", label: "en-SCT" },
    "en-AU": { env: "ELEVENLABS_VOICE_EN_AU", label: "en-AU" },
    "es-ES": { env: "ELEVENLABS_VOICE_ES_ES", label: "es-ES" },
    "es-MX": { env: "ELEVENLABS_VOICE_ES_MX", label: "es-MX" },
    "de-DE": { env: "ELEVENLABS_VOICE_DE_DE", label: "de-DE" },
    "de-AT": { env: "ELEVENLABS_VOICE_DE_AT", label: "de-AT" },
  };
  const chosen = table[accent ?? "en-US"] ?? table["en-US"];
  const id = process.env[chosen.env];
  return id ? { id, label: chosen.label } : null;
}

function normalize(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

function cachePath(text: string, voiceId: string, model: string): string {
  const key = crypto
    .createHash("sha256")
    .update(`${voiceId}:${model}:${normalize(text)}`)
    .digest("hex")
    .slice(0, 24);
  return `${key}.mp3`;
}

async function elevenLabsSynthesize(
  text: string,
  voiceId: string,
  model: string
): Promise<Buffer> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("ELEVENLABS_API_KEY missing");
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
    {
      method: "POST",
      headers: {
        "xi-api-key": key,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text,
        model_id: model,
        voice_settings: { stability: 0.5, similarity_boost: 0.7 },
      }),
    }
  );
  if (!res.ok) {
    const err = await res.text().catch(() => "");
    throw new Error(`ElevenLabs ${res.status}: ${err.slice(0, 200)}`);
  }
  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
}

export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: "bad_body", details: parsed.error.format() },
      { status: 400 }
    );
  }
  const { text, accent, model = "eleven_multilingual_v2" } = parsed.data as Payload;

  const voice = voiceIdForAccent(accent);
  if (!voice) {
    return Response.json({ error: "voice_not_configured" }, { status: 501 });
  }

  const path = cachePath(text, voice.id, model);
  const admin = supabaseAdmin();

  // 1. Check cache
  const { data: publicData } = admin.storage.from(BUCKET).getPublicUrl(path);
  const publicUrl = publicData.publicUrl;

  // HEAD probe to see if object exists
  const head = await fetch(publicUrl, { method: "HEAD" });
  if (head.ok && head.headers.get("content-length") !== "0") {
    return Response.json({ url: publicUrl, cached: true, voice: voice.label });
  }

  // 2. Cache miss — synthesize + upload
  let audio: Buffer;
  try {
    audio = await elevenLabsSynthesize(text, voice.id, model);
  } catch (err) {
    console.error("tts synthesize failed", err);
    return Response.json(
      { error: "synthesize_failed", detail: err instanceof Error ? err.message : String(err) },
      { status: 502 }
    );
  }

  const { error: upErr } = await admin.storage
    .from(BUCKET)
    .upload(path, audio, {
      contentType: "audio/mpeg",
      upsert: true,
      cacheControl: "public, max-age=31536000, immutable",
    });
  if (upErr) {
    console.error("tts upload failed", upErr);
    return Response.json({ error: "upload_failed", detail: upErr.message }, { status: 500 });
  }

  return Response.json({ url: publicUrl, cached: false, voice: voice.label });
}
