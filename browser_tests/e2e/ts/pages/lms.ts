/**
 * Page object for a unit in the Learning MFE.
 *
 * The unit's blocks render inside the LMS iframe `#unit-iframe`.
 */
import { expect, type FrameLocator, type Page } from '@playwright/test';

import type { Settings } from '../config';

export class LearnerUnitPage {
  readonly content: FrameLocator;

  constructor(
    readonly page: Page,
    readonly s: Settings,
  ) {
    this.content = page.frameLocator('#unit-iframe');
  }

  async goto(unitKey: string): Promise<this> {
    // jump_to redirects to the unit's Learning MFE URL.
    await this.page.goto(`${this.s.lmsUrl}/courses/${this.s.courseKey}/jump_to/${unitKey}`);
    // Blocks are visible before their JS has run; clicking then does nothing. The LMS
    // runtime adds "xblock-initialized" to each block once its JS init has run.
    await expect(this.content.locator('.xblock').first()).toBeAttached();
    await expect(this.content.locator('.xblock:not(.xblock-initialized)')).toHaveCount(0);
    return this;
  }
}
