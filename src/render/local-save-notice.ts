import { LOCAL_SAVE_NOTICE } from '../config';

/** Where the notice is shown. Each spot gets its own class for size and spacing. */
export type LocalSaveNoticeSpot = 'attract' | 'leaderboard' | 'results' | 'board';

export interface LocalSaveNoticeConfig {
  readonly enabled: boolean;
  readonly full: string;
  readonly results: string;
}

/** The notice text for a spot, or null when the notice is turned off. */
export function getLocalSaveNotice(
  spot: LocalSaveNoticeSpot,
  config: LocalSaveNoticeConfig = LOCAL_SAVE_NOTICE,
): string | null {
  if (!config.enabled) return null;
  return spot === 'results' ? config.results : config.full;
}

/** Ready-to-insert markup for a spot; an empty string when the notice is off. */
export function localSaveNoticeHtml(
  spot: LocalSaveNoticeSpot,
  config: LocalSaveNoticeConfig = LOCAL_SAVE_NOTICE,
): string {
  const text = getLocalSaveNotice(spot, config);
  if (text === null) return '';
  // Config text is plain capitals and spaces, but escape it anyway in case it is edited.
  const safe = text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  return `<div class="rl-local-note rl-local-note-${spot}" role="note">`
    + `<span class="rl-local-note-dot" aria-hidden="true"></span><span>${safe}</span></div>`;
}
