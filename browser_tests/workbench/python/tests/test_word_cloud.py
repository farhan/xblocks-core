"""
Word Cloud in the xblock-sdk workbench: the real student_view, JavaScript and
handlers in a browser, without an Open edX stack.

Scenarios are defined in ``workbench_app/scenarios.py``.
"""

import pytest
from playwright.sync_api import Page, expect

from pages.word_cloud import WordCloud
from pages.workbench import WorkbenchScenario


def open_cloud(page: Page, scenario: str, student: str = "learner") -> WordCloud:
    WorkbenchScenario(page, scenario).goto(student=student)
    return WordCloud(page, page)


def test_default_block_renders(workbench_page: Page):
    cloud = open_cloud(workbench_page, "word_cloud_default")

    expect(workbench_page.get_by_role("heading", name="Word cloud")).to_be_visible()
    expect(cloud.inputs).to_have_count(5)
    expect(cloud.save_button).to_be_visible()
    expect(cloud.your_words).to_have_count(0)


def test_settings_change_what_learners_see(workbench_page: Page):
    cloud = open_cloud(workbench_page, "word_cloud_configured")

    expect(workbench_page.get_by_role("heading", name="Fruits")).to_be_visible()
    expect(workbench_page.get_by_role("group", name="Name three fruits")).to_be_visible()
    expect(cloud.inputs).to_have_count(3)
    expect(cloud.inputs.first).to_have_accessible_name("1 of 3")


def test_submitted_words_are_normalized(workbench_page: Page):
    cloud = open_cloud(workbench_page, "word_cloud_configured")

    cloud.submit(["apple", "  Banana ", "APPLE"])

    expect(cloud.inputs).to_have_count(0)
    expect(cloud.total).to_have_text("3 words submitted in total.")
    expect(cloud.your_words).to_have_text(["apple 67%", "banana 33%"])
    expect(cloud.cloud_words.filter(has_text="apple")).to_have_count(1)


def test_empty_inputs_are_ignored(workbench_page: Page):
    cloud = open_cloud(workbench_page, "word_cloud_configured")

    cloud.submit(["kiwi", "", "   "])

    expect(cloud.total).to_have_text("1 words submitted in total.")
    expect(cloud.your_words).to_have_text(["kiwi 100%"])


def test_submission_persists_after_reload(workbench_page: Page):
    cloud = open_cloud(workbench_page, "word_cloud_configured")
    cloud.submit(["mango", "", ""])

    workbench_page.reload()

    expect(cloud.your_words).to_have_text(["mango 100%"])
    expect(cloud.inputs).to_have_count(0)


def test_words_from_all_learners_are_combined(workbench_page: Page):
    open_cloud(workbench_page, "word_cloud_configured", student="alice").submit(["apple", "banana", "apple"])

    bob = open_cloud(workbench_page, "word_cloud_configured", student="bob")
    bob.submit(["apple", "cherry", ""])

    # Totals and percents cover everyone's words; "Your words" lists only Bob's.
    expect(bob.total).to_have_text("5 words submitted in total.")
    expect(bob.your_words).to_have_text(["apple 60%", "cherry 20%"])
    expect(bob.cloud_words).to_have_text(["apple", "banana", "cherry"])


def test_percents_can_be_hidden(workbench_page: Page):
    cloud = open_cloud(workbench_page, "word_cloud_no_percents")

    cloud.submit(["fig", "date"])

    expect(cloud.your_words).to_have_text(["fig", "date"])


def test_cloud_shows_only_the_top_words(workbench_page: Page):
    open_cloud(workbench_page, "word_cloud_top_one", student="alice").submit(["pear", "pear", "lime"])

    cloud = open_cloud(workbench_page, "word_cloud_top_one", student="bob")
    cloud.submit(["pear", "", ""])

    expect(cloud.cloud_words).to_have_text(["pear"])


def test_blocks_on_the_same_page_are_independent(workbench_page: Page):
    scenario = WorkbenchScenario(workbench_page, "word_cloud_two_blocks").goto()
    first = WordCloud(workbench_page, scenario.block("word_cloud", "First cloud"))
    second = WordCloud(workbench_page, scenario.block("word_cloud", "Second cloud"))

    first.submit(["orange"])

    expect(first.your_words).to_have_text(["orange 100%"])
    expect(second.inputs).to_have_count(1)
    expect(second.your_words).to_have_count(0)


def test_studio_view_edits_change_the_student_view(workbench_page: Page):
    studio = WorkbenchScenario(workbench_page, "word_cloud_default").goto(view="studio_view")
    studio.send_csrf_token_with_studio_saves()
    workbench_page.get_by_role("textbox", name="Display Name").fill("Edited cloud")
    workbench_page.get_by_role("spinbutton", name="Inputs").fill("2")
    with workbench_page.expect_response(lambda r: "/submit_studio_edits" in r.url) as saved:
        workbench_page.get_by_role("link", name="Save").click()
    assert saved.value.ok

    cloud = open_cloud(workbench_page, "word_cloud_default")
    expect(workbench_page.get_by_role("heading", name="Edited cloud")).to_be_visible()
    expect(cloud.inputs).to_have_count(2)


@pytest.mark.xfail(
    strict=True,
    reason=(
        "word_cloud.js finds its inputs with '.word_cloud', but the wrapper class is the block type, "
        "so under any tag other than 'word_cloud' (like this repo's '_word_cloud_extracted') it submits no words. "
        "Remove this marker once the JS is fixed."
    ),
)
def test_block_works_under_any_tag(workbench_page: Page):
    cloud = open_cloud(workbench_page, "word_cloud_extracted_tag")

    cloud.submit(["grape"])

    expect(cloud.your_words).to_have_text(["grape 100%"], timeout=5000)
