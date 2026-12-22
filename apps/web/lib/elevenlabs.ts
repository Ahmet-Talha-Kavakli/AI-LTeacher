import type { AccentCode, LanguageCode } from "@ailt/shared";

const ELEVENLABS_API = "https://api.elevenlabs.io/v1";

// Per-accent voice id mapping. Replace with curated ElevenLabs voice ids in production.
// The mobile app never sees the API key — it gets a short-lived conversation token instead.
export const ACCENT_VOICE_IDS: Record<AccentCode, string | undefined> = {
  "en-US": process.env.ELEVENLABS_VOICE_EN_US,
  "en-GB": process.env.ELEVENLABS_VOICE_EN_GB,
  "en-SCT": process.env.ELEVENLABS_VOICE_EN_SCT,
  "en-AU": process.env.ELEVENLABS_VOICE_EN_AU,
  "es-ES": process.env.ELEVENLABS_VOICE_ES_ES,
  "es-MX": process.env.ELEVENLABS_VOICE_ES_MX,
  "de-DE": process.env.ELEVENLABS_VOICE_DE_DE,
  "de-AT": process.env.ELEVENLABS_VOICE_DE_AT,
};

export const AGENT_IDS: Partial<Record<LanguageCode, string>> = {
  en: process.env.ELEVENLABS_AGENT_EN,
  es: process.env.ELEVENLABS_AGENT_ES,
  de: process.env.ELEVENLABS_AGENT_DE,
};

/**
 * Mint a short-lived conversation token that lets the mobile client open a
 * WebRTC session with an ElevenLabs agent without ever seeing the API key.
 * (The React Native SDK rejects WebSocket signed URLs.)
 */
export async function getConversationToken(agentId: string): Promise<string> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY missing");

  const res = await fetch(
    `${ELEVENLABS_API}/convai/conversation/token?agent_id=${encodeURIComponent(agentId)}`,
    { headers: { "xi-api-key": apiKey } },
  );

  if (!res.ok) {
    throw new Error(`elevenlabs conversation token failed: ${res.status} ${await res.text()}`);
  }

  const data = (await res.json()) as { token: string };
  return data.token;
}
