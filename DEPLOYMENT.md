# Jot Komra: production deployment

This runbook covers the production static export and the current
`jot.komra.in` deployment. Jot Komra does not need a Next.js server runtime:
`next.config.ts` sets `output: "export"` and the finished site is written to
`out/`.

## Release prerequisites

- The release commit is pushed to the production branch.
- GitHub Actions is green for lint, unit tests, build, and E2E tests.
- The production dependency audit has been reviewed. The CI audit is
  intentionally non-blocking for upstream advisories; do not treat a green CI
  run as proof that the dependency tree is advisory-free.
- If moving to a different hostname, a workspace backup has been exported from
  the old origin and can be imported on the new one.

## Build configuration

The current target is Cloudflare Pages with Git integration. Use the existing
Pages project when updating the current deployment; preserving its project
slug also preserves its `*.pages.dev` hostname.

Do not deploy this static export as a Cloudflare Worker with OpenNext. In
particular, `npx opennextjs-cloudflare build` expects Next.js server output that
this app does not generate, and fails while looking for
`.next/standalone/.next/server/pages-manifest.json`.

Configure the project with:

| Setting | Value |
|---|---|
| Production branch | The branch used for releases |
| Root directory | Repository root |
| Node.js | 22 |
| Build command | `npm run build` |
| Build output directory | `out` |

Use `npm run build`, not `npx next build`. The npm lifecycle hooks copy
third-party assets before the build and generate the service-worker precache
manifest after it. The static export has no server-only runtime to configure.

Set production build variables under the Pages project's **Settings →
Variables and Secrets**:

| Variable | Required | Notes |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Recommended | Set to `https://jot.komra.in`; this is also the built-in default. |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | Optional | Set to the Google Search Console verification token. |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | Optional | Set to the GA4 Web stream ID (`G-...`). Analytics remains consent-gated. |

`NEXT_PUBLIC_*` values are embedded into the client build and are public. Never
put private credentials in these variables.

See Cloudflare's current guidance for [Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/),
[build settings](https://developers.cloudflare.com/pages/configuration/build-configuration/),
and [custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/).

## Custom domain and indexing

1. Attach `jot.komra.in` to the Pages project using **Custom domains**.
2. Follow the DNS instructions Cloudflare provides. If DNS is hosted elsewhere,
   add the requested CNAME only after associating the hostname with the Pages
   project.
3. Wait until Cloudflare reports the domain active and HTTPS is available.
4. Verify the public routes directly on the custom domain:
   `/`, `/about`, `/privacy`, `/terms`, `/app`, `/robots.txt`, and
   `/sitemap.xml`.
5. Confirm the public pages use `https://jot.komra.in` as canonical and `/app`
   remains `noindex`.
6. Verify the domain in Google Search Console and submit
   `https://jot.komra.in/sitemap.xml`. Do not submit a preview deployment as
   the production property.

Indexing and ranking are controlled by search engines and cannot be guaranteed.

## Post-deployment smoke checks

- Open the landing page and follow its link to `/app`.
- Load the public information pages directly, not only through in-app links.
- Confirm robots and sitemap return successfully and contain the production
  hostname.
- In the workspace, create and reopen a note, canvas, and flashcard deck.
- Check browser storage and backup export/import from **Settings → Storage &
  Backup**.
- After an initial online visit, test that `/app` reopens offline in the same
  browser.
- If GA4 is configured, verify that its script does not load before consent and
  that visitors can change their choice on the Privacy page.

For a local production preview, run `npm run build` followed by `npm start`.
The preview serves `out/` at `http://localhost:3000`.

## Origin and workspace-data migration

IndexedDB and service-worker storage are scoped to a browser origin. A deploy
does not move the user's workspace data. Before retiring `komra.pages.dev` or
changing the production hostname:

1. Open the old site in each browser containing data.
2. Export a JSON backup from **Settings → Storage & Backup**.
3. Open `https://jot.komra.in` and import the backup.
4. Verify the notes, canvases, flashcards, and folders before retiring the old
   site.

Keep the old deployment available until users have had time to complete the
migration.

## Rollback

If a production deployment fails its smoke checks, use the Pages deployment
history to restore the last known-good deployment, then repeat the checks above.
Do not delete the previous deployment or the old hostname until data migration
is complete.
