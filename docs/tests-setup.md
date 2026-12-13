# Tests setup

How to set up and run each kind of test in xblocks-core, and which kind to write.

## Which test to write

Write each test at the **lowest layer that can catch the bug**. The higher layers are slower
and more fragile, so keep them for what only they can check.

| Layer | What it covers | How many | Where | Runs in CI |
|---|---|---|---|---|
| Python unit tests | Block logic, handlers, fields, OLX, rendering of `student_view` | Many | `src/<block>/tests/` | Yes |
| JS tests | Block JavaScript in a real browser (DOM, events, AJAX calls mocked) | Medium | `src/<block>/assets/` (Karma) or `src/<block>/js_tests/` (Vitest) | Yes |
| Workbench (Playwright for Python + xblock-sdk) | The real `student_view`, JS and handlers together; several learners; `studio_view` | Medium | `browser_tests/workbench/` | Not yet (can run anywhere) |
| E2E on a real stack (Playwright for TypeScript + Tutor) | Studio add/edit/publish, LMS learner flow, platform integration | Few | `browser_tests/e2e/` | No (local) |

For example, for the Word Cloud block:

- Word cleanup (`good_word`), top-word selection and percentage rounding belong in **unit tests**.
- Rendering details of `word_cloud.js` with mocked AJAX belong in **JS tests**.
- "Submitted words show up in the list and the cloud", "two learners' words are combined" and
  "two blocks on one page don't interfere" belong in **workbench tests**.
- "An author adds the block in Studio, publishes it, and a learner submits words in the LMS"
  belongs in **E2E**.

## 1. Python unit tests

