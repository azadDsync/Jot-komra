import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();

const sourceFontsDir = path.join(
  rootDir,
  "node_modules",
  "@excalidraw",
  "excalidraw",
  "dist",
  "prod",
  "fonts",
);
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
