# Browser tests

[Playwright](https://playwright.dev/) tests that drive XBlocks in a real browser. There are two
independent suites, each with its own README, fixtures, page objects and dependencies:

- [`workbench/`](workbench/README.md) (Python): runs blocks in the xblock-sdk workbench, with no
  Open edX stack.
- [`e2e/`](e2e/README.md) (TypeScript and Python): runs against a real Open edX stack (e.g. `tutor dev`).
  Both languages have the same tests, so they can be compared before picking one.

## Which test to write

Write each test at the **lowest layer that can catch the bug**. Higher layers are slower and more
fragile, so keep them for what only they can check.

| Layer | What it covers | How many | Where | Runs in CI |
|---|---|---|---|---|
| Python unit tests | Block logic, handlers, fields, OLX, rendering of `student_view` | Many | `src/<block>/tests/` | Yes |
| JS tests | Block JavaScript in a browser, with AJAX mocked | Medium | `src/<block>/assets/` (Karma) or `src/<block>/js_tests/` (Vitest) | Yes |
| **Workbench** (Python) | The real `student_view`, JS and handlers together; several learners; `studio_view` | Medium | `browser_tests/workbench/` | Not yet (can run anywhere) |
| **E2E** (TypeScript and Python) | Studio add/edit/publish, the LMS learner flow, platform integration | Few | `browser_tests/e2e/` | No (needs Tutor) |

For example, for the Word Cloud block:

- Word cleanup (`good_word`), top-word selection and percentage rounding belong in **unit tests**.
- Rendering details of `word_cloud.js` with mocked AJAX belong in **JS tests**.
- "Submitted words show up in the list and the cloud", "two learners' words are combined" and
  "two blocks on one page don't interfere" belong in **workbench** tests.
- "An author adds the block in Studio, publishes it, and a learner submits words in the LMS"
  belongs in **e2e**.

The other layers, for reference (details in [`docs/testing.rst`](../docs/testing.rst)):

- **Unit tests:** `uv run pytest src/xblock_word_cloud` (one block), or `make test` for every supported Django version.
- **JS tests:** `npm ci && npm run setup-tests && npm test` from the repo root. New blocks should use
  Vitest browser mode, as in `src/xblock_pdf/js_tests`. Karma (the other `assets/` folders) is the
  legacy setup carried over from edx-platform.

## Why two languages

- **Workbench** is tied to the Python side: it starts a Django server, its scenarios are Python, and
  it tests Python XBlocks.
- **E2E** tests the platform the way a user does: MFEs, iframes and login. It needs nothing from
  Python, and TypeScript is Playwright's most complete runner (UI mode, HTML report, setup projects).
  For now it has the same tests in both languages, `e2e/ts/` and `e2e/python/`, to compare them.

Neither suite runs in `tox` or the repo's JS CI job.

## Conventions (both suites)

- Locate elements by role and label (`get_by_role` / `getByRole`). Use CSS only where the UI gives
  nothing better, and say why in a comment.
- Use web-first `expect(...)` assertions. Never use fixed sleeps.
- Do setup outside the UI (APIs, scenarios), and use the UI only for the flow under test.
- Known bugs get a test marked as expected to fail: `pytest.mark.xfail(strict=True, reason=...)` in
  Python, `test.fail()` in TypeScript. It turns into a failure once the bug is fixed, which reminds
  whoever fixes it to remove the marker.
- Failed tests keep a trace under `test-results/`, with a screenshot, DOM snapshot, console log and
  network log for every step. `test-results/` is cleared at the start of each run, so pass
  `--output <dir>` to keep the trace of an intermittent failure.
