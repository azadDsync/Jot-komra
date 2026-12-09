import fs from "node:fs";
import path from "node:path";

const outDir = path.join(process.cwd(), "out");

if (!fs.existsSync(outDir)) {
  console.warn("[komra] out/ directory not found; skipping SW precache manifest.");
  process.exit(0);
}

const PRECACHE_PREFIXES = [
  "/_next/static/",
  "/excalidraw-assets/",
  "/sql-wasm/",
  "/pdfjs/pdf.worker.min.mjs",
  "/pdfjs/wasm/",
  "/pdfjs/iccs/",
  "/pdfjs/standard_fonts/",
];
const assets = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.isFile()) {
      const rel = "/" + path.relative(outDir, full).split(path.sep).join("/");
      if (PRECACHE_PREFIXES.some((prefix) => rel.startsWith(prefix))) {
        assets.push(rel);
      }
    }
  }
}

walk(outDir);
assets.sort();

const target = path.join(outDir, "sw-precache.json");
fs.writeFileSync(
  target,
  JSON.stringify(
    {
      version: new Date().toISOString(),
      assets,
    },
    null,
    2,
  ),
);

console.log(`[komra] Generated sw-precache.json with ${assets.length} assets.`);
