import { getModeLabel, SECOND_SCREEN } from '../config';
import type { LeaderboardEntry } from '../platform/leaderboard';
import { TRACKS, type TrackId } from '../sim/course';
import type { RideMode } from '../sim/input';

export interface BoardRow {
  readonly rank: number;
  /** null marks an empty slot, drawn as an open place on the board. */
  readonly tag: string | null;
  readonly time: string;
  readonly score: string;
  readonly grade: string;
}

export interface BoardColumn {
  readonly mode: RideMode;
  readonly label: string;
  readonly rows: readonly BoardRow[];
}

export interface BoardTab {
  readonly trackId: TrackId;
  readonly trackName: string;
  readonly parTime: string;
  readonly columns: readonly BoardColumn[];
}

interface EntrySource {
  getEntries(trackId: TrackId, mode: RideMode): readonly LeaderboardEntry[];
}

const MODES: readonly RideMode[] = ['rookie', 'pro'];

export function formatRunTime(entry: Pick<LeaderboardEntry, 'finished' | 'timeSeconds'>): string {
  return entry.finished ? `${entry.timeSeconds.toFixed(2)}s` : 'DNF';
}

/** One tab per track, each with an Auto and a Manual column padded to a fixed number of rows. */
export function buildBoardTabs(source: EntrySource, rows: number = SECOND_SCREEN.rows): BoardTab[] {
  return TRACKS.map((track) => ({
    trackId: track.id,
    trackName: track.name,
    parTime: `PAR ${track.parTimeSeconds.toFixed(1)}s`,
    columns: MODES.map((mode) => {
      const entries = source.getEntries(track.id, mode).slice(0, rows);
      const filled: BoardRow[] = entries.map((entry, i) => ({
        rank: i + 1,
        tag: entry.tag,
        time: formatRunTime(entry),
        score: entry.score.toLocaleString('en-US'),
        grade: entry.grade,
      }));
      for (let i = filled.length; i < rows; i += 1) {
        filled.push({ rank: i + 1, tag: null, time: '--', score: '--', grade: '' });
      }
      return { mode, label: getModeLabel(mode), rows: filled };
    }),
  }));
}

export function nextTabIndex(current: number, count: number, step: number = 1): number {
  if (count <= 0) return 0;
  return (((current + step) % count) + count) % count;
}

/** 0..1 progress through the current tab's display time. */
export function rotationProgress(elapsedSeconds: number, rotateSeconds: number = SECOND_SCREEN.rotateSeconds): number {
  if (rotateSeconds <= 0) return 1;
  return Math.min(1, Math.max(0, elapsedSeconds / rotateSeconds));
}
