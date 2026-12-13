"""
Django settings for the test workbench: xblock-sdk's settings plus ``workbench_app``.

The database comes from ``WORKBENCH_DATABASES`` (set by the test fixture), so
each test session starts from an empty database.
"""

from workbench.settings import *  # noqa: F403

INSTALLED_APPS = [*INSTALLED_APPS, "workbench_app.apps.WorkbenchTestConfig"]  # noqa: F405
