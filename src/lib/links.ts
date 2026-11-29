import { PLATFORM } from './device';

export const REPO_URL = 'https://github.com/c-macgillivary/pll-recognition-trainer';

/** A new bug report, with the device and browser already filled in. */
export function bugReportUrl(): string {
  const params = new URLSearchParams({
    template: 'bug_report.yml',
    device: PLATFORM === 'mobile' ? 'Phone or tablet' : 'Computer',
    browser: typeof navigator === 'undefined' ? '' : navigator.userAgent,
  });
  return `${REPO_URL}/issues/new?${params}`;
}

export const featureRequestUrl = `${REPO_URL}/issues/new?template=feature_request.yml`;
export const issuesUrl = `${REPO_URL}/issues`;
