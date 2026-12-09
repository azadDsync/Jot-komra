# Contributing to Jot Komra

Thank you for helping improve Jot Komra. Bug fixes, accessibility work, tests,
documentation, and focused feature contributions are welcome.

## Start with an issue

For a substantial feature or behavior change, open an issue before investing
time in implementation so the approach and scope can be discussed. For bug
reports, include the app version or commit, browser and OS, reproduction steps,
and expected versus actual behavior. Never attach credentials, private user
data, or a workspace backup to a public issue.

## Development setup

Use Node.js 22 and npm:

```bash
git clone https://github.com/azadDsync/Jot-komra.git
cd Jot-komra
npm ci
npm run dev
```

The public site is at `http://localhost:3000`; the workspace is at
`http://localhost:3000/app`. Optional local configuration belongs in
`.env.local`, based on `.env.example`. Do not commit local environment files or
secrets.

## Quality checks

Run the relevant checks before submitting a pull request:

```bash
npm run lint
npm test
npm run build
npx playwright install chromium   # One-time browser install
npm run test:e2e
```

Build before running E2E tests; Playwright serves the generated static export
from `out/`. CI runs the same checks. Add focused tests for behavior changes
and regressions. For browser tests, prefer accessible role- or
label-based locators and assertions on observable UI state instead of fixed
delays.

## Project constraints

- **Static deployment:** Keep features compatible with Next.js
  `output: "export"`; do not rely on a server-only runtime.
- **Local-first data:** Workspace data lives in browser IndexedDB. Preserve
  existing data and JSON backup compatibility when changing schemas or
  import/export behavior.
- **Offline behavior:** Route, asset, or service-worker changes can affect
  offline startup. Verify the production build and offline flow when relevant.
- **Privacy:** Do not transmit workspace content to a server. Optional
  Analytics must remain consent-based.
- **Accessibility and responsiveness:** Keep interactions keyboard-operable,
  provide accessible names, and check visual changes at narrow viewport sizes.
- **Build assets:** `prebuild` and `postbuild` prepare copied assets and the
  service-worker precache manifest. Use `npm run build` rather than calling
  `next build` directly.

## Pull request checklist

- [ ] Describe the user problem and the behavior changed.
- [ ] Keep the change focused and update related documentation.
- [ ] Add or update tests, and list the checks you ran.
- [ ] Include a screenshot for meaningful visual changes.
- [ ] Confirm generated output, local data, and secrets are not included.

Use a concise, descriptive commit title. Conventional Commit prefixes are
welcome, for example `fix: avoid duplicate selected sidebar rows`.

## License

Jot Komra is MIT-licensed. Only submit material you have the right to
contribute and distribute under the project license.
