"""
Page objects for the Studio (authoring MFE) unit page and the legacy XBlock editor.

The unit page renders components inside a Studio iframe (``xblock-iframe``),
and the legacy editor opens a second iframe (``/xblock/<id>/action/edit``).
"""

import re

from playwright.sync_api import FrameLocator, Locator, Page, expect

from config import Settings


class StudioUnitPage:
    def __init__(self, page: Page, settings: Settings):
        self.page = page
        self.settings = settings
        self.preview: FrameLocator = page.frame_locator('iframe[name="xblock-iframe"]')

    def goto(self, unit_key: str) -> "StudioUnitPage":
        self.page.goto(f"{self.settings.authoring_mfe_url}/course/{self.settings.course_key}/container/{unit_key}")
        expect(self.page.get_by_role("button", name="Add Component: Advanced")).to_be_visible()
        return self

    def add_advanced_component(self, name: str) -> str:
        """Add a component from the "Advanced" list and return its usage key."""
        self.page.get_by_role("button", name="Add Component: Advanced").click()
        dialog = self.page.get_by_role("dialog", name="Add advanced component")
        dialog.get_by_role("radio", name=name).check()
        with self.page.expect_response(lambda r: r.request.method == "POST" and r.url.endswith("/xblock/")) as created:
            dialog.get_by_role("button", name="Select").click()
        expect(dialog).to_be_hidden()
        return created.value.json()["locator"]

    def edit(self, usage_key: str) -> "XBlockEditor":
        # The edit button is icon-only (no accessible name), so match it by its usage key.
        self.preview.locator(f'button.edit-button[data-usage-id="{usage_key}"]').click()
        return XBlockEditor(self.page)

    def publish(self) -> None:
        with self.page.expect_response(
            lambda r: r.request.method == "POST" and "make_public" in (r.request.post_data or "")
        ) as published:
            self.page.get_by_role("button", name="Publish").click()
        assert published.value.ok, f"Publish failed: HTTP {published.value.status}"


class XBlockEditor:
    """The legacy settings editor (``StudioEditableXBlockMixin.studio_view``) shown in a modal iframe."""

    IFRAME = 'iframe[src*="/action/edit"]'

    def __init__(self, page: Page):
        self.page = page
        self.dialog: Locator = page.frame_locator(self.IFRAME).get_by_role("dialog", name=re.compile(r"^Editing:"))
        # The dialog element itself has no box, so wait on its heading.
        expect(self.dialog.get_by_role("heading", name=re.compile(r"^Editing:"))).to_be_visible()

    def fill(self, label: str, value: str) -> "XBlockEditor":
        self.dialog.get_by_label(label, exact=True).fill(value)
        return self

    def select(self, label: str, option: str) -> "XBlockEditor":
        self.dialog.get_by_label(label, exact=True).select_option(label=option)
        return self

    def save(self) -> None:
        with self.page.expect_response(lambda r: r.url.endswith("/handler/submit_studio_edits")) as saved:
            self.dialog.get_by_role("link", name="Save").click()
        assert saved.value.ok, f"Saving settings failed: HTTP {saved.value.status}"
        expect(self.page.locator(self.IFRAME)).to_have_count(0)
