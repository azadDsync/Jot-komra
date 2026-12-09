# Jot Komra

**A private, offline-first workspace for notes, visual thinking, and active
recall.**

Jot Komra brings structured rich-text documents, infinite whiteboards, and
FSRS-spaced-repetition flashcards into one open-source app. Workspace content
is stored locally in your browser, and the static site can be hosted without
an application server or database.

## Features

- **Structured notes:** Organize rich-text documents in folders and link related
  ideas.
- **Visual canvases:** Sketch and connect concepts with Excalidraw whiteboards.
- **Flashcards:** Create decks and review cards with FSRS scheduling.
- **Local-first storage:** Keep workspace data in browser IndexedDB; no account
  or Jot Komra backend is required.
- **Offline access:** Reopen the workspace offline after its assets have been
  cached by your browser.
- **Import and export:** Bring in supported Anki, Notion, Obsidian, Markdown,
  HTML, and Excalidraw content, or move your workspace with a JSON backup.
- **Workspace tools:** Favorites, folders, search, trash and recovery, templates,
  keyboard shortcuts, and light/dark/system themes.

## Get started

### Requirements

- Node.js 22
- npm

### Run locally

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the public site or
[http://localhost:3000/app](http://localhost:3000/app) for the workspace.

To configure the canonical site URL or optional Google integrations locally,
copy `.env.example` to `.env.local` and set the values you need. `.env.local`
is ignored by Git; do not commit credentials or local environment files.

## Environment variables

These `NEXT_PUBLIC_*` values are included in the static build and are visible to
site visitors. They are for public configuration—not secrets.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Canonical public origin. Defaults to `https://jot.komra.in`. |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | Optional Google Search Console verification token. |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | Optional GA4 measurement ID (`G-...`). Analytics loads only after visitor consent. |

Set production values in Cloudflare Pages and rebuild after changing them.
See [`.env.example`](./.env.example) for the template.

## Development and tests

Useful project commands:

```bash
npm run dev       # Start the Next.js development server
npm run lint      # Run ESLint
npm test          # Run unit tests
npm run build     # Build the static site into out/
npm start         # Preview out/ at http://localhost:3000
```

Run browser tests against the production static export:

```bash
npx playwright install chromium   # One-time browser install
npm run build
npm run test:e2e
```

The browser-test server also uses the generated `out/` directory, so build
before running E2E tests. GitHub Actions runs lint, unit tests, the production
build, a dependency audit, and Chromium E2E tests on pushes and pull requests.
The dependency audit is currently non-blocking for upstream transitive
advisories; review its latest CI output before a release and avoid untested
breaking dependency changes.

## Deploy to Cloudflare Pages

Jot Komra uses Next.js static export (`output: "export"`), so there is no
server-side runtime to configure.

1. Push the repository to GitHub or GitLab and create a Pages project from it.
2. Set the build configuration:
   - **Build command:** `npm run build`
   - **Build output directory:** `out`
   - **Node.js version:** `22`
   - **Root directory:** repository root
3. Add any required environment variables under the project's **Settings →
   Variables and Secrets**, then deploy.
4. Add `jot.komra.in` under **Custom domains** and follow Cloudflare's DNS and
   HTTPS setup.

Use `npm run build` rather than `npx next build`: the npm lifecycle scripts also
copy required third-party assets and generate the service-worker precache list.
For more details, see Cloudflare's guides for
[Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/),
[build configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/),
and [custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/).

For a manual Wrangler deployment, build first and use your existing Pages
project name in the command:

```bash
npm run build
npx wrangler pages deploy out --project-name=komra
```

The Pages project slug can remain `komra`; the product's public name is **Jot
Komra**.

## Search indexing and Google services

The public site includes product information, About, Privacy, and Terms pages,
plus `/robots.txt` and `/sitemap.xml`. These help search engines discover
public pages, but indexing and ranking are controlled by each search engine
and cannot be guaranteed. The workspace at `/app` is intentionally marked
`noindex`.

After connecting the custom domain:

1. Add `https://jot.komra.in` to
   [Google Search Console](https://search.google.com/search-console).
2. Verify ownership and submit `https://jot.komra.in/sitemap.xml`.
3. If using GA4, set `NEXT_PUBLIC_GA_MEASUREMENT_ID`. Visitors must opt in
   before Analytics is loaded, and they can change their choice on the Privacy
   page.

These Google integrations require your own Google properties and are inactive
until configured.

## Workspace data and privacy

Workspace data is stored in IndexedDB for the current browser origin. It is not
synced between devices or sent to a Jot Komra server. Export regular backups
from **Settings → Storage & Backup**.

Browser storage does not move when changing domains. If you are switching from
`komra.pages.dev` to `jot.komra.in`, export a JSON backup on the old site and
import it on the new one before retiring the old deployment. Keep the old site
available until you have confirmed the import.

For support or privacy questions, contact
[komra.contact@gmail.com](mailto:komra.contact@gmail.com).

## Project structure

- `src/app/` — public routes, metadata, sitemap, and robots rules
- `src/components/` — workspace and shared UI
- `src/lib/` — workspace data, import/export, and application logic
- `src/__tests__/` — unit tests
- `e2e/` — Playwright browser tests
- `scripts/` — build asset preparation and static preview helpers

## Contributing

See the [contribution guide](./CONTRIBUTING.md) for development setup, testing
expectations, and pull request guidance.

## License

Jot Komra is licensed under the MIT License. See [`LICENSE`](./LICENSE).
