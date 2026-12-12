"""
Fixtures shared by all e2e tests.

Tests get pages from pytest-playwright's ``new_context``, so ``--tracing``,
``--video`` and ``--screenshot`` apply to them.
"""

import pytest


@pytest.fixture(scope="session")
def browser_context_args(browser_context_args):
    return {**browser_context_args, "viewport": {"width": 1400, "height": 1000}}
