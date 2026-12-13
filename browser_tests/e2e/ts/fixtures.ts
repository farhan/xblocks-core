/**
 * Fixtures for the e2e tests.
 *
 * `staffPage` and `learnerPage` are pages in their own browser contexts, already
 * logged in through the storage state saved by `tests/auth.setup.ts`.
 */
import { type Browser, type BrowserContext, type Page, test as base } from '@playwright/test';

import { StudioApi } from './api/openedx';
import { HIDE_DEBUG_TOOLBAR, LEARNER_STATE, STAFF_STATE, type Settings, settings } from './config';

export async function newContext(browser: Browser, s: Settings, storageState?: string): Promise<BrowserContext> {
  const context = await browser.newContext({ storageState, viewport: { width: 1400, height: 1000 } });
  context.setDefaultTimeout(s.timeoutMs);
  await context.addInitScript(HIDE_DEBUG_TOOLBAR);
  return context;
}

type Fixtures = {
  s: Settings;
  staffPage: Page;
  learnerPage: Page;
  studioApi: StudioApi;
};

export const test = base.extend<Fixtures>({
  // eslint-disable-next-line no-empty-pattern
  s: async ({}, use) => {
    await use(settings());
  },
  staffPage: async ({ browser, s }, use) => {
    const context = await newContext(browser, s, STAFF_STATE);
    await use(await context.newPage());
    await context.close();
  },
  learnerPage: async ({ browser, s }, use) => {
    const context = await newContext(browser, s, LEARNER_STATE);
    await use(await context.newPage());
    await context.close();
  },
  studioApi: async ({ staffPage, s }, use) => {
    await use(new StudioApi(staffPage.context(), s));
  },
});

export { expect } from '@playwright/test';
