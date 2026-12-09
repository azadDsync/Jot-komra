import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../out");
const port = Number(process.env.PORT ?? 3000);
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".woff2": "font/woff2",
};

if (!existsSync(root)) {
  throw new Error("Static export not found. Run `npm run build` first.");
}

function resolveFile(pathname) {
  const decodedPath = decodeURIComponent(pathname);
  const requestedPath = path.resolve(root, `.${decodedPath}`);
  if (requestedPath !== root && !requestedPath.startsWith(`${root}${path.sep}`)) {
    return null;
  }

  const candidates = path.extname(requestedPath)
    ? [requestedPath]
    : [
        `${requestedPath}.html`,
        path.join(requestedPath, "index.html"),
      ];
  return candidates.find(
    (candidate) => existsSync(candidate) && statSync(candidate).isFile(),
  );
}

const server = createServer((request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }

  let pathname;
  try {
    pathname = new URL(request.url ?? "/", `http://127.0.0.1:${port}`).pathname;
  } catch {
    response.writeHead(400).end();
    return;
  }

  let file;
  try {
    file = resolveFile(pathname);
  } catch (error) {
    if (error instanceof URIError) {
      response.writeHead(400).end();
      return;
    }
    throw error;
  }

  if (!file) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
    return;
  }

  response.writeHead(200, {
    "Content-Type":
      mimeTypes[path.extname(file)] ?? "application/octet-stream",
  });
  if (request.method === "HEAD") {
    response.end();
    return;
  }
  createReadStream(file).pipe(response);
});

server.listen(port, "127.0.0.1");
