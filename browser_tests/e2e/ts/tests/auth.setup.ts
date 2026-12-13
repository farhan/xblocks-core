/**
 * Setup project (runs before the tests, see playwright.config.ts).
 *
 * Each role logs in once through the API and saves its cookies as storage state,
 * which every test reuses. Staff also makes sure the course from `.env` is ready.
 */
import { test as setup } from '@playwright/test';

import { enroll, login, loginStudio, StudioApi } from '../api/openedx';
import { LEARNER_STATE, settings, STAFF_STATE } from '../config';
import { newContext } from '../fixtures';

// The learner enrolls in the course that the staff step creates.
setup.describe.configure({ mode: 'serial' });

setup('staff: log in and prepare the course', async ({ browser }) => {
  const s = settings();
  const context = await newContext(browser, s);
  await login(context, s, s.staff);
  await loginStudio(context, s);
  await new StudioApi(context, s).ensureCourse();
  await context.storageState({ path: STAFF_STATE });
  await context.close();
});

setup('learner: log in and enroll', async ({ browser }) => {
  const s = settings();
  const context = await newContext(browser, s);
  await login(context, s, s.learner);
  await enroll(context, s);
  await context.storageState({ path: LEARNER_STATE });
  await context.close();
});
