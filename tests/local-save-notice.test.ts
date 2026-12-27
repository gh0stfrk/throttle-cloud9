import { describe, expect, it } from 'vitest';
import { LOCAL_SAVE_NOTICE } from '../src/config';
import { getLocalSaveNotice, localSaveNoticeHtml } from '../src/render/local-save-notice';

const off = { ...LOCAL_SAVE_NOTICE, enabled: false };

describe('local-save notice (website build)', () => {
  it('is on in this build and says scores and ghosts stay in this browser', () => {
    expect(LOCAL_SAVE_NOTICE.enabled).toBe(true);
    const text = getLocalSaveNotice('attract');
    expect(text).toMatch(/SCORES/);
    expect(text).toMatch(/GHOST/);
    expect(text).toMatch(/THIS BROWSER/);
  });

  it('uses the full line everywhere except the results screen', () => {
    expect(getLocalSaveNotice('attract')).toBe(LOCAL_SAVE_NOTICE.full);
    expect(getLocalSaveNotice('leaderboard')).toBe(LOCAL_SAVE_NOTICE.full);
    expect(getLocalSaveNotice('board')).toBe(LOCAL_SAVE_NOTICE.full);
    expect(getLocalSaveNotice('results')).toBe(LOCAL_SAVE_NOTICE.results);
  });

  it('marks up each spot with its own class', () => {
    const html = localSaveNoticeHtml('leaderboard');
    expect(html).toContain('rl-local-note-leaderboard');
    expect(html).toContain(LOCAL_SAVE_NOTICE.full);
  });

  it('shows nothing when turned off', () => {
    expect(getLocalSaveNotice('attract', off)).toBeNull();
    expect(localSaveNoticeHtml('results', off)).toBe('');
  });

  it('escapes edited text', () => {
    const html = localSaveNoticeHtml('attract', { enabled: true, full: '<b>A & B</b>', results: '' });
    expect(html).not.toContain('<b>');
    expect(html).toContain('&#60;b&#62;A &#38; B');
  });
});
