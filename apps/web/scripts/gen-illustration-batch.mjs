// Reusable Suno illustration generator.
// Reads a JSON batch spec from stdin OR from --spec-file, generates all
// illustrations to the given out-dir in parallel via Imagen 4 Fast.
//
// Spec format:
//   { style: "...", subjects: [{ key, subject, aspectRatio?, styleOverride? }, ...] }
//
// Usage:
//   node gen-illustration-batch.mjs --spec-file=path/to/spec.json --out=path/to/dir
//   cat spec.json | node gen-illustration-batch.mjs --out=path/to/dir

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";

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

let specJson;
if (argMap["spec-file"]) {
  specJson = await fs.readFile(argMap["spec-file"], "utf8");
} else {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  specJson = Buffer.concat(chunks).toString("utf8");
}
const spec = JSON.parse(specJson);
const STYLE = spec.style ?? "";
const SUBJECTS = spec.subjects ?? [];

await fs.mkdir(outDir, { recursive: true });

const MODEL = argMap.model ?? "imagen-4.0-fast-generate-001";
const URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:predict?key=${KEY}`;

async function generateOne({ key, subject, aspectRatio, styleOverride }) {
  const style = styleOverride ?? STYLE;
  const prompt = style ? `${subject}. Style: ${style}.` : subject;
  const target = path.join(outDir, `${key}.png`);
  // Skip if already generated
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
      instances: [{ prompt }],
      parameters: {
        sampleCount: 1,
        aspectRatio: aspectRatio ?? "1:1",
        personGeneration: "allow_adult",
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
  await fs.writeFile(target, Buffer.from(b64, "base64"));
  console.log(`[${key}] saved -> ${target}`);
  return target;
}

console.log(`Generating ${SUBJECTS.length} illustrations to ${outDir}...\n`);

// Batch in parallel — Imagen 4 fast handles it fine.
const results = await Promise.allSettled(SUBJECTS.map(generateOne));
const ok = results.filter((r) => r.status === "fulfilled").length;
const fail = results.filter((r) => r.status === "rejected");
console.log(`\ndone: ${ok} succeeded, ${fail.length} failed`);
for (const f of fail) console.error(f.reason?.message ?? f.reason);
if (fail.length) process.exit(1);
