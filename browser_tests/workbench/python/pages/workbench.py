"""
Page object for a scenario in the xblock-sdk workbench.

Blocks render directly in the page (no iframe). ``?student=<id>`` selects the
learner, so one page can act as several learners.
"""

from playwright.sync_api import Locator, Page, expect


class WorkbenchScenario:
    def __init__(self, page: Page, scenario: str):
        self.page = page
        self.scenario = scenario

    def goto(self, student: str = "learner", view: str = "student_view") -> "WorkbenchScenario":
        self.page.goto(f"/scenario/{self.scenario}/{view}/?student={student}")
        expect(self.page.get_by_text(f"Current view: {view}")).to_be_visible()
        return self

    def block(self, block_type: str, display_name: str) -> Locator:
        """One block in a scenario with several: its wrapper, found by type and heading."""
        return self.page.locator(f'.xblock-v1[data-block-type="{block_type}"]').filter(
            has=self.page.get_by_role("heading", name=display_name, exact=True)
        )

    def send_csrf_token_with_studio_saves(self) -> None:
        """
        Add the CSRF header to studio_view saves.

        The workbench adds X-CSRFToken through a jQuery ``ajaxSend`` hook that the
        studio_view editor's request doesn't go through, so the save gets HTTP 403.
        """
        context = self.page.context

        def add_token(route):
            token = next(c["value"] for c in context.cookies(route.request.url) if c["name"] == "csrftoken")
            route.continue_(headers={**route.request.headers, "x-csrftoken": token})

        self.page.route("**/submit_studio_edits/**", add_token)
