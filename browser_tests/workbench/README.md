# Workbench browser tests

Playwright tests against the [xblock-sdk](https://github.com/openedx/xblock-sdk) workbench. They run
a block's real `student_view`, `studio_view`, JavaScript and handlers, with no Open edX stack and no
`.env`, so they can run anywhere, including CI. Shared conventions are in [../README.md](../README.md).

## Run

```sh
uv sync --group workbench
uv run playwright install chromium
uv run --group workbench pytest browser_tests/workbench/python
```

From the repo root. Useful flags: `--headed`, `--slowmo 500`, `-k <name>`, and `PWDEBUG=1` for the
Playwright Inspector. Open a failed test's trace with `uv run playwright show-trace test-results/<test>/trace-1.zip`.

## Layout

```
python/
  conftest.py        # starts the workbench server per session; resets state per test
  pytest.ini         # own pytest config (ignores the repo's Django test settings)
  workbench_app/     # Django app that adapts the stock workbench for these tests
    scenarios.py     #   BLOCKS (tag -> class) and SCENARIOS (key -> OLX)
    apps.py          #   the adaptations (see below)
    settings.py      #   workbench.settings + this app
  pages/
    workbench.py     # WorkbenchScenario: open a scenario as a learner, find one block
    word_cloud.py    # the Word Cloud block's markup (the e2e suite has a TypeScript version)
  tests/
    test_word_cloud.py
```

## How it works

- **Server:** the `workbench_url` fixture runs `migrate`, then `runserver` on a free port. It runs in a
  temp folder with a fresh sqlite DB, and stops the server at the end of the session.
- **Isolation:** `workbench_page` POSTs `/reset_state` before each test.
- **Learners:** `WorkbenchScenario(page, key).goto(student="alice")`. Block state is per student, so
  tests can check shared data such as Word Cloud's combined counts.
- **Several blocks on a page:** `scenario.block("word_cloud", "First cloud")` scopes to one block.
- **Deterministic layout:** the page seeds `Math.random`, because d3-cloud places words randomly.

`workbench_app` adapts the stock workbench in three ways:
- It registers blocks under their **production tag** (`word_cloud`). Some block JS depends on the tag.
- It loads **only** the scenarios in `scenarios.py`. The stock workbench loads every installed block's
  scenarios, and one broken scenario aborts all of them.
- It adds `runtime.get_policy()`, which `LegacyXmlMixin` calls and only edx-platform's runtime has.

Why each workaround exists, and the upstream changes that would remove it, are in
[NOTES.md](NOTES.md), along with bugs the suite found in xblock-sdk, this repo and openedx-platform.

## Add a block

1. Register its production tag in `BLOCKS`. Don't add tags this repo already registers in
   `pyproject.toml` (the `_*_extracted` ones); registering one twice raises `AmbiguousPluginError`.
2. Add scenarios (OLX) to `SCENARIOS`.
3. Add `tests/test_<block>.py`, plus a page object in `pages/` for the block's markup.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `Workbench did not start at ...` | The fixture prints the server log. Usually a block fails to import; run `uv sync --group workbench` again. |
| `AmbiguousPluginError` | A tag is registered twice: it's in `BLOCKS` and also in `pyproject.toml`, or a stale `*.egg-info` sits in the repo root. Remove the duplicate. |
| `Resetting workbench state failed: HTTP 500` | Loading a scenario failed. Check the OLX in `scenarios.py`. |
| A `studio_view` save gets HTTP 403 | Use `WorkbenchScenario.send_csrf_token_with_studio_saves()` (see NOTES.md, S4). |
| A Word Cloud word is missing from the cloud | d3-cloud drops words that don't fit. Keep the seeded `Math.random` from `workbench_page`. |
