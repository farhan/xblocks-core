# Browser tests

[Playwright](https://playwright.dev/python/) tests that drive XBlocks in a real browser. There are
two independent suites. Each has its own README, fixtures, page objects and dependency group.

| Suite | Runs against | Needs | Covers |
|---|---|---|---|
| [`workbench/`](workbench/README.md) | xblock-sdk workbench, started by the tests | nothing extra | `student_view` + JS + handlers, several learners, several blocks on a page, `studio_view` |
| [`e2e/`](e2e/README.md) | A real Open edX stack (e.g. `tutor dev`) | the stack + `e2e/.env` | Studio add/edit/publish, the LMS learner flow |

## Which suite?

Write each test in the lowest layer that can catch the bug:

1. **Unit tests** (`src/<block>/tests/`): block logic, handlers, fields, OLX.
2. **Workbench:** anything about the block itself in a browser.
3. **E2E:** only what needs the real platform (Studio, publishing, LMS/MFE iframes).

Neither suite runs in `tox`. Run each suite on its own; one pytest run can't collect both, because
they reuse module names such as `pages`.

## Layout

```
browser_tests/
  workbench/
    python/        # Playwright for Python
    ts/            # (planned) Playwright for TypeScript
  e2e/
    .env.example   # per-machine settings for e2e (copy to .env, git-ignored)
    python/
    ts/            # (planned)
```

## Quick start

```sh
uv run playwright install chromium     # once

uv run --group workbench pytest browser_tests/workbench/python
uv run --group e2e pytest browser_tests/e2e/python   # needs Tutor + .env, see e2e/README.md
```

See also [`docs/tests-setup.md`](../docs/tests-setup.md) for all test layers, and
[`docs/xblocks-sdk-playwright-tests.md`](../docs/xblocks-sdk-playwright-tests.md) for the workbench
workarounds and the upstream changes they're waiting on.

## Conventions (both suites)

- Locate elements by role and label (`get_by_role`, `get_by_label`). Use CSS only where the UI gives
  nothing better, and say why in a comment.
- Use web-first `expect(...)` assertions. Never use fixed sleeps.
- Do setup outside the UI (APIs, scenarios), and use the UI only for the flow under test.
- Known bugs get a `pytest.mark.xfail(strict=True, reason=...)` test. It turns into a failure once
  the bug is fixed, which reminds whoever fixes it to remove the marker.
- Failed tests keep a trace under `test-results/`; open it with `uv run playwright show-trace <trace.zip>`.
  The folder is cleared at the start of each run, so pass `--output <dir>` to keep traces across runs.
- Useful flags: `--headed`, `--slowmo 500`, `-k <name>`, and `PWDEBUG=1` for the Playwright Inspector.
