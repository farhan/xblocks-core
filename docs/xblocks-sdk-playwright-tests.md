# xblock-sdk + Playwright tests: notes

Notes on testing xblocks-core blocks with Playwright against the xblock-sdk workbench. Covers how
the suite works, what we had to work around, and the **changes needed in other repositories**.
No other repository has been changed yet. The workarounds live in this repo until those changes
land.

- Suite: `browser_tests/workbench/`. Run it with `uv run --group workbench pytest browser_tests/workbench/python`.
- Setup and conventions: `browser_tests/README.md`, `browser_tests/workbench/README.md` and `docs/tests-setup.md`.
- Versions when this was written: xblock-sdk 0.15.2, XBlock 5.x, Playwright for Python 1.5x, jQuery 2.2.3 (bundled with the workbench).

## Why this layer

The workbench renders a block's real `student_view` and `studio_view`, runs its JavaScript, and
calls its handlers. It has no Studio, LMS or MFEs. That makes it:

- **Fast and hermetic.** About 25s for 10 tests, with a fresh sqlite DB per session. It needs no Tutor and no `.env`.
- **CI-friendly.** Everything runs from `uv sync --group workbench`.
- **Able to test multiple learners.** `?student=<id>` switches learners, so shared state (like Word Cloud's
  combined word counts) can be tested without real users.

Keep the Tutor suite for what needs the real platform: adding a block in Studio, publishing, and
the LMS/MFE iframes.

## How the suite works

```
browser_tests/workbench/python/
  conftest.py      # workbench_url (session server), workbench_page (state reset + seeded random)
  pytest.ini
  workbench_app/
    apps.py        # adapts the workbench at startup (see "Workarounds")
    settings.py    # workbench.settings + this app
    scenarios.py   # BLOCKS (tag -> class) and SCENARIOS (key -> OLX)
  pages/
    workbench.py   # WorkbenchScenario: open a scenario as a learner, find one block, CSRF helper
    word_cloud.py  # WordCloud: the block's own markup (a copy also lives in the e2e suite)
  tests/
    test_word_cloud.py
```

- **Server.** `workbench_url` runs `python -m django migrate` and then `runserver --noreload` on a free
  port. Both run in a temp folder, with `DJANGO_SETTINGS_MODULE=workbench_app.settings` and
  `WORKBENCH_DATABASES` pointing to a temp sqlite file. The fixture waits for `GET /` to return 200,
  and stops the server at the end of the session.
- **Isolation.** `workbench_page` POSTs `/reset_state` before every test, so block state and Word
  Cloud's shared counts start empty.
- **Learners.** `WorkbenchScenario(page, key).goto(student="alice")`.
- **Several blocks on a page.** `scenario.block("word_cloud", "First cloud")` scopes to one block's
  wrapper (`.xblock-v1[data-block-type=...]`).
- **Deterministic layout.** d3-cloud places words with `Math.random` and drops words that don't fit.
  The page seeds `Math.random` with an init script, so the cloud is the same on every run.
- **Known bugs.** These get `pytest.mark.xfail(strict=True, reason=...)`. Once the bug is fixed the
  test passes, strict mode turns that into a failure, and that reminds you to remove the marker.

### Adding another block

1. Add its production tag to `BLOCKS` in `workbench_app/scenarios.py`, e.g. `"poll_question": "xblock_poll_question:PollBlock"`.
   Tags this repo already registers in `pyproject.toml` (the `_*_extracted` ones) must **not** be
   added. A second registration raises `AmbiguousPluginError`.
2. Add scenarios (OLX) to `SCENARIOS`.
3. Add `tests/test_<block>.py`, plus a component page object in `pages/` if the block has
   its own markup.

## Workarounds in this repo

Paths are relative to `browser_tests/workbench/python/` unless stated. Each workaround below exists because of an issue listed in the next section. Remove a workaround
once its upstream fix is released.

