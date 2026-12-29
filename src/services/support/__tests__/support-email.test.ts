import { buildSupportMailtoUrl, SUPPORT_EMAIL } from '../support-email';

describe('support email links', () => {
  const diagnostics = { appVersion: '1.0.0', platformLabel: 'iOS 17.5' };

  it('prefills subject and body for a feature request', () => {
    const url = buildSupportMailtoUrl('feature_request', diagnostics);
    expect(url.startsWith(`mailto:${SUPPORT_EMAIL}?`)).toBe(true);
    const decoded = decodeURIComponent(url);
    expect(decoded).toContain('subject=Kindred Feature Request');
    expect(decoded).toContain("Here's an idea for Kindred:");
    expect(decoded).toContain('Kindred 1.0.0 · iOS 17.5');
  });

  it('prefills subject and body for a bug report', () => {
    const url = buildSupportMailtoUrl('bug_report', diagnostics);
    expect(url.startsWith(`mailto:${SUPPORT_EMAIL}?`)).toBe(true);
    const decoded = decodeURIComponent(url);
    expect(decoded).toContain('subject=Kindred Bug Report');
    expect(decoded).toContain('What happened:');
    expect(decoded).toContain('Steps to reproduce (optional):');
    expect(decoded).toContain('Kindred 1.0.0 · iOS 17.5');
  });
});
