# Jot Komra

[![CI](https://github.com/azadDsync/Jot-komra/actions/workflows/ci.yml/badge.svg)](https://github.com/azadDsync/Jot-komra/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

**An open-source, offline-first workspace for notes, visual thinking, and active
recall.**

Jot Komra brings structured rich-text documents, infinite whiteboards, and
FSRS-spaced-repetition flashcards into one browser-based workspace.

| | |
|---|---|
| License | MIT |
| App model | Static web app; no application server or account |
| Workspace storage | Browser IndexedDB |
| Offline support | Service-worker asset cache after an initial online visit |
| Built-in cloud sync | None |

## What you can do

- **Write structured notes** with a block editor; organize pages in folders and
  link related ideas.
- **Think visually** on Excalidraw canvases.
- **Practice active recall** with flashcard decks and FSRS scheduling.
- **Import and export** supported study and note formats, or transfer a
  workspace with a JSON backup.
- **Organize your workspace** with favorites, search, trash and recovery,
  templates, keyboard shortcuts, and light/dark/system themes.

## How it works

Jot Komra is a Next.js static export. It has no Jot Komra-hosted API or
database: workspace data stays in IndexedDB in the current browser and origin.
The service worker caches app assets to support offline reopening. Optional
Google Analytics is separate from workspace data and only loads after consent.

The public product pages are served at `/`; the workspace is at `/app`. Search
engines can index the public pages, while `/app` is marked `noindex`.

## Run locally

### Requirements

- Node.js 22
- npm

### Install and start

```bash
git clone https://github.com/azadDsync/Jot-komra.git
cd Jot-komra
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the public site or
[http://localhost:3000/app](http://localhost:3000/app) for the workspace.

Optional local settings can be copied from `.env.example` to `.env.local`.
Environment files other than `.env.example` are ignored by Git.

## Configuration

The site defaults to `https://jot.komra.in`; set a different canonical origin
when building for another hostname. Google integrations are optional.
`NEXT_PUBLIC_*` values are included in browser code and are **not secrets**.

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Canonical public origin; defaults to `https://jot.komra.in`. |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | Optional Google Search Console verification token. |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | Optional GA4 measurement ID (`G-...`). Analytics remains off until a visitor opts in. |

For production, set these values in the hosting provider's build environment.
Changing them requires a new static build.

## Tests and checks

```bash
npm run lint
npm test
npm run build
npx playwright install chromium   # One-time browser install
npm run test:e2e
```

The E2E suite runs against the production export, so run `npm run build` first.
`npm start` serves that export locally at `http://localhost:3000`. GitHub Actions
runs lint, unit tests, the production build, a dependency audit, and Chromium
browser tests for pushes and pull requests.

The dependency audit reports upstream transitive advisories without blocking
CI. Review the latest audit output before a release; do not apply breaking
dependency changes without compatibility testing.

## Data, privacy, and limitations

- Workspace data is stored per browser origin and is not synced between
  devices.
- Browser storage can be cleared by the user, browser settings, or storage
  pressure. Export regular backups from **Settings → Storage & Backup**.
- Moving from `komra.pages.dev` to `jot.komra.in` changes the origin. Export a
  JSON backup from the old site and import it on the new one before retiring
  the old deployment.
- The app has no user accounts or Jot Komra backend. Optional Analytics is
  consent-based; see the in-app Privacy Policy for details.

## Project documentation

- [Contributing](./CONTRIBUTING.md) — setup, project guidelines, tests, and PRs
- [Deployment and release](./DEPLOYMENT.md) — production checklist and
  repository-specific hosting configuration
- [Security policy](./SECURITY.md) — supported versions and private reporting
- [License](./LICENSE)

## Source layout

- `src/app/` — public routes, metadata, sitemap, and robots rules
- `src/components/` — workspace and shared UI
- `src/lib/` — persistence, import/export, and application logic
- `src/__tests__/` — unit tests
- `e2e/` — Playwright browser tests
- `scripts/` — build asset preparation and local static preview

For support or privacy questions, contact
[komra.contact@gmail.com](mailto:komra.contact@gmail.com).
