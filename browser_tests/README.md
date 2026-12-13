# Browser tests

[Playwright](https://playwright.dev/) tests that drive XBlocks in a real browser. There are two
independent suites, each with its own README, fixtures, page objects and dependencies.

| Suite | Language | Runs against | Needs | Covers |
|---|---|---|---|---|
| [`workbench/`](workbench/README.md) | Python | xblock-sdk workbench, started by the tests | nothing extra | `student_view` + JS + handlers, several learners, several blocks on a page, `studio_view` |
| [`e2e/`](e2e/README.md) | TypeScript | A real Open edX stack (e.g. `tutor dev`) | the stack + `e2e/.env` | Studio add/edit/publish, the LMS learner flow |

Each suite uses the language that fits it:
- **Workbench** is tied to the Python side: it starts a Django server, its scenarios are Python, and
  it tests Python XBlocks.
- **E2E** tests the platform the way a user does: MFEs, iframes and login. It needs nothing from
  Python, and TypeScript is Playwright's most complete runner (UI mode, HTML report, setup projects).

## Which suite?

Write each test in the lowest layer that can catch the bug:

1. **Unit tests** (`src/<block>/tests/`): block logic, handlers, fields, OLX.
2. **Workbench:** anything about the block itself in a browser.
3. **E2E:** only what needs the real platform (Studio, publishing, LMS/MFE iframes).

Neither suite runs in `tox` or the repo's JS CI job.

## Layout

```
browser_tests/
  workbench/
    python/        # pytest + Playwright for Python
  e2e/
    .env.example   # per-machine settings (copy to .env, git-ignored)
    ts/            # @playwright/test, its own package.json (not an npm workspace)
```

## Quick start

```sh
# Workbench (Python)
uv sync --group workbench
uv run playwright install chromium
uv run --group workbench pytest browser_tests/workbench/python

# E2E (TypeScript): needs Tutor + .env, see e2e/README.md
cd browser_tests/e2e/ts
npm ci
npm run setup-tests
npm test
```

See also [`docs/tests-setup.md`](../docs/tests-setup.md) for all test layers, and
[`docs/xblocks-sdk-playwright-tests.md`](../docs/xblocks-sdk-playwright-tests.md) for the workbench
workarounds and the upstream changes they're waiting on.

## Conventions (both suites)

- Locate elements by role and label (`get_by_role` / `getByRole`). Use CSS only where the UI gives
  nothing better, and say why in a comment.
- Use web-first `expect(...)` assertions. Never use fixed sleeps.
- Do setup outside the UI (APIs, scenarios), and use the UI only for the flow under test.
- Known bugs get a test marked as expected to fail: `pytest.mark.xfail(strict=True, reason=...)` in
  Python, `test.fail()` in TypeScript. It turns into a failure once the bug is fixed, which reminds
  whoever fixes it to remove the marker.
- Failed tests keep a trace under `test-results/`. `test-results/` is cleared at the start of each
  run, so pass `--output <dir>` to keep traces across runs.
