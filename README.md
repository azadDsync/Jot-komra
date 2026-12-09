# Jot Komra

An open-source, offline-first visual learning workspace combining structured rich-text documents, infinite whiteboard canvases, and FSRS spaced-repetition flashcards — built to deploy completely free as a static app on **Cloudflare Pages**.

## Features

- **AFFiNE-Inspired Workspace Shell**: Collapsible & resizable left sidebar with Favorites, Organize (Folders + drag-and-drop), and Others (Trash with restore/empty, Import, and free Templates), inline renaming, quick-filter search (`Ctrl/⌘ + K`), and Light / Dark / System themes.
- **Universal Offline Importer**: Client-side import for Anki decks (`.apkg` SQLite packages & `.txt`/`.csv`), Notion exports (`.zip`), Obsidian vaults (`.zip`), Markdown (`.md` & media `.zip`), HTML (`.html`), Excalidraw scenes (`.excalidraw`), and Jot Komra JSON snapshots.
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

Open [http://localhost:3000](http://localhost:3000) for the public landing
page, or [http://localhost:3000/app](http://localhost:3000/app) for the
workspace.

For a production-like local preview after building, run `npm start`; it serves
the static `out/` export at `http://localhost:3000`.

Run validation locally:

```bash
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

GitHub Actions runs lint, unit tests, the production build, and Chromium browser
tests on pushes and pull requests. The app uses browser IndexedDB,
Web Workers, and service workers; browser compatibility should be checked on the
devices and browsers you plan to support.

The production dependency audit currently reports high-severity issues in
transitive packages pulled in through the installed Excalidraw/Mermaid/KaTeX
tree. CI reports these without blocking deploys because npm currently proposes
a breaking Excalidraw downgrade as its automatic fix; review the audit output
and recheck upstream releases before treating those advisories as resolved.

## Free Production Deployment on Cloudflare Pages

Jot Komra exports purely static HTML/CSS/JS to `out/` (`output: "export"` in `next.config.ts`) and requires zero backend servers, databases, or paid tiers.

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

## Search indexing and Google services

The static site includes crawlable About, Privacy, and Terms pages plus
`/robots.txt` and `/sitemap.xml`. These help search engines discover the public
pages, but indexing and search ranking are controlled by each search engine and
cannot be guaranteed.

Set these variables in the Cloudflare Pages project under **Settings →
Environment variables** and rebuild:

- `NEXT_PUBLIC_SITE_URL`: the canonical public origin. It defaults to
  `https://jot.komra.in`; change it if your production domain is different.
- `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`: the verification token shown by
  Google Search Console for your URL-prefix property. Leave unset if you do not
  use Search Console verification.
- `NEXT_PUBLIC_GA_MEASUREMENT_ID`: your Google Analytics 4 measurement ID
  (format `G-...`). Leave unset to disable Analytics entirely.

After deploying, add `https://jot.komra.in` (or your configured canonical URL)
to [Google Search Console](https://search.google.com/search-console), verify
ownership with the meta-tag method, and submit
`https://jot.komra.in/sitemap.xml`. For GA4, create a Web data stream and set
its measurement ID. Analytics is only loaded after a visitor opts in through
the consent prompt; the Privacy page lets visitors change their choice. These
integrations require your own Google properties and credentials and are not
active until configured.

The Jot Komra public site is served at `/`; the local-first workspace is at `/app`.
Workspace data remains in browser storage when you navigate between these
routes, but clearing browser site data can erase it. Export regular backups
from **Settings → Storage & Backup**. For support or privacy questions, email
the project maintainers at <komra.contact@gmail.com>.

IndexedDB is scoped to an exact browser origin. If you have existing Jot Komra
workspaces on `komra.pages.dev`, open the old origin and export a JSON backup
before switching to `jot.komra.in`; then import that backup on the new origin.
Keep the old deployment available until you have confirmed the import.

## License

MIT — see [LICENSE](./LICENSE).
