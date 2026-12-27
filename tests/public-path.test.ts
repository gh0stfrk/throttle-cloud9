import { describe, expect, it } from 'vitest';
import { resolvePublicPath } from '../src/assets/public-path';

describe('resolvePublicPath', () => {
  it('keeps root paths as they are when the site is served from the root', () => {
    expect(resolvePublicPath('/sponsors/a.png', '/')).toBe('/sponsors/a.png');
  });

  it('moves root paths under a subfolder base, such as GitHub Pages', () => {
    expect(resolvePublicPath('/sponsors/a.png', '/throttle-cloud9/')).toBe('/throttle-cloud9/sponsors/a.png');
    expect(resolvePublicPath('sponsors/a.png', '/throttle-cloud9/')).toBe('/throttle-cloud9/sponsors/a.png');
    expect(resolvePublicPath('./sponsors/a.png', '/throttle-cloud9')).toBe('/throttle-cloud9/sponsors/a.png');
  });

  it('works with a relative base', () => {
    expect(resolvePublicPath('/sponsors/a.png', './')).toBe('./sponsors/a.png');
  });

  it('leaves full URLs and data URLs alone', () => {
    expect(resolvePublicPath('https://example.com/a.png', '/x/')).toBe('https://example.com/a.png');
    expect(resolvePublicPath('//cdn.example.com/a.png', '/x/')).toBe('//cdn.example.com/a.png');
    expect(resolvePublicPath('data:image/png;base64,AAAA', '/x/')).toBe('data:image/png;base64,AAAA');
  });
});
