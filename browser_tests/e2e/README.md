# End-to-end browser tests

Playwright tests against a real Open edX stack, such as `tutor dev`. They cover only what needs the
real platform: adding a block in Studio, editing it, publishing it, and a learner using it in the
LMS. Keep this suite small, and put everything else in the [workbench suite](../workbench/README.md).

## One-time setup

1. Start the stack with xblocks-core mounted (`tutor mounts add <path-to-xblocks-core>`, then `tutor dev start`).
2. Create a global staff user and a learner:
   ```sh
   tutor dev do createuser --staff --superuser e2e_staff e2e_staff@example.com
   tutor dev do createuser e2e_learner e2e_learner@example.com
   ```
3. Copy `browser_tests/e2e/.env.example` to `browser_tests/e2e/.env` (git-ignored) and fill in the
   passwords. Change the URLs if your stack isn't on the Tutor defaults.
4. Install:
   ```sh
   uv sync --group e2e
   uv run playwright install chromium
   ```

## Run

```sh
uv run --group e2e pytest browser_tests/e2e/python
```

The course from `.env` is created on the first run. Its start date is moved into the past, and
`word_cloud` is enabled in Advanced Settings. Each test adds its own uniquely named unit, so runs
don't affect each other.

## Layout

```
.env.example         # per-machine settings (URLs, users, course)
python/
  conftest.py        # login once per role (storage state), course setup, browser contexts
  config.py          # settings from env
  pytest.ini         # own pytest config (ignores the repo's Django test settings)
  api/openedx.py     # setup through HTTP APIs: login, course, unit, enroll
  pages/
    studio.py        # Studio unit page + legacy XBlock editor
    lms.py           # learner unit page (Learning MFE)
    word_cloud.py    # the Word Cloud block's markup (a copy also lives in the workbench suite)
  tests/
    test_word_cloud.py
```

## Notes

- Blocks render in iframes: `xblock-iframe` in Studio, `#unit-iframe` in the LMS. Page objects expose them.
- **Wait for block JS before clicking.** In the LMS, blocks get `xblock-initialized` once their JS has
  run; clicking earlier does nothing. `LearnerUnitPage.goto` waits for it.
- Tutor dev's Django Debug Toolbar covers controls in those iframes. `conftest.py` hides it in every frame.
- Studio's per-component Edit button has no accessible name, so `StudioUnitPage.edit` matches it with CSS.
