# Contributing to Jot Komra

Thanks for your interest in improving Jot Komra. Contributions can include bug
fixes, accessibility improvements, tests, documentation, and focused feature
work.

## Before opening a pull request

- For substantial changes, open an issue first to discuss the problem and
  proposed approach.
- Keep each change focused, and describe the user-facing behavior it changes.
- Do not include credentials, private user data, or workspace backups in issues
  or commits.
- Only contribute code, documentation, and assets that you have the right to
  share. Check the licenses of any new dependencies or assets.

## Development setup

Use Node.js 22 and npm:

```bash
git clone <repository-url>
cd <repository-directory>
npm ci
npm run dev
```

The public site runs at `http://localhost:3000`; the workspace runs at
`http://localhost:3000/app`. Optional local settings can be added to
`.env.local` using `.env.example` as a reference. Never commit `.env.local` or
other local environment files.

## Validate your changes

Run the relevant checks before submitting:

```bash
npm run lint
npm test
npm run build
npx playwright install chromium   # One-time browser install
npm run test:e2e
```

Build before running E2E tests: Playwright serves the generated static export
from `out/`. The same checks run in GitHub Actions. If you change behavior,
include focused tests that cover the new behavior or the regression.

For browser tests, prefer role- and label-based locators and assertions that
wait for the expected UI state. Avoid fixed sleeps where an observable
condition can be tested instead.

## Project considerations

- **Static export:** The app is deployed as static files. Keep routes and
  features compatible with `output: "export"`; do not rely on a Next.js
  server-only runtime.
- **Local-first data:** Workspace data lives in browser IndexedDB. Preserve
  existing data and backup compatibility when changing schemas or import/export
  behavior.
- **Offline support:** Changes to routes, assets, or caching can affect
  offline startup. Verify the workspace after a production build when relevant.
- **Privacy:** Workspace content should not be sent to a server. Optional
  Analytics must remain consent-based.
- **Accessibility:** Keep controls keyboard-operable and provide accessible
  names for interactive elements.
- **Build assets:** `prebuild` and `postbuild` handle required static assets and
  the service-worker precache manifest. Use `npm run build` for a production
  build.

## Pull request checklist

- [ ] Explain the problem and summarize the change.
- [ ] Include relevant tests and report which checks you ran.
- [ ] Update related documentation when behavior or setup changes.
- [ ] Check the UI at a narrow viewport for visual changes.
- [ ] Confirm no secrets, generated build output, or unrelated changes are
      included.

Use a short, descriptive commit title. A Conventional Commit style is welcome,
for example `fix: avoid duplicate selected sidebar rows`.

## License

Jot Komra is licensed under the MIT License. By contributing, ensure your
contribution can be distributed with the project under that license.
