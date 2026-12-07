# Komra

An open-source, offline-first visual learning workspace combining structured rich-text documents, infinite whiteboard canvases, and FSRS spaced-repetition flashcards — built to deploy completely free as a static app on **Cloudflare Pages**.

## Features

- **AFFiNE-Inspired Workspace Shell**: Collapsible & resizable left sidebar with Favorites, Organize (Folders + drag-and-drop), and Others (Trash with restore/empty, Import, and free Templates), inline renaming, quick-filter search (`Ctrl/⌘ + K`), and Light / Dark / System themes.
- **Universal Offline Importer**: Client-side import for Anki decks (`.apkg` SQLite packages & `.txt`/`.csv`), Notion exports (`.zip`), Obsidian vaults (`.zip`), Markdown (`.md` & media `.zip`), HTML (`.html`), Excalidraw scenes (`.excalidraw`), and Komra JSON snapshots.
- **Trash & Recovery**: Deleted items and folders move safely to Trash with one-click Undo, Restore, Delete Forever, and Empty Trash.
- **Text Notes (`Page` | `Split` | `Edgeless Canvas`)**: Rich block editor powered by BlockNote with `/` slash commands, drag handles, offline image pasting, and an AFFiNE-style top mode switcher to sketch on an Excalidraw canvas side-by-side or full-screen.
- **Canvas Notes**: Isolated full-viewport Excalidraw whiteboards per page ID with debounced local auto-save for elements, viewport/tool state, and pasted image files.
- **Flashcard Decks (FSRS Spaced Repetition)**: Create, edit, search, and study Front/Back flashcards with an interactive flip-card mode and **Again / Hard / Good / Easy** recall scheduling powered by `ts-fsrs`.
- **100% Local-First Persistence & Backup**: Stored entirely in your browser's `IndexedDB` via `Dexie`, with one-click JSON workspace export and import inside **Settings → Storage & Backup**.

## Open-Source Stack (Commercially Permissive)

- **Next.js (App Router, Static Export)** & **TypeScript** — MIT
- **@excalidraw/excalidraw** — MIT
- **@blocknote/core**, **@blocknote/react**, **@blocknote/mantine** — MPL-2.0
- **dexie** & **dexie-react-hooks** — Apache 2.0
- **ts-fsrs** — MIT
- **lucide-react** — ISC

## Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Free Production Deployment on Cloudflare Pages

Komra exports purely static HTML/CSS/JS to `out/` (`output: "export"` in `next.config.ts`) and requires zero backend servers, databases, or paid tiers.

1. Push this repository to GitHub or GitLab.
2. In the **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**:
   - **Framework preset**: `Next.js (Static HTML Export)` (or `None`)
   - **Build command**: `npm run build`
   - **Build output directory**: `out`
3. Deploy — `prebuild` automatically copies self-hosted Excalidraw font assets into `public/excalidraw-assets/fonts/`, and Next.js outputs the complete static bundle into `out/`.
4. Alternatively, deploy directly from CLI with Wrangler:
   ```bash
   npm run build
   npx wrangler pages deploy out --project-name=komra
   ```

## License

MIT — see [LICENSE](./LICENSE).
