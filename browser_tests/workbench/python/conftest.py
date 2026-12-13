"""
Fixtures for the workbench suite: tests against the xblock-sdk workbench.

The workbench runs as a separate Django server (``workbench_app.settings``)
with a fresh sqlite database per test session. It needs no Open edX stack and
no ``.env``, so these tests can run in CI. Tests get pages from
pytest-playwright's ``new_context``, so ``--tracing``, ``--video`` and
``--screenshot`` apply to them.
"""

import json
import os
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import pytest
from playwright.sync_api import Page

SUITE_DIR = Path(__file__).resolve().parent

# Word Cloud lays words out with Math.random (d3-cloud) and can drop words that
# don't fit. A seeded generator makes the layout the same on every run.
SEEDED_RANDOM = """
(() => {
  let seed = 42;
  Math.random = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();
"""


def _free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def _wait_until_up(url: str, process: subprocess.Popen, log_file: Path, timeout: float = 60) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if process.poll() is not None:
            break
        try:
            with urllib.request.urlopen(url, timeout=2) as response:
                if response.status == 200:
                    return
        except OSError:
            time.sleep(0.5)
    raise RuntimeError(f"Workbench did not start at {url}. Server log:\n{log_file.read_text()[-3000:]}")


@pytest.fixture(scope="session")
def browser_context_args(browser_context_args):
    return {**browser_context_args, "viewport": {"width": 1400, "height": 1000}}


@pytest.fixture(scope="session")
def workbench_url(tmp_path_factory) -> str:
    """Start the workbench server for the session and return its base URL."""
    # Run outside the repo root: stale *.egg-info there can register duplicate
    # entry points, and the workbench writes its logs to ./var.
    workdir = tmp_path_factory.mktemp("workbench")
    (workdir / "var").mkdir()
    log_file = workdir / "server.log"
    env = {
        **os.environ,
        "DJANGO_SETTINGS_MODULE": "workbench_app.settings",
        "PYTHONPATH": os.pathsep.join(filter(None, [str(SUITE_DIR), os.environ.get("PYTHONPATH")])),
        "WORKBENCH_DATABASES": json.dumps(
            {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": str(workdir / "workbench.db")}}
        ),
    }
    django_admin = [sys.executable, "-m", "django"]
    subprocess.run([*django_admin, "migrate", "--verbosity", "0"], cwd=workdir, env=env, check=True)

    port = _free_port()
    url = f"http://127.0.0.1:{port}"
    with log_file.open("w") as log:
        process = subprocess.Popen(
            [*django_admin, "runserver", f"127.0.0.1:{port}", "--noreload"],
            cwd=workdir,
            env=env,
            stdout=log,
            stderr=subprocess.STDOUT,
        )
    try:
        _wait_until_up(f"{url}/", process, log_file)
        yield url
    finally:
        process.terminate()
        process.wait(timeout=10)


@pytest.fixture
def workbench_page(new_context, workbench_url: str) -> Page:
    """A page on a clean workbench: all block state is reset before each test."""
    context = new_context(base_url=workbench_url)
    context.add_init_script(SEEDED_RANDOM)
    reset = context.request.post(f"{workbench_url}/reset_state", headers={"Referer": f"{workbench_url}/"})
    assert reset.ok, f"Resetting workbench state failed: HTTP {reset.status}"
    return context.new_page()