Requirements: [uv](https://docs.astral.sh/uv/) and Python 3.12.

```sh
make requirements                       # uv sync --group dev + tox
uv run pytest src                       # all blocks, current env
uv run pytest src/xblock_word_cloud     # one block
make test                               # every supported Django version (tox)
make quality                            # ruff, pylint
```

Tests use `test_settings.py` (via `[tool.pytest.ini_options]` in `pyproject.toml`) and the
XBlock `ToyRuntime`. They don't need a running Open edX.

## 2. JavaScript tests

Requirements: Node.js and npm. The repository root is an npm workspace over `src/*/*/`.

```sh
npm ci
npm run setup-tests     # installs browsers where a workspace needs them
npm test                # every workspace that defines a test script
npm test -w src/xblock_video/assets     # one workspace
```

There are two setups in the repo:

- **Karma + Jasmine** (`src/xblock_{annotatable,discussion,problem,video}/assets`). This is the legacy
  setup carried over from edx-platform. Karma is deprecated, so don't use it for new blocks.
- **Vitest browser mode with Playwright** (`src/xblock_pdf/js_tests`). Use this for new JS tests.
  It runs real-browser tests in TypeScript with a modern runner.

## 3. Workbench tests (Playwright + xblock-sdk)

Browser tests against the xblock-sdk workbench. They need no Open edX stack and no `.env`.

```sh
uv sync --group workbench
uv run playwright install chromium
uv run --group workbench pytest browser_tests/workbench/python
```

The session fixture starts the workbench on a free port with a fresh sqlite database, and each test
starts from reset block state. Blocks and scenarios are defined in
`browser_tests/workbench/python/workbench_app/scenarios.py`. See `browser_tests/workbench/README.md` for how the workbench is adapted and how
to add a block, and `docs/xblocks-sdk-playwright-tests.md` for the workarounds and the changes
needed in xblock-sdk and other repositories.

## 4. End-to-end tests on Tutor (Playwright, TypeScript)

Browser tests against a real Open edX stack, written with
[`@playwright/test`](https://playwright.dev/docs/intro). They live in `browser_tests/e2e/ts/`, which
has its own `package.json` outside the npm workspaces, and are **not** run by `tox` or CI. See `browser_tests/e2e/README.md` for the details and `browser_tests/README.md`
for the conventions.

### 4.1 Start a Tutor dev stack with this repo mounted

```sh
tutor mounts add /path/to/xblocks-core
tutor images build openedx-dev
tutor dev launch            # first time; afterwards: tutor dev start -d
```

Check that the platform loads the block from your clone:

```sh
tutor dev exec cms pip show xblocks-core     # "Editable project location: /mnt/xblocks-core"
```

Default Tutor URLs used by the tests:

| Service | URL |
|---|---|
| LMS | `http://local.openedx.io:8000` |
| Studio | `http://studio.local.openedx.io:8001` |
| Authoring MFE | `http://apps.local.openedx.io:2001/authoring` |

### 4.2 Create the test users

```sh
tutor dev do createuser --staff --superuser e2e_staff e2e_staff@example.com
tutor dev do createuser e2e_learner e2e_learner@example.com
```

Each command asks for a password. Use the same ones in `.env` in the next step.

### 4.3 Configure `browser_tests/e2e/.env`

```sh
cp browser_tests/e2e/.env.example browser_tests/e2e/.env
```

Fill in `STAFF_PASSWORD` and `LEARNER_PASSWORD`. Change the URLs if your stack doesn't use the
Tutor defaults. The `.env` file is git-ignored, so each machine or environment keeps its own copy.
Real environment variables take precedence over the file.

| Variable | Purpose |
|---|---|
| `LMS_URL`, `STUDIO_URL`, `AUTHORING_MFE_URL` | Service URLs, without a trailing slash |
| `STAFF_USERNAME`, `STAFF_PASSWORD` | Global staff user that creates the course and components |
| `LEARNER_USERNAME`, `LEARNER_PASSWORD` | Learner who enrolls and uses the blocks |
| `COURSE_ORG`, `COURSE_NUMBER`, `COURSE_RUN`, `COURSE_NAME` | Course used by the tests. Created on first run. |
| `E2E_TIMEOUT_MS` | Timeout for actions and assertions (default `30000`) |

### 4.4 Install the dependencies

Requires Node 20+.

```sh
cd browser_tests/e2e/ts
npm ci
npm run setup-tests       # downloads Chromium
```

### 4.5 Run

From `browser_tests/e2e/ts/`:

```sh
npm test                          # type-check + run headless
npx playwright test --headed      # watch the browser
npx playwright test --ui          # UI mode
npx playwright test --debug       # step through with the Playwright Inspector
npm run report                    # HTML report of the last run
```

A `setup` project runs first. It logs each role in once and saves the cookies for the tests to
reuse, and when needed it sets up the course:

1. Create the course if it doesn't exist.
2. Move its start date into the past, so learners can see the content.
3. Add `word_cloud` to Advanced Settings → Advanced Module List.
4. Enroll the learner.

Every test then creates its own uniquely named unit, so runs don't affect each other and the
suite can be rerun any number of times.

### 4.6 Debug a failure

Traces of failed tests are saved under `test-results/`:

```sh
npx playwright show-trace test-results/<test-name>/trace.zip
```

`test-results/` is cleared at the start of every run. To keep the trace of an intermittent failure,
give each run its own folder: `--output /tmp/run1`.

The trace has a screenshot, DOM snapshot, console log and network log for every step.

### 4.7 Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `Missing required setting ...` | `browser_tests/e2e/.env` is missing or a value is empty. See 4.3. |
| `Login as ... failed: HTTP 400` | Wrong username or password, or the user doesn't exist. See 4.2. |
| A Studio or LMS page stays blank and the test times out | MFE dev servers are slow on the first load. Retry, or raise `E2E_TIMEOUT_MS`. |
| A click fails with "`#djDebug` ... intercepts pointer events" | The Django Debug Toolbar covers the control. `conftest.py` hides it; keep that init script. |
| The learner sees "course has not started" | The course start date is in the future. The setup fixture fixes this; check that the staff user is global staff. |
| The learner clicks Save but nothing is sent | The block's JS hadn't run yet. Wait for `xblock-initialized` (`LearnerUnitPage.goto` does). |
| Setup times out on `POST /settings/details` | Saving course settings makes Tutor dev reindex the whole course, which gets slow as test units pile up. Setup saves only when needed; for a fresh start, point `.env` at a new course (`COURSE_RUN`). |
| Code changes don't show up | Check that the repo is mounted (4.1) and the LMS/CMS dev servers reloaded: `tutor dev restart lms cms`. |

## Planned

- A CI job for the workbench suite.
