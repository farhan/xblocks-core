/**
 * Page objects for the Studio (authoring MFE) unit page and the legacy XBlock editor.
 *
 * The unit page renders components inside a Studio iframe (`xblock-iframe`),
 * and the legacy editor opens a second iframe (`/xblock/<id>/action/edit`).
 */
import { expect, type FrameLocator, type Locator, type Page } from '@playwright/test';

import type { Settings } from '../config';

export class StudioUnitPage {
  readonly preview: FrameLocator;

  constructor(
    readonly page: Page,
    readonly s: Settings,
  ) {
    this.preview = page.frameLocator('iframe[name="xblock-iframe"]');
  }

  async goto(unitKey: string): Promise<this> {
    await this.page.goto(`${this.s.authoringMfeUrl}/course/${this.s.courseKey}/container/${unitKey}`);
    await expect(this.page.getByRole('button', { name: 'Add Component: Advanced' })).toBeVisible();
    return this;
  }

  /** Add a component from the "Advanced" list and return its usage key. */
  async addAdvancedComponent(name: string): Promise<string> {
    await this.page.getByRole('button', { name: 'Add Component: Advanced' }).click();
    const dialog = this.page.getByRole('dialog', { name: 'Add advanced component' });
    await dialog.getByRole('radio', { name }).check();
    const created = this.page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/xblock/'));
    await dialog.getByRole('button', { name: 'Select' }).click();
    const response = await created;
    await expect(dialog).toBeHidden();
    const usageKey: string = (await response.json()).locator;
    await this.reloadPreview(usageKey);
    return usageKey;
  }

  /** The rendered view of one block in the preview. */
  block(usageKey: string): Locator {
    return this.preview.locator(`.xblock[data-usage-id="${usageKey}"]`);
  }

  /**
   * Reload the page, so the preview shows the saved block exactly once.
   *
   * After an add or a save, Studio re-renders the block in place. That can race
   * with its own preview refresh and leave two copies of the block on the page
   * until the next reload (one block on the server, rendered twice).
   */
  async reloadPreview(usageKey: string): Promise<void> {
    await this.page.reload();
    await expect(this.page.getByRole('button', { name: 'Add Component: Advanced' })).toBeVisible();
    await expect(this.block(usageKey)).toHaveCount(1);
  }

  async edit(usageKey: string): Promise<XBlockEditor> {
    // The edit button is icon-only (no accessible name), so match it by its usage key.
    await this.preview.locator(`button.edit-button[data-usage-id="${usageKey}"]`).click();
    const editor = new XBlockEditor(this, usageKey);
    await editor.waitUntilOpen();
    return editor;
  }

  async publish(): Promise<void> {
    const published = this.page.waitForResponse(
      (r) => r.request().method() === 'POST' && (r.request().postData() ?? '').includes('make_public'),
    );
    await this.page.getByRole('button', { name: 'Publish' }).click();
    const response = await published;
    expect(response.ok(), `Publish failed: HTTP ${response.status()}`).toBeTruthy();
  }
}

/** The legacy settings editor (`StudioEditableXBlockMixin.studio_view`) shown in a modal iframe. */
export class XBlockEditor {
  static readonly IFRAME = 'iframe[src*="/action/edit"]';
  readonly dialog: Locator;

  readonly page: Page;

  constructor(
    readonly unit: StudioUnitPage,
    readonly usageKey: string,
  ) {
    this.page = unit.page;
    this.dialog = this.page.frameLocator(XBlockEditor.IFRAME).getByRole('dialog', { name: /^Editing:/ });
  }

  async waitUntilOpen(): Promise<void> {
    // The dialog element itself has no box, so wait on its heading.
    await expect(this.dialog.getByRole('heading', { name: /^Editing:/ })).toBeVisible();
  }

  async fill(label: string, value: string): Promise<this> {
    await this.dialog.getByLabel(label, { exact: true }).fill(value);
    return this;
  }

  async save(): Promise<void> {
    const saved = this.page.waitForResponse((r) => r.url().endsWith('/handler/submit_studio_edits'));
    await this.dialog.getByRole('link', { name: 'Save' }).click();
    const response = await saved;
    expect(response.ok(), `Saving settings failed: HTTP ${response.status()}`).toBeTruthy();
    await expect(this.page.locator(XBlockEditor.IFRAME)).toHaveCount(0);
    await this.unit.reloadPreview(this.usageKey);
  }
}
