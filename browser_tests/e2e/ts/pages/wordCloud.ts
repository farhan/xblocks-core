/**
 * The Word Cloud block's own markup (`templates/word_cloud.html`).
 *
 * Used for the Studio preview and the LMS learner view, which render the same
 * `student_view` inside different iframes.
 *
 * Python copies live in the workbench suite and in `browser_tests/e2e/python/pages/word_cloud.py`,
 * so each suite stands alone. Keep them in sync when the block's markup changes.
 */
import { expect, type FrameLocator, type Locator, type Page } from '@playwright/test';

/** Anything that can locate elements: the page itself, an iframe, or one block on a page. */
export type Scope = Page | FrameLocator | Locator;

export class WordCloud {
  readonly inputs: Locator;
  readonly saveButton: Locator;
  readonly total: Locator;
  readonly yourWords: Locator;
  readonly cloudWords: Locator;

  constructor(
    readonly page: Page,
    content: Scope,
  ) {
    this.inputs = content.getByRole('textbox', { name: /^\d+ of \d+$/ });
    this.saveButton = content.getByRole('button', { name: 'Save' });
    this.total = content.locator('p.total_num_words');
    this.yourWords = content.locator('ul.your_words > li');
    this.cloudWords = content.locator('.word_cloud svg text');
  }

  async submit(words: string[]): Promise<void> {
    const fields = await this.inputs.all();
    for (const [i, word] of words.entries()) {
      if (fields[i]) await fields[i].fill(word);
    }
    const submitted = this.page.waitForResponse((r) => r.url().includes('/handle_submit_state'));
    await this.saveButton.click();
    const response = await submitted;
    expect(response.ok(), `Submitting words failed: HTTP ${response.status()}`).toBeTruthy();
  }
}
