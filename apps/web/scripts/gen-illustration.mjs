// Suno illustration generator.
// Uses Imagen 4 Fast (Google Generative Language API) to produce consistent
// coral-and-cream illustrations for the app. Style prompt is prefixed to every
// subject to keep the whole set feeling like one illustrator's work.
//
// Usage:
//   node scripts/gen-illustration.mjs <out-dir>
//
// Reads GOOGLE_AUTH_TOKEN from apps/web/.env.local (the Gemini key).
// Falls back to GEMINI_API_KEY if set.

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, "../.env.local");
const env = await fs.readFile(envPath, "utf8").catch(() => "");
const readVar = (name) => {
  const line = env.split("\n").find((l) => l.startsWith(`${name}=`));
  return line ? line.slice(name.length + 1).trim() : "";
};
const KEY = readVar("GEMINI_API_KEY") || readVar("GOOGLE_AUTH_TOKEN");
if (!KEY) {
  console.error("Missing GEMINI_API_KEY / GOOGLE_AUTH_TOKEN in apps/web/.env.local");
  process.exit(1);
}

const outDir = process.argv[2] || "/tmp/suno-illustrations";
await fs.mkdir(outDir, { recursive: true });

// Consistent style guardrail — applied to every subject.
const STYLE = [
  "warm coral and cream color palette (accent #FF5A5F on ivory #FFFBF5 background)",
  "hand-drawn digital illustration, soft rounded shapes, playful but grown-up",
  "flat shading with subtle gradient warmth, minimal outlines",
  "centered subject on soft ivory background, no border, no text, no letters, no words",
  "cozy, inviting, aspirational — think Airbnb marketing illustration",
  "1:1 aspect ratio, subject fills 70% of the frame",
].join(", ");

const SUBJECTS = [
  {
    key: "is",
    subject:
      "a leather briefcase standing upright with a small green potted plant peeking out of one corner, warm office feel",
  },
  {
    key: "sinav",
    subject:
      "an academic mortarboard graduation cap with a gold tassel resting on a neat stack of three books",
  },
  {
    key: "seyahat",
    subject:
      "a stylized paper airplane leaving a soft cloud trail, sky blue and coral accents, dreamy",
  },
  {
    key: "yurtdisi",
    subject:
      "a small globe with two tiny vintage suitcases resting beside it, warm sunset gradient",
  },
  {
    key: "gunluk",
    subject:
      "two overlapping speech bubbles, one coral one cream, with tiny sparkle decorations, cozy conversation feel",
  },
  {
    key: "medya",
    subject:
      "a vintage film clapperboard next to a small bucket of popcorn, cinema night vibe",
  },
  {
    key: "komple",
    subject:
      "a warm stack of five open and closed books with a small lit candle beside them, library vibe",
  },
];

const MODEL = "imagen-4.0-fast-generate-001";
const URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:predict?key=${KEY}`;

async function generateOne({ key, subject }) {
  const prompt = `${subject}. Style: ${STYLE}.`;
  console.log(`[${key}] requesting...`);
  const res = await fetch(URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      instances: [{ prompt }],
      parameters: {
        sampleCount: 1,
        aspectRatio: "1:1",
        personGeneration: "dont_allow",
      },
    }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`[${key}] ${res.status}: ${err.slice(0, 300)}`);
  }
  const data = await res.json();
  const b64 =
    data?.predictions?.[0]?.bytesBase64Encoded ??
    data?.predictions?.[0]?.image?.imageBytes ??
    null;
  if (!b64) throw new Error(`[${key}] no image in response: ${JSON.stringify(data).slice(0, 200)}`);
  const filePath = path.join(outDir, `${key}.png`);
  await fs.writeFile(filePath, Buffer.from(b64, "base64"));
  console.log(`[${key}] saved -> ${filePath}`);
  return filePath;
}

console.log(`Generating ${SUBJECTS.length} illustrations to ${outDir}...\n`);

// Parallel — Imagen 4 fast handles concurrency fine at low volume.
const results = await Promise.allSettled(SUBJECTS.map(generateOne));
const ok = results.filter((r) => r.status === "fulfilled").length;
const fail = results.filter((r) => r.status === "rejected");
console.log(`\ndone: ${ok} succeeded, ${fail.length} failed`);
for (const f of fail) console.error(f.reason?.message ?? f.reason);
if (fail.length) process.exit(1);