| # | Workaround | Where | Remove when |
|---|---|---|---|
| W1 | Replace `workbench.scenarios.init_scenarios` (and the copy imported into `runtime_util`) with a loader that adds only our `SCENARIOS` | `workbench_app/apps.py` | S1, S2 |
| W2 | Register blocks under their production tag through `XBlock.extra_entry_points` | `workbench_app/apps.py` | X1 is fixed (then the `_*_extracted` tags work) |
| W3 | Patch `WorkbenchRuntime.get_policy = lambda self, usage_id: {}` | `workbench_app/apps.py` | S3 or X3 |
| W4 | Add the `X-CSRFToken` header to `submit_studio_edits` with `page.route()` | `pages/workbench.py` | S4 |
| W5 | Run the server in a temp folder that has a `var/` directory | `conftest.py` | S5 (the temp folder still helps with L1) |
| W6 | Seed `Math.random` in the page | `conftest.py` | Never; it's a test technique, not a bug fix |
| W7 | Strict xfail `test_block_works_under_any_tag` | `tests/test_word_cloud.py` | X1 |
| W8 | `pytest.ini` filters pytest-playwright's `PytestRemovedIn10Warning` | `pytest.ini` (both suites) | pytest-playwright fixes its `base_url` fixture |

## Changes needed in other repositories

### openedx/xblock-sdk

**S1. One broken scenario hides every scenario sorted after it.**
`workbench/scenarios.py: init_scenarios()` calls `XBlock.load_classes(fail_silently=False)`, and then
`add_class_scenarios(..., fail_silently=False)` for each class. The first exception stops the loop.
For example, the invalid `_poll_question_extracted` scenario (X2) hides problem, video and word
cloud. Meanwhile `EXCLUDED_XBLOCKS` only filters the index page (`views.py:65`). Blocks in that set
are still loaded.

Proposed change:
- Use `fail_silently=True` (log a warning) in `init_scenarios`, or make it a setting.
- Skip `EXCLUDED_XBLOCKS` in `init_scenarios`, not only on the index page.

**S2. No supported way to give the workbench test-specific scenarios.**
Scenarios come only from `workbench_scenarios()` on installed classes. Tests need their own OLX, for
example `num_inputs="3"` or several blocks in one vertical. Also, `runtime_util.py` imports
`init_scenarios` by name, so patching the module attribute isn't enough.

Proposed change: a setting, for example `WORKBENCH_SCENARIOS = {"key": "<olx/>"}` or a dotted path
to a module, that adds or replaces scenarios. `reset_state` should then reload through the same
path.

**S3. `WorkbenchRuntime` lacks `get_policy()`.**
Blocks that use edx-platform's XML import path (`LegacyXmlMixin.parse_xml`) call
`runtime.get_policy(usage_id)`.

Proposed change: add `def get_policy(self, usage_id): return {}` to `WorkbenchRuntime`. The
workbench has no course policy. (This could instead be fixed in this repo; see X3.)

**S4. `studio_view` saves fail with HTTP 403 (CSRF).**
The workbench adds `X-CSRFToken` in `static/workbench/js/runtime/1.js`:

```js
$('body').on('ajaxSend', function(elm, xhr, s) {
    xhr.setRequestHeader('X-CSRFToken', $.cookie('csrftoken'));
});
```

Global `ajaxSend` events don't fire for requests made with `global: false`. XBlock's
`xblock/utils/public/studio_edit.js` (`StudioEditableXBlockMixin`) sends its save with
`global: false`, so the header is missing and Django rejects the request. Student handlers are fine;
we checked that `handle_get_state` carries the header.

Proposed change: set the header with `$.ajaxPrefilter(...)` or `$.ajaxSetup({beforeSend: ...})`. Both
apply to every request regardless of `global`.

**S5. Running from a folder without `var/` crashes at startup.**
`settings.py` writes the log to `var/workbench.log` and the default DB to `var/workbench.db`, both
relative to the working directory. Without `var/`, Django fails with
`ValueError: Unable to configure handler 'logfile'`.

Proposed change: create the folder, or log to the console unless a log path is configured.

**S6. Heavy dependency chain changes the consumer's lock.**
xblock-sdk depends on `fs-s3fs`, which pulls in `boto3`/`botocore`. botocore requires
`python-dateutil<3`, so adding xblock-sdk to this repo moved `python-dateutil` from 4.0.0 to
2.9.0.post0 for **all** dependency groups. That's because `uv.lock` resolves every group together.

Proposed change: make S3 support an optional extra (`xblock-sdk[s3]`).

**S7. No test-server helper.**
Every consumer has to write its own "migrate, start runserver on a free port, wait, stop" fixture.
The repo's own `workbench/test/` holds unit tests for the workbench itself. It has no helper for
testing blocks in a browser.

Proposed change: ship a pytest plugin or a context manager, for example `workbench.testing.run_server(scenarios=..., blocks=...) -> url`,
that handles S2 and S5.

### openedx/xblocks-core (this repo — not changed yet, by request)

