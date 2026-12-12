# Browser tests

Playwright (Python) tests that drive XBlocks in a real browser. There are two suites:

| Suite | Runs against | Needs | Speed | Covers |
|---|---|---|---|---|
| `tests/workbench/` | xblock-sdk workbench, started by the tests | nothing extra | ~25s | `student_view` + JS + handlers, several learners, `studio_view` |
| `tests/tutor/` | A real Open edX stack (e.g. `tutor dev`) | stack + `e2e/.env` | ~25s per test | Studio add/edit/publish, LMS learner flow |

Write a test in the lowest layer that can catch the bug: unit tests first, then workbench, and
Tutor only for what needs the real platform. Neither suite runs in `tox`.

## Layout

```
e2e/
  .env.example          # template for e2e/.env (git-ignored, per machine); Tutor suite only
  python/
    conftest.py         # shared fixtures
    config.py           # settings from env (Tutor suite)
    api/openedx.py      # setup through HTTP APIs: login, course, unit, enroll
    pages/              # page objects: Studio, LMS, workbench, and the Word Cloud block
    workbench_app/      # Django app that adapts xblock-sdk for these tests
      scenarios.py      #   blocks and scenarios the workbench serves
    tests/
      workbench/        # starts the workbench server per session
      tutor/            # logs in, prepares the course, per session
```

## Install

```sh
uv sync --group e2e
uv run playwright install chromium
```

## Workbench suite

```sh
uv run pytest e2e/python/tests/workbench
```

No other setup is needed. The fixture runs the workbench (`workbench_app.settings`) on a free port
with a fresh sqlite database, and resets block state before each test.

`workbench_app` adapts the stock workbench in three ways:
- It registers blocks under their **production tag** (`word_cloud`). Some block JS depends on the tag.
- It loads **only** the scenarios in `scenarios.py`. The stock workbench loads every installed block's
  scenarios, and one broken scenario aborts all of them.
- It adds `runtime.get_policy()`, which `LegacyXmlMixin` calls and only edx-platform's runtime has.

To test another block, register its tag in `BLOCKS`, add scenarios to `SCENARIOS`, and add a test
module under `tests/workbench/`.

Why each workaround exists, and the upstream changes that would remove it, are in
`docs/xblocks-sdk-playwright-tests.md`.

## Tutor suite

One-time setup:

1. Start the stack with xblocks-core mounted (`tutor mounts add <path-to-xblocks-core>`, then `tutor dev start`).
2. Create a global staff user and a learner:
   ```sh
   tutor dev do createuser --staff --superuser e2e_staff e2e_staff@example.com
   tutor dev do createuser e2e_learner e2e_learner@example.com
   ```
3. Copy `e2e/.env.example` to `e2e/.env` and fill in the passwords. Change the URLs if your stack isn't on the Tutor defaults.

```sh
uv run pytest e2e/python/tests/tutor
```

The course from `.env` is created on the first run. Its start date is moved into the past, and
`word_cloud` is enabled in Advanced Settings. Each test adds its own uniquely named unit, so runs
don't affect each other.

## Running and debugging

```sh
uv run pytest e2e/python                       # both suites
uv run pytest e2e/python/tests/workbench -k percents
uv run pytest e2e/python --headed --slowmo 500 # watch it
PWDEBUG=1 uv run pytest e2e/python             # step through with the Playwright Inspector
```

When a test fails, its trace is saved under `test-results/`. That folder is cleared at the start of
each run, so pass `--output <dir>` to keep traces across runs. Open a trace with:

```sh
uv run playwright show-trace test-results/<test>/trace-1.zip
```

## Conventions

- Locate elements by role and label (`get_by_role`, `get_by_label`). Use CSS only where the UI gives
  nothing better, and say why in a comment.
- Use web-first `expect(...)` assertions. Never use fixed sleeps.
- Do setup through the APIs (`api/openedx.py`), and use the UI only for the flow under test.
- Wait for block JS before interacting. In the LMS, blocks get `xblock-initialized` once their JS has
  run; clicking earlier does nothing (`LearnerUnitPage.goto` waits for it).
- Blocks render in iframes: `xblock-iframe` in Studio, `#unit-iframe` in the LMS. Page objects expose them.
- Tutor dev's Django Debug Toolbar covers controls in those iframes. The Tutor conftest hides it in every frame.
- Known bugs get a `pytest.mark.xfail(strict=True, reason=...)` test. It turns into a failure once
  the bug is fixed, which reminds whoever fixes it to remove the marker.
