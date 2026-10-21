// Batch background removal via fal.ai's rembg.
// Reads every PNG in `--dir`, uploads inline (base64 data URI), polls the
// queue endpoint, downloads the transparent result, overwrites the original.
//
// Usage:
//   node fal-rembg-batch.mjs --dir=path/to/pngs
//
// Env: FAL_API_KEY read from apps/web/.env.local.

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
const FAL_KEY = readVar("FAL_API_KEY");
if (!FAL_KEY) {
  console.error("Missing FAL_API_KEY in apps/web/.env.local");
  process.exit(1);
}

const args = process.argv.slice(2);
const argMap = Object.fromEntries(
  args.map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? true];
  })
);

const dir = argMap.dir;
if (!dir) {
  console.error("--dir=<path> is required");
  process.exit(1);
}

const files = (await fs.readdir(dir))
  .filter((f) => f.toLowerCase().endsWith(".png"))
  .filter((f) => !argMap.only || f.includes(argMap.only))
  .sort();

console.log(`Processing ${files.length} PNGs in ${dir}...\n`);

async function submit(dataUri) {
  const res = await fetch("https://queue.fal.run/fal-ai/imageutils/rembg", {
    method: "POST",
    headers: {
      Authorization: `Key ${FAL_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ image_url: dataUri }),
  });
  if (!res.ok) throw new Error(`submit ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

async function poll(statusUrl) {
  for (let i = 0; i < 60; i++) {
    // No sleeps — fal usually completes in 2-4s, we hit status ~1s per loop naturally
    const res = await fetch(statusUrl, {
      headers: { Authorization: `Key ${FAL_KEY}` },
    });
    if (!res.ok) throw new Error(`poll ${res.status}`);
    const data = await res.json();
    if (data.status === "COMPLETED") return data;
    if (data.status === "IN_PROGRESS" || data.status === "IN_QUEUE") {
      await new Promise((r) => setTimeout(r, 1500));
      continue;
    }
    throw new Error(`unexpected status: ${data.status}: ${JSON.stringify(data).slice(0, 200)}`);
  }
  throw new Error("timeout polling fal");
}

async function fetchResult(responseUrl) {
  const res = await fetch(responseUrl, {
    headers: { Authorization: `Key ${FAL_KEY}` },
  });
  if (!res.ok) throw new Error(`result ${res.status}`);
  return res.json();
}

async function processOne(file) {
  const p = path.join(dir, file);
  const buf = await fs.readFile(p);
  const dataUri = `data:image/png;base64,${buf.toString("base64")}`;

  console.log(`[${file}] submitting...`);
  const submitted = await submit(dataUri);
  const statusUrl = submitted.status_url;
  const responseUrl = submitted.response_url;
  if (!statusUrl) throw new Error(`no status_url in submit response`);

  await poll(statusUrl);
  const result = await fetchResult(responseUrl);
  const imgUrl = result?.image?.url;
  if (!imgUrl) throw new Error(`no image url in result: ${JSON.stringify(result).slice(0, 200)}`);

  const imgRes = await fetch(imgUrl);
  if (!imgRes.ok) throw new Error(`fetch result img ${imgRes.status}`);
  const outBuf = Buffer.from(await imgRes.arrayBuffer());
  await fs.writeFile(p, outBuf);
  console.log(`[${file}] ✓ (${(outBuf.length / 1024).toFixed(1)}KB)`);
}

// Run 4 in parallel — fal handles small concurrency fine.
const concurrency = 4;
let cursor = 0;
const results = [];

async function worker() {
  while (cursor < files.length) {
    const idx = cursor++;
    try {
      await processOne(files[idx]);
      results.push({ file: files[idx], ok: true });
    } catch (err) {
      results.push({ file: files[idx], ok: false, err: err?.message ?? String(err) });
      console.error(`[${files[idx]}] ✗ ${err?.message ?? err}`);
    }
  }
}

await Promise.all(Array.from({ length: concurrency }, worker));

const ok = results.filter((r) => r.ok).length;
const fail = results.filter((r) => !r.ok);
console.log(`\ndone: ${ok}/${files.length} succeeded, ${fail.length} failed`);
if (fail.length) {
  for (const f of fail) console.error(`  ${f.file}: ${f.err}`);
  process.exit(1);
}
