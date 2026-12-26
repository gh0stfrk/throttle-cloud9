import { GHOST } from '../config';
import { TRACKS, type TrackId } from '../sim/course';
import { decodeGhost, encodeGhost, isBetterGhost, type GhostRun } from '../sim/ghost';
import type { RideMode } from '../sim/input';
import type { StorageLike } from './leaderboard';

const MODES: readonly RideMode[] = ['rookie', 'pro'];

export function ghostStorageKey(trackId: TrackId, mode: RideMode): string {
  return `${GHOST.storageKeyPrefix}:${trackId}:${mode}`;
}

/**
 * Offline ghost storage: one best run per track and mode in localStorage. Every call
 * survives blocked or full storage (private mode): the game just plays without a ghost.
 */
export class GhostStore {
  constructor(private readonly storage: StorageLike | null) {}

  load(trackId: TrackId, mode: RideMode): GhostRun | null {
    try {
      return decodeGhost(this.storage?.getItem(ghostStorageKey(trackId, mode)) ?? null, trackId, mode);
    } catch {
      return null;
    }
  }

  /** Saves the run if it beats the stored ghost. Returns true when it became the new ghost. */
  saveIfBetter(run: GhostRun): boolean {
    if (!this.storage || !isBetterGhost(run, this.load(run.trackId, run.mode))) return false;
    try {
      this.storage.setItem(ghostStorageKey(run.trackId, run.mode), encodeGhost(run));
      return true;
    } catch {
      return false;
    }
  }

  /** Clears every ghost (used with the leaderboard's Clear All). */
  clearAll(): void {
    for (const track of TRACKS) {
      for (const mode of MODES) {
        try {
          this.storage?.removeItem(ghostStorageKey(track.id, mode));
        } catch {
          // ignore
        }
      }
    }
  }
}

/** Pause-menu ghost toggle, saved between visits. Defaults to on. */
export function loadGhostEnabled(storage: Pick<StorageLike, 'getItem'> | null): boolean {
  try {
    const raw = storage?.getItem(GHOST.enabledStorageKey);
    if (raw === 'on') return true;
    if (raw === 'off') return false;
  } catch {
    // ignore
  }
  return GHOST.defaultEnabled;
}

export function saveGhostEnabled(storage: Pick<StorageLike, 'setItem'> | null, enabled: boolean): void {
  try {
    storage?.setItem(GHOST.enabledStorageKey, enabled ? 'on' : 'off');
  } catch {
    // ignore: the toggle still works for this session
  }
}