**X1. Word Cloud's JS only works when the block's tag is `word_cloud`.**
`src/xblock_word_cloud/block.py` renders the wrapper with `element_class = self.scope_ids.block_type`.
`static/js/src/word_cloud.js` then finds its inputs with
`$(element).find('.word_cloud').find('input.input-cloud')`. Under this repo's own entry point,
`_word_cloud_extracted`, the wrapper class is `_word_cloud_extracted`, so `.word_cloud` matches only
the empty result `<div class="word_cloud">`. **Save then submits `{"student_words": []}`.** The block's
own `workbench_scenarios()` use `_word_cloud_extracted`, so they are broken today.

Fix: scope lookups to `element` itself (`$(element).find('input.input-cloud')`) and drop the
class-based selector. The strict xfail test (W7) then passes and its marker can be removed.

**X2. The Poll workbench scenario is invalid.**
`_poll_question_extracted`'s `workbench_scenarios()` raises
`ValueError: Poll_question definition must include at least one 'answer' tag`.

Fix: add `<answer>` elements to the scenario OLX.

**X3. `LegacyXmlMixin.parse_xml` assumes edx-platform's runtime.**
`src/xblocks_core/legacy_utils/xml_utils.py:426` calls `runtime.get_policy(keys.usage_id)`
unconditionally. That covers all 8 blocks that use the mixin: annotatable, discussion, html, lti,
poll_question, problem, video and word_cloud.

Fix: `policy = getattr(runtime, "get_policy", lambda _: {})(keys.usage_id)`. This lets the blocks
load in any runtime. It's an alternative or complement to S3.

**X4. Word Cloud SVG elements share duplicate ids.**
`static/js/src/word_cloud.js` (about lines 249–290) uses arrow functions with `$(this)` inside d3
`.attr(...)` callbacks. Arrow functions don't bind `this` to the element, so every id becomes
`..._undefined`, and `aria-describedby` points at duplicate ids.

Fix: use `function () { ... }` callbacks, or the `(d, i)` arguments d3 passes in.

Add a workbench test once fixed: every `.word_cloud svg [id]` must be unique.

### openedx/openedx-platform / frontend-app-authoring (affects the Tutor suite)

**P1. Studio's per-component "Edit" button has no accessible name.**
In the unit page iframe, the button is `<button class="btn-default edit-button action-button" data-usage-id="...">`
with an icon only. Screen readers announce it as "button", and tests have to use a CSS selector.

Fix: add `aria-label="Edit"` (translated).

**P2. Tutor dev's Django Debug Toolbar covers controls inside Studio/LMS iframes.**
This isn't a product bug. The Tutor conftest hides `#djDebug` with an init script.

### Local environment (not a code change)

**L1. A stale `xblocks_contrib.egg-info` in the repo root registers duplicate entry points.**
The folder is left from before the package was renamed to xblocks-core. Whenever the repo root is
on `sys.path` (for example `python -` run from there), `_word_cloud_extracted` and `pdf` are found
twice, and the workbench fails with `AmbiguousPluginError`. The suite avoids this by running the
server in a temp folder.

Fix: delete the folder (it's git-ignored build output).

## Gotchas learned

- **Wait for block JS before clicking.** In the LMS, a block's Save button is visible before its JS
  has bound the handler. A click then does nothing, and the test times out waiting for the request.
  This made the Tutor test fail about 1 run in 3. The LMS runtime adds `xblock-initialized` to each
  block after init, so wait until `.xblock:not(.xblock-initialized)` has count 0. The workbench runs
  init on DOM ready, before `page.goto()` returns, so it doesn't need this.
- **`get_by_role` ignores hidden elements.** After a Word Cloud submit, the inputs get `display: none`.
  `expect(cloud.inputs).to_have_count(0)` is the right check; `to_be_hidden()` on `.first` would
  pass trivially.
- **`test-results/` is cleared at the start of each run.** To keep the trace of an intermittent
  failure, use `--output <dir>` per run.
- **A dialog element can have no box.** Studio's legacy editor dialog reports as hidden while its
  content is visible. Wait on its heading instead.

## Next steps

- CI job for the workbench suite (no Tutor needed).
- Port the Tutor test to TypeScript (`@playwright/test`) and compare.
- After X1 and X4 are fixed: remove the xfail marker, and add the unique-id test.
- Apply the same pattern to other blocks (poll_question once X2 is fixed, html, annotatable).
