# End-to-end browser tests

[Playwright](https://playwright.dev/docs/intro) tests against a real Open edX stack,
such as `tutor dev`. They cover only what needs the real platform: adding a block in Studio, editing
it, publishing it, and a learner using it in the LMS. Keep this suite small, and put everything else
in the [workbench suite](../workbench/README.md). Shared conventions are in [../README.md](../README.md).

The same tests exist in two languages, so they can be compared before picking one:

| | TypeScript | Python |
|---|---|---|
| Folder | `ts/` | `python/` |
| Runner | [`@playwright/test`](https://playwright.dev/docs/intro) | [pytest-playwright](https://playwright.dev/python/docs/test-runners) |
| Dependencies | `ts/package.json` | `e2e` group in the root `pyproject.toml` |

Steps 1–3 are shared. Keep the two in sync: a change to a test, page object or setup step goes in
both.

`ts/` has its own `package.json` and is **not** part of the repo's npm workspaces. The root
`npm run test-ci` (the repo's JS CI job) would otherwise try to run it without Tutor.

## 1. Start Tutor with this repo mounted

```sh
tutor mounts add /path/to/xblocks-core
tutor images build openedx-dev
tutor dev launch            # first time; afterwards: tutor dev start -d
```

Check that the platform loads the blocks from your clone:

```sh
tutor dev exec cms pip show xblocks-core     # "Editable project location: /mnt/xblocks-core"
```

Default Tutor URLs used by the tests:

| Service | URL |
|---|---|
| LMS | `http://local.openedx.io:8000` |
| Studio | `http://studio.local.openedx.io:8001` |
| Authoring MFE | `http://apps.local.openedx.io:2001/authoring` |

## 2. Create the test users

```sh
tutor dev do createuser --staff --superuser e2e_staff e2e_staff@example.com
tutor dev do createuser e2e_learner e2e_learner@example.com
```

Each command asks for a password. Use the same ones in `.env` in the next step.

## 3. Configure `browser_tests/e2e/.env`

```sh
cp browser_tests/e2e/.env.example browser_tests/e2e/.env
```

Fill in `STAFF_PASSWORD` and `LEARNER_PASSWORD`, and change the URLs if your stack doesn't use the
Tutor defaults. The file is git-ignored, so each machine or environment keeps its own copy. Real
environment variables take precedence over it.

| Variable | Purpose |
|---|---|
| `LMS_URL`, `STUDIO_URL`, `AUTHORING_MFE_URL` | Service URLs, without a trailing slash |
| `STAFF_USERNAME`, `STAFF_PASSWORD` | Global staff user that creates the course and components |
| `LEARNER_USERNAME`, `LEARNER_PASSWORD` | Learner who enrolls and uses the blocks |
| `COURSE_ORG`, `COURSE_NUMBER`, `COURSE_RUN`, `COURSE_NAME` | Course used by the tests. Created on the first run. |
| `E2E_TIMEOUT_MS` | Timeout for actions and assertions (default `30000`) |

## 4. Install

TypeScript (Node 20+):

```sh
cd browser_tests/e2e/ts
npm ci
npm run setup-tests       # downloads Chromium
```

Python, from the repository root:

```sh
uv sync --group e2e
uv run --group e2e playwright install chromium
```

## 5. Run

### TypeScript

From `browser_tests/e2e/ts/`:

```sh
npm test                          # type-check + run headless
npx playwright test --headed      # watch the browser
npx playwright test --ui          # UI mode: pick tests, time-travel through each step
npx playwright test --debug       # step through with the Playwright Inspector
npm run report                    # HTML report of the last run
npx playwright show-trace test-results/<test>/trace.zip   # trace of a failed test
```

### Python

From the repository root:

```sh
uv run --group e2e pytest browser_tests/e2e/python                       # headless
uv run --group e2e pytest browser_tests/e2e/python --headed              # watch the browser
uv run --group e2e pytest browser_tests/e2e/python --headed --slowmo 500
PWDEBUG=1 uv run --group e2e pytest browser_tests/e2e/python             # Playwright Inspector
uv run playwright show-trace test-results/<test>/trace.zip               # trace of a failed test
```

### What runs first

Before the tests, each role logs in once and saves its cookies for the tests to reuse (TypeScript:
the `setup` project, `tests/auth.setup.ts`, into `ts/.auth/`; Python: session fixtures in
`conftest.py`, into `python/.auth/`). Setup also makes sure the course is ready:

1. Create the course if it doesn't exist.
2. Move its start date into the past if needed, so learners can see the content.
3. Add `word_cloud` to Advanced Settings → Advanced Module List.
4. Enroll the learner.

Every test then creates its own uniquely named unit, so runs don't affect each other and the
suite can be rerun any number of times.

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
python/                  # the same tests in Python; run from the repo root
  pytest.ini             # own config, so the root pytest settings don't apply
  conftest.py            # log in once per role, prepare the course; staff_page / learner_page / studio_api
  config.py
  api/openedx.py
  pages/
    studio.py
    lms.py
    word_cloud.py
  tests/
    test_word_cloud.py
```

## Notes

- Blocks render in iframes: `xblock-iframe` in Studio, `#unit-iframe` in the LMS. Page objects expose them.
- **Wait for block JS before clicking.** In the LMS, blocks get `xblock-initialized` once their JS has
  run; clicking earlier does nothing. `LearnerUnitPage.goto` waits for it.
- **Avoid unnecessary Studio saves in setup.** Saving course settings makes Tutor dev reindex the
  whole course synchronously, which gets slow as test units accumulate. `ensureCourse` / `ensure_course` save only
  when something actually needs changing.
- Tutor dev's Django Debug Toolbar covers controls in those iframes. Every context hides it with an init script.
- Studio's per-component Edit button has no accessible name, so `StudioUnitPage.edit` matches it with CSS.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `Missing required setting ...` | `browser_tests/e2e/.env` is missing or a value is empty. See step 3. |
| `Login as ... failed: HTTP 400` | Wrong username or password, or the user doesn't exist. See step 2. |
| A Studio or LMS page stays blank and the test times out | MFE dev servers are slow on the first load. Retry, or raise `E2E_TIMEOUT_MS`. |
| A click fails with "`#djDebug` ... intercepts pointer events" | The Django Debug Toolbar covers the control. Keep the init script that hides it (`ts/config.ts`, `python/conftest.py`). |
| The learner sees "course has not started" | The course start date is in the future. Setup fixes this; check that the staff user is global staff. |
| The learner clicks Save but nothing is sent | The block's JS hadn't run yet. Wait for `xblock-initialized` (`LearnerUnitPage.goto` does). |
| Setup times out on `POST /settings/details` | Saving course settings reindexes the whole course, which gets slow as test units pile up. Setup saves only when needed; for a fresh start, point `.env` at a new course (`COURSE_RUN`). |
| Code changes don't show up | Check that the repo is mounted (step 1) and the dev servers reloaded: `tutor dev restart lms cms`. |
