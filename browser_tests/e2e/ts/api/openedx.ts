/**
 * HTTP helpers for test setup (login, course, units, enrollment).
 *
 * Setup goes through the APIs instead of the UI: it is faster, more reliable,
 * and keeps each test focused on the flow it actually checks. All calls use the
 * browser context's request client, so cookies are shared with its pages.
 */
import type { APIResponse, BrowserContext } from '@playwright/test';

import type { Settings, User } from '../config';

async function check(response: APIResponse, action: string): Promise<APIResponse> {
  if (!response.ok()) {
    throw new Error(`${action} failed: HTTP ${response.status()} ${(await response.text()).slice(0, 500)}`);
  }
  return response;
}

async function csrfHeaders(context: BrowserContext, baseUrl: string): Promise<Record<string, string>> {
  const token = (await context.cookies(baseUrl)).find((c) => c.name === 'csrftoken')?.value;
  if (!token) throw new Error(`No csrftoken cookie for ${baseUrl}`);
  return { 'X-CSRFToken': token, Referer: `${baseUrl}/`, Accept: 'application/json' };
}

/** Log in to the LMS; the session/JWT cookies are shared with the MFEs. */
export async function login(context: BrowserContext, s: Settings, user: User): Promise<void> {
  await check(await context.request.get(`${s.lmsUrl}/login`), 'Fetch CSRF token');
  await check(
    await context.request.post(`${s.lmsUrl}/api/user/v2/account/login_session/`, {
      form: { email_or_username: user.username, password: user.password },
      headers: await csrfHeaders(context, s.lmsUrl),
    }),
    `Login as ${user.username}`,
  );
}

/** Studio has its own session, created by SSO through the LMS. */
export async function loginStudio(context: BrowserContext, s: Settings): Promise<void> {
  const page = await context.newPage();
  await page.goto(`${s.studioUrl}/login/`);
  await page.waitForURL(`${s.authoringMfeUrl}/**`);
  await page.close();
}

/** Enroll the logged-in user in the e2e course (idempotent). */
export async function enroll(context: BrowserContext, s: Settings): Promise<void> {
  await check(
    await context.request.post(`${s.lmsUrl}/api/enrollment/v1/enrollment`, {
      data: { course_details: { course_id: s.courseKey } },
      headers: await csrfHeaders(context, s.lmsUrl),
    }),
    'Enroll',
  );
}

/** Studio JSON endpoints, used by a context already logged in to Studio. */
export class StudioApi {
  constructor(
    readonly context: BrowserContext,
    readonly s: Settings,
  ) {}

  private get(path: string): Promise<APIResponse> {
    return this.context.request.get(`${this.s.studioUrl}${path}`, { headers: { Accept: 'application/json' } });
  }

  private async post(path: string, data: object, action: string): Promise<any> {
    const response = await this.context.request.post(`${this.s.studioUrl}${path}`, {
      data,
      headers: await csrfHeaders(this.context, this.s.studioUrl),
    });
    return (await check(response, action)).json();
  }

  /** Create the course if needed, start it in the past, and enable the Word Cloud component. */
  async ensureCourse(): Promise<void> {
    const key = this.s.courseKey;
    let details = await this.get(`/settings/details/${key}`);
    if (details.status() === 404) {
      await this.post(
        '/course/',
        { org: this.s.courseOrg, number: this.s.courseNumber, run: this.s.courseRun, display_name: this.s.courseName },
        'Create course',
      );
      details = await this.get(`/settings/details/${key}`);
    }
    const courseDetails = await (await check(details, 'Read course details')).json();

    // New courses start in the future; learners can't see content until the start date.
    // Only save when needed: saving course details makes Studio reindex the whole course,
    // which gets slow as test units accumulate.
    const start = courseDetails.start_date ? new Date(courseDetails.start_date) : undefined;
    if (!start || start > new Date()) {
      courseDetails.start_date = '2020-01-01T00:00:00Z';
      await this.post(`/settings/details/${key}`, courseDetails, 'Set course start date');
    }

    const advanced = await (await check(await this.get(`/settings/advanced/${key}`), 'Read advanced settings')).json();
    const modules: string[] = advanced.advanced_modules.value;
    if (!modules.includes('word_cloud')) {
      await this.post(
        `/settings/advanced/${key}`,
        { advanced_modules: { value: [...modules, 'word_cloud'] } },
        'Enable word_cloud',
      );
    }
  }

  /** Create a child block and return its usage key. */
  async createBlock(parent: string, category: string, displayName: string): Promise<string> {
    const data = { parent_locator: parent, category, display_name: displayName };
    return (await this.post('/xblock/', data, `Create ${category}`)).locator;
  }

  /** Create section > subsection > unit and return the unit's usage key. */
  async createUnit(name: string): Promise<string> {
    const section = await this.createBlock(this.s.courseUsageKey, 'chapter', `${name} section`);
    const subsection = await this.createBlock(section, 'sequential', `${name} subsection`);
    return this.createBlock(subsection, 'vertical', name);
  }
}
