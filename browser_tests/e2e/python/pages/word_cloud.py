"""
The Word Cloud block's own markup (``templates/word_cloud.html``).

Used for the Studio preview and the LMS learner view, which render the same
``student_view`` inside different iframes.

Copies live in the workbench suite and in ``browser_tests/e2e/ts/pages/wordCloud.ts``,
so each suite stands alone. Keep them in sync when the block's markup changes.
"""

import re

from playwright.sync_api import FrameLocator, Locator, Page

# Anything that can locate elements: the page itself, an iframe, or one block on a page.
Scope = Page | FrameLocator | Locator


class WordCloud:
    """A rendered Word Cloud block inside ``content``."""

    def __init__(self, page: Page, content: Scope):
        self.page = page
        self.content = content
        self.inputs: Locator = content.get_by_role("textbox", name=re.compile(r"^\d+ of \d+$"))
        self.save_button: Locator = content.get_by_role("button", name="Save")
        self.total: Locator = content.locator("p.total_num_words")
        self.your_words: Locator = content.locator("ul.your_words > li")
        self.cloud_words: Locator = content.locator(".word_cloud svg text")

    def submit(self, words: list[str]) -> None:
        for field, word in zip(self.inputs.all(), words, strict=False):
            field.fill(word)
        with self.page.expect_response(lambda r: "/handle_submit_state" in r.url) as submitted:
            self.save_button.click()
        assert submitted.value.ok, f"Submitting words failed: HTTP {submitted.value.status}"
