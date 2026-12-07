module.exports = function excalidrawSubsetWorkerLoader() {
  return [
    "export const WorkerUrl =",
    '  typeof window !== "undefined"',
    '    ? new URL("/excalidraw-assets/worker/subset-worker.chunk.js", window.location.origin)',
    "    : undefined;",
    "",
  ].join("\n");
};
