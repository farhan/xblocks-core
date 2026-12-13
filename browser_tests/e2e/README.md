# End-to-end browser tests

[Playwright](https://playwright.dev/docs/intro) (TypeScript) tests against a real Open edX stack,
such as `tutor dev`. They cover only what needs the real platform: adding a block in Studio, editing
it, publishing it, and a learner using it in the LMS. Keep this suite small, and put everything else
in the [workbench suite](../workbench/README.md).

`ts/` has its own `package.json` and is **not** part of the repo's npm workspaces. The root
`npm run test-ci` (the repo's JS CI job) would otherwise try to run it without Tutor.

## One-time setup

1. Start the stack with xblocks-core mounted (`tutor mounts add <path-to-xblocks-core>`, then `tutor dev start`).
2. Create a global staff user and a learner:
   ```sh
   tutor dev do createuser --staff --superuser e2e_staff e2e_staff@example.com
   tutor dev do createuser e2e_learner e2e_learner@example.com
   ```
3. Copy `browser_tests/e2e/.env.example` to `browser_tests/e2e/.env` (git-ignored) and fill in the
   passwords. Change the URLs if your stack isn't on the Tutor defaults.
4. Install (Node 20+):
   ```sh
   cd browser_tests/e2e/ts
   npm ci
   npm run setup-tests       # downloads Chromium
   ```

## Run

From `browser_tests/e2e/ts/`:

```sh
npm test                          # type-check + run headless
npx playwright test --headed      # watch the browser
npx playwright test --ui          # UI mode: pick tests, time-travel through each step
npx playwright test --debug       # step through with the Playwright Inspector
npm run report                    # open the HTML report of the last run
npx playwright show-trace test-results/<test>/trace.zip
```

On every run, the `setup` project logs each role in once (`tests/auth.setup.ts`) and saves the
cookies to `ts/.auth/`. The tests reuse them. Setup also creates the course from `.env` if needed,
moves its start date into the past, and enables `word_cloud` in Advanced Settings. Each test adds its
own uniquely named unit, so runs don't affect each other.

## Layout

```
.env.example             # per-machine settings (URLs, users, course)
ts/
  package.json           # @playwright/test, typescript, dotenv (pinned)
  playwright.config.ts   # projects: setup -> chromium; timeouts from E2E_TIMEOUT_MS
  config.ts              # settings from env
  fixtures.ts            # staffPage / learnerPage / studioApi
  api/openedx.ts         # setup through HTTP APIs: login, course, unit, enroll
  pages/
    studio.ts            # Studio unit page + legacy XBlock editor
    lms.ts               # learner unit page (Learning MFE)
    wordCloud.ts         # the Word Cloud block's markup
  tests/
    auth.setup.ts        # log in once per role, prepare the course
    word-cloud.spec.ts
```

## Notes

- Blocks render in iframes: `xblock-iframe` in Studio, `#unit-iframe` in the LMS. Page objects expose them.
- **Wait for block JS before clicking.** In the LMS, blocks get `xblock-initialized` once their JS has
  run; clicking earlier does nothing. `LearnerUnitPage.goto` waits for it.
- **Avoid unnecessary Studio saves in setup.** Saving course settings makes Tutor dev reindex the
  whole course synchronously, which gets slow as test units accumulate. `ensureCourse` saves only
  when something actually needs changing.
- Tutor dev's Django Debug Toolbar covers controls in those iframes. Every context hides it with an init script.
- Studio's per-component Edit button has no accessible name, so `StudioUnitPage.edit` matches it with CSS.
