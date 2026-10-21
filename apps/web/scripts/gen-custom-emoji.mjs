// Suno custom emoji generator.
// Produces Apple-emoji-style icons using Gemini 2.5 Flash Image (or Imagen 4)
// on transparent background. Each subject is rendered as a small, iconic,
// vibrant illustration meant to be displayed at 24-56pt — like a native
// emoji, not a big illustration.
//
// Usage:
//   node gen-custom-emoji.mjs --spec-file=path/to/spec.json --out=path/to/dir
//
// Env: reads GOOGLE_AUTH_TOKEN (or GEMINI_API_KEY) from apps/web/.env.local.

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

const args = process.argv.slice(2);
const argMap = Object.fromEntries(
  args.map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? true];
  })
);

const outDir = argMap.out;
if (!outDir) {
  console.error("--out=<dir> is required");
  process.exit(1);
}

const spec = JSON.parse(await fs.readFile(argMap["spec-file"], "utf8"));
await fs.mkdir(outDir, { recursive: true });

// The shared style directive applied to every icon. The goal is Apple-emoji
// quality: 3D, glossy, vibrant natural colors, isolated, transparent bg.
const STYLE = spec.style ?? [
  "3D Apple-emoji-style icon rendering",
  "glossy vibrant natural colors (not monotone) — use the subject's real-world colors, saturated and lively",
  "isolated single subject centered on a fully transparent background",
  "no background color, no ground shadow, no other objects, no scenery",
  "clear iconic silhouette readable at small sizes",
  "subtle rim highlight and soft dimensional shading",
  "playful yet grown-up, like a modern iOS emoji but original",
  "1:1 aspect ratio, subject fills 75% of the frame, centered",
  "high-resolution PNG suitable for use as an app emoji"
].join(", ");

const MODEL = argMap.model ?? "gemini-2.5-flash-image";
const URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${KEY}`;

async function generateOne({ key, subject, styleOverride }) {
  const style = styleOverride ?? STYLE;
  const prompt = `Render a single ${subject}. Style: ${style}. IMPORTANT: transparent background (alpha channel), NO solid colored background rectangle, NO ivory background, NO white background — pure alpha transparency around the subject.`;
  const target = path.join(outDir, `${key}.png`);
  try {
    await fs.access(target);
    console.log(`[${key}] skip (exists)`);
    return target;
  } catch {}
  console.log(`[${key}] requesting...`);
  const res = await fetch(URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        responseModalities: ["Image"],
      },
    }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`[${key}] ${res.status}: ${err.slice(0, 400)}`);
  }
  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts ?? [];
  const imgPart = parts.find((p) => p?.inlineData?.data);
  if (!imgPart) {
    throw new Error(`[${key}] no image in response: ${JSON.stringify(data).slice(0, 300)}`);
  }
  await fs.writeFile(target, Buffer.from(imgPart.inlineData.data, "base64"));
  console.log(`[${key}] saved -> ${target}`);
  return target;
}

console.log(`Generating ${spec.subjects.length} custom emoji to ${outDir}...\n`);

// Sequential to avoid rate limits (Gemini 2.5 Flash Image caps are tighter).
const results = [];
for (const s of spec.subjects) {
  try {
    const r = await generateOne(s);
    results.push({ key: s.key, ok: true, path: r });
  } catch (err) {
    results.push({ key: s.key, ok: false, err: err?.message ?? String(err) });
    console.error(err?.message ?? err);
  }
}

const ok = results.filter((r) => r.ok).length;
const fail = results.filter((r) => !r.ok);
console.log(`\ndone: ${ok} succeeded, ${fail.length} failed`);
for (const f of fail) console.error(`  ${f.key}: ${f.err}`);
if (fail.length) process.exit(1);
