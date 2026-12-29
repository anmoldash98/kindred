import { hasPrebuiltShortcutLink } from '../scheduled-message-service';

describe('scheduled-message-service shortcut helpers', () => {
  it('validates iCloud Shortcut links', () => {
    expect(hasPrebuiltShortcutLink('')).toBe(false);
    expect(hasPrebuiltShortcutLink('https://example.com/shortcuts/123')).toBe(false);
    expect(
      hasPrebuiltShortcutLink('https://www.icloud.com/shortcuts/1234567890abcdef1234567890abcdef'),
    ).toBe(true);
    expect(hasPrebuiltShortcutLink('https://icloud.com/shortcuts/abc_123-XYZ')).toBe(true);
  });
});
