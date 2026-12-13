/**
 * Settings for the e2e tests, read from environment variables.
 *
 * Values come from `browser_tests/e2e/.env` (git-ignored) when present; real
 * environment variables take precedence. See `browser_tests/e2e/.env.example`.
 */
import path from 'node:path';

import dotenv from 'dotenv';

export const E2E_DIR = path.resolve(__dirname, '..');
export const AUTH_DIR = path.join(__dirname, '.auth');
export const STAFF_STATE = path.join(AUTH_DIR, 'staff.json');
export const LEARNER_STATE = path.join(AUTH_DIR, 'learner.json');

dotenv.config({ path: path.join(E2E_DIR, '.env'), quiet: true });

function required(name: string): string {
  const value = (process.env[name] ?? '').trim();
  if (!value) {
    throw new Error(
      `Missing required setting ${name}. ` +
        'Copy browser_tests/e2e/.env.example to browser_tests/e2e/.env and fill it in.',
    );
  }
  return value;
}

export interface User {
  username: string;
  password: string;
}

export interface Settings {
  lmsUrl: string;
  studioUrl: string;
  authoringMfeUrl: string;
  staff: User;
  learner: User;
  courseOrg: string;
  courseNumber: string;
  courseRun: string;
  courseName: string;
  timeoutMs: number;
  courseKey: string;
  courseUsageKey: string;
}

let cached: Settings | undefined;

export function settings(): Settings {
  if (cached) return cached;
  const org = required('COURSE_ORG');
  const number = required('COURSE_NUMBER');
  const run = required('COURSE_RUN');
  cached = {
    lmsUrl: required('LMS_URL').replace(/\/$/, ''),
    studioUrl: required('STUDIO_URL').replace(/\/$/, ''),
    authoringMfeUrl: required('AUTHORING_MFE_URL').replace(/\/$/, ''),
    staff: { username: required('STAFF_USERNAME'), password: required('STAFF_PASSWORD') },
    learner: { username: required('LEARNER_USERNAME'), password: required('LEARNER_PASSWORD') },
    courseOrg: org,
    courseNumber: number,
    courseRun: run,
    courseName: required('COURSE_NAME'),
    timeoutMs: Number(process.env.E2E_TIMEOUT_MS ?? 30_000),
    courseKey: `course-v1:${org}+${number}+${run}`,
    courseUsageKey: `block-v1:${org}+${number}+${run}+type@course+block@course`,
  };
  return cached;
}

/**
 * Tutor dev shows the Django Debug Toolbar, which covers controls inside Studio/LMS iframes.
 * Init scripts run in every frame, so this hides it everywhere. It's a no-op where it's absent.
 */
export const HIDE_DEBUG_TOOLBAR = `
document.addEventListener('DOMContentLoaded', () => {
  const style = document.createElement('style');
  style.textContent = '#djDebug { display: none !important; }';
  document.head.appendChild(style);
});
`;
