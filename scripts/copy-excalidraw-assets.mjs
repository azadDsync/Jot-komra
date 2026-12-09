import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();

const prodDir = path.join(
  rootDir,
  "node_modules",
  "@excalidraw",
  "excalidraw",
  "dist",
  "prod",
);
const sourceFontsDir = path.join(prodDir, "fonts");
const targetFontsDir = path.join(
  rootDir,
  "public",
  "excalidraw-assets",
  "fonts",
);

if (fs.existsSync(sourceFontsDir)) {
  fs.mkdirSync(path.dirname(targetFontsDir), { recursive: true });
  fs.cpSync(sourceFontsDir, targetFontsDir, { recursive: true, force: true });
  console.log(`[komra] Copied Excalidraw fonts to ${targetFontsDir}`);
} else {
  console.warn(
    `[komra] Excalidraw fonts not found at ${sourceFontsDir}. Skipping copy.`,
  );
}

// Copy Excalidraw's font-subsetting Web Worker and its relative chunk dependencies
// so Turbopack can load it as a same-origin module worker in dev and prod.
const workerEntryName = "subset-worker.chunk.js";
const targetWorkerDir = path.join(
  rootDir,
  "public",
  "excalidraw-assets",
  "worker",
);

if (fs.existsSync(path.join(prodDir, workerEntryName))) {
  fs.mkdirSync(targetWorkerDir, { recursive: true });
  const visited = new Set();
  const queue = [workerEntryName];
  const relImportRe = /(?:import|from)\s*["'](\.[^"']+\.js)["']/g;

  while (queue.length > 0) {
    const fileName = queue.shift();
    if (!fileName || visited.has(fileName)) continue;
    visited.add(fileName);

    const src = path.join(prodDir, fileName);
    if (!fs.existsSync(src)) continue;

    fs.copyFileSync(src, path.join(targetWorkerDir, fileName));
    const content = fs.readFileSync(src, "utf8");
    for (const match of content.matchAll(relImportRe)) {
      const dep = match[1].replace(/^\.\//, "");
      if (!visited.has(dep)) queue.push(dep);
    }
  }
  console.log(
    `[komra] Copied Excalidraw subset worker (${visited.size} files) to ${targetWorkerDir}`,
  );
}

const sqlDistDir = path.join(rootDir, "node_modules", "sql.js", "dist");
const targetSqlDir = path.join(rootDir, "public", "sql-wasm");
const wasmFiles = ["sql-wasm-browser.wasm", "sql-wasm.wasm"];

if (fs.existsSync(sqlDistDir)) {
  fs.mkdirSync(targetSqlDir, { recursive: true });
  for (const fileName of wasmFiles) {
    const src = path.join(sqlDistDir, fileName);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(targetSqlDir, fileName));
    }
  }
  console.log(`[komra] Copied sql.js wasm assets to ${targetSqlDir}`);
}

const pdfRootDir = path.join(rootDir, "node_modules", "pdfjs-dist");
const pdfWorkerSrc = path.join(pdfRootDir, "build", "pdf.worker.min.mjs");
const targetPdfDir = path.join(rootDir, "public", "pdfjs");

if (fs.existsSync(pdfWorkerSrc)) {
  fs.mkdirSync(targetPdfDir, { recursive: true });
  fs.copyFileSync(pdfWorkerSrc, path.join(targetPdfDir, "pdf.worker.min.mjs"));

  for (const assetDir of ["wasm", "iccs", "cmaps", "standard_fonts"]) {
    const srcDir = path.join(pdfRootDir, assetDir);
    if (fs.existsSync(srcDir)) {
      fs.cpSync(srcDir, path.join(targetPdfDir, assetDir), {
        recursive: true,
        force: true,
      });
    }
  }
  console.log(
    `[komra] Copied PDF.js worker, wasm, iccs, cmaps & fonts to ${targetPdfDir}`,
  );
}
