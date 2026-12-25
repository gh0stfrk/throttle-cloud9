import { LEADERBOARD } from '../config';
import type { TrackId } from '../sim/course';
import type { RideMode } from '../sim/input';
import type { ScoreGrade } from '../sim/scoring';

const STORAGE_KEY = 'throttle_leaderboard_v1';
const LEGACY_STORAGE_KEY = 'redline_leaderboard_v1';
const MAX_ENTRIES_PER_BOARD = LEADERBOARD.maxEntriesPerBoard;
export const MAX_PLAYER_NAME_LENGTH = LEADERBOARD.maxNameLength;

export interface LeaderboardEntry {
  readonly id: string;
  readonly tag: string;
  readonly trackId: TrackId;
  readonly mode: RideMode;
  readonly score: number;
  readonly timeSeconds: number;
  readonly finished: boolean;
  readonly grade: ScoreGrade;
  readonly createdAt: number;
}

export interface AddEntryInput {
  readonly tag: string;
  readonly trackId: TrackId;
  readonly mode: RideMode;
  readonly score: number;
  readonly timeSeconds: number;
  readonly finished: boolean;
  readonly grade: ScoreGrade;
}

export type AddEntryStatus = 'added' | 'updated' | 'kept';

export interface AddEntryResult {
  readonly entry: LeaderboardEntry;
  readonly entries: readonly LeaderboardEntry[];
  readonly rank: number; // 1-based, or -1 if outside Top 10
  readonly isNewRecord: boolean;
  readonly status: AddEntryStatus;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

type LeaderboardStoreData = Record<string, LeaderboardEntry[]>;

const SEEDED_BOARDS: readonly Omit<LeaderboardEntry, 'id' | 'createdAt'>[] = [
  // NEON SPRINT - Rookie
  { tag: 'APEX_KAI', trackId: 'neon-sprint', mode: 'rookie', score: 3680, timeSeconds: 27.4, finished: true, grade: 'S' },
  { tag: 'NEONVEX', trackId: 'neon-sprint', mode: 'rookie', score: 3240, timeSeconds: 30.8, finished: true, grade: 'A' },
  { tag: 'TURBOJET', trackId: 'neon-sprint', mode: 'rookie', score: 2890, timeSeconds: 34.2, finished: true, grade: 'B' },
  { tag: 'SKYLINE9', trackId: 'neon-sprint', mode: 'rookie', score: 2450, timeSeconds: 38.6, finished: true, grade: 'B' },
  // NEON SPRINT - Pro
  { tag: 'ZED_PRO', trackId: 'neon-sprint', mode: 'pro', score: 4250, timeSeconds: 25.9, finished: true, grade: 'S' },
  { tag: 'NIGHTRAY', trackId: 'neon-sprint', mode: 'pro', score: 3720, timeSeconds: 28.5, finished: true, grade: 'A' },
  { tag: 'APEX_KAI', trackId: 'neon-sprint', mode: 'pro', score: 3180, timeSeconds: 32.1, finished: true, grade: 'A' },
  // SKYLINE JUMP - Rookie
  { tag: 'NEONVEX', trackId: 'skyline-jump', mode: 'rookie', score: 4120, timeSeconds: 33.5, finished: true, grade: 'S' },
  { tag: 'APEX_KAI', trackId: 'skyline-jump', mode: 'rookie', score: 3560, timeSeconds: 37.2, finished: true, grade: 'A' },
  { tag: 'TURBOJET', trackId: 'skyline-jump', mode: 'rookie', score: 2980, timeSeconds: 41.4, finished: true, grade: 'B' },
  // SKYLINE JUMP - Pro
  { tag: 'ZED_PRO', trackId: 'skyline-jump', mode: 'pro', score: 4680, timeSeconds: 31.2, finished: true, grade: 'S' },
  { tag: 'NIGHTRAY', trackId: 'skyline-jump', mode: 'pro', score: 3940, timeSeconds: 35.6, finished: true, grade: 'A' },
  // APEX RIDGE - Rookie
  { tag: 'APEX_KAI', trackId: 'apex-ridge', mode: 'rookie', score: 4380, timeSeconds: 37.8, finished: true, grade: 'S' },
  { tag: 'DRIFTKING', trackId: 'apex-ridge', mode: 'rookie', score: 3790, timeSeconds: 41.5, finished: true, grade: 'A' },
  { tag: 'TURBOJET', trackId: 'apex-ridge', mode: 'rookie', score: 3120, timeSeconds: 46.2, finished: true, grade: 'B' },
  // APEX RIDGE - Pro
  { tag: 'ZED_PRO', trackId: 'apex-ridge', mode: 'pro', score: 4950, timeSeconds: 35.4, finished: true, grade: 'S' },
  { tag: 'NEONVEX', trackId: 'apex-ridge', mode: 'pro', score: 4290, timeSeconds: 39.1, finished: true, grade: 'S' },
];

export function normalizeTagInput(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9 _-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PLAYER_NAME_LENGTH);
}

export function sanitizeTag(raw: string): string {
  const cleaned = normalizeTagInput(raw);
  return cleaned.length > 0 ? cleaned : LEADERBOARD.defaultName;
}

export function isBetterRun(
  candidate: Pick<LeaderboardEntry, 'score' | 'timeSeconds' | 'finished'>,
  existing: Pick<LeaderboardEntry, 'score' | 'timeSeconds' | 'finished'>,
): boolean {
  if (candidate.finished !== existing.finished) return candidate.finished;
  if (candidate.score !== existing.score) return candidate.score > existing.score;
  return candidate.timeSeconds < existing.timeSeconds;
}

export function sortLeaderboardEntries(entries: readonly LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (b.score !== a.score) return b.score - a.score;
    if (a.timeSeconds !== b.timeSeconds) return a.timeSeconds - b.timeSeconds;
    return a.createdAt - b.createdAt;
  });
}

export class LeaderboardStore {
  private readonly storage: StorageLike | null;
  private data: LeaderboardStoreData;

  constructor(storage?: StorageLike | null) {
    this.storage = storage !== undefined ? storage : resolveBrowserStorage();
    this.data = this.load();
  }

  getEntries(trackId: TrackId, mode: RideMode): readonly LeaderboardEntry[] {
    const key = boardKey(trackId, mode);
    return this.data[key] ?? [];
  }

  getBestEntry(trackId: TrackId, mode: RideMode): LeaderboardEntry | null {
    const entries = this.getEntries(trackId, mode);
    return entries.length > 0 ? entries[0] : null;
  }

  qualifiesForTopN(
    trackId: TrackId,
    mode: RideMode,
    score: number,
    finished: boolean,
    limit: number,
  ): boolean {
    const cap = Math.max(1, Math.min(MAX_ENTRIES_PER_BOARD, Math.floor(limit)));
    const entries = this.getEntries(trackId, mode).slice(0, cap);
    if (entries.length < cap) return true;
    const worst = entries[entries.length - 1];
    if (finished && !worst.finished) return true;
    if (!finished && worst.finished) return false;
    return score > worst.score;
  }

  qualifiesForTop10(trackId: TrackId, mode: RideMode, score: number, finished: boolean): boolean {
    return this.qualifiesForTopN(trackId, mode, score, finished, MAX_ENTRIES_PER_BOARD);
  }

  findEntryByTag(trackId: TrackId, mode: RideMode, rawTag: string): LeaderboardEntry | null {
    const normalized = normalizeTagInput(rawTag);
    if (!normalized) return null;
    return this.getEntries(trackId, mode).find((entry) => entry.tag.toUpperCase() === normalized) ?? null;
  }

  isTagTaken(trackId: TrackId, mode: RideMode, rawTag: string): boolean {
    return this.findEntryByTag(trackId, mode, rawTag) !== null;
  }

  makeUniqueTag(trackId: TrackId, mode: RideMode, rawTag: string): string {
    const base = sanitizeTag(rawTag);
    if (!this.isTagTaken(trackId, mode, base)) return base;

    for (let suffix = 2; suffix < 1000; suffix += 1) {
      const suffixStr = String(suffix);
      const trimmedBase = base.slice(0, Math.max(1, MAX_PLAYER_NAME_LENGTH - suffixStr.length)).trimEnd();
      const candidate = `${trimmedBase}${suffixStr}`;
      if (!this.isTagTaken(trackId, mode, candidate)) {
        return candidate;
      }
    }
    return base;
  }

  addEntry(input: AddEntryInput): AddEntryResult {
    const key = boardKey(input.trackId, input.mode);
    const prevTop = this.getBestEntry(input.trackId, input.mode);
    const tag = sanitizeTag(input.tag);
    const score = Math.max(0, Math.round(input.score));
    const timeSeconds = Math.max(0, Number(input.timeSeconds.toFixed(2)));
    const existing = this.data[key] ?? [];
    const existingIndex = existing.findIndex((item) => item.tag.toUpperCase() === tag.toUpperCase());

    if (existingIndex >= 0) {
      const current = existing[existingIndex];
      const shouldUpdate = isBetterRun(
        { score, timeSeconds, finished: input.finished },
        current,
      );

      if (!shouldUpdate) {
        return {
          entry: current,
          entries: existing,
          rank: existingIndex + 1,
          isNewRecord: false,
          status: 'kept',
        };
      }

      const updated: LeaderboardEntry = {
        ...current,
        tag,
        score,
        timeSeconds,
        finished: input.finished,
        grade: input.grade,
        createdAt: Date.now(),
      };
      const replaced = existing.map((item, idx) => (idx === existingIndex ? updated : item));
      const sorted = sortLeaderboardEntries(replaced).slice(0, MAX_ENTRIES_PER_BOARD);
      this.data[key] = sorted;
      this.save();

      const idx = sorted.findIndex((item) => item.id === updated.id);
      const rank = idx >= 0 ? idx + 1 : -1;
      const isNewRecord =
        rank === 1 && (!prevTop || updated.score > prevTop.score || (updated.finished && !prevTop.finished));

      return {
        entry: updated,
        entries: sorted,
        rank,
        isNewRecord,
        status: 'updated',
      };
    }

    const entry: LeaderboardEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tag,
      trackId: input.trackId,
      mode: input.mode,
      score,
      timeSeconds,
      finished: input.finished,
      grade: input.grade,
      createdAt: Date.now(),
    };

    const sorted = sortLeaderboardEntries([...existing, entry]).slice(0, MAX_ENTRIES_PER_BOARD);
    this.data[key] = sorted;
    this.save();

    const idx = sorted.findIndex((item) => item.id === entry.id);
    const rank = idx >= 0 ? idx + 1 : -1;
    const isNewRecord = rank === 1 && (!prevTop || entry.score > prevTop.score || (entry.finished && !prevTop.finished));

    return {
      entry,
      entries: sorted,
      rank,
      isNewRecord,
      status: 'added',
    };
  }

  getTotalEntryCount(): number {
    return Object.values(this.data).reduce((sum, list) => sum + list.length, 0);
  }

  clearAll(): void {
    this.data = {};
    this.save();
  }

  resetToDefaults(): void {
    this.data = buildSeededData();
    this.save();
  }

  private load(): LeaderboardStoreData {
    if (!this.storage) return buildSeededData();
    try {
      const raw = this.storage.getItem(STORAGE_KEY) ?? this.storage.getItem(LEGACY_STORAGE_KEY);
      if (!raw) {
        const seeded = buildSeededData();
        this.storage.setItem(STORAGE_KEY, JSON.stringify(seeded));
        return seeded;
      }
      const parsed = JSON.parse(raw) as LeaderboardStoreData;
      if (!parsed || typeof parsed !== 'object') return buildSeededData();
      if (!this.storage.getItem(STORAGE_KEY)) {
        this.storage.setItem(STORAGE_KEY, JSON.stringify(parsed));
      }
      return parsed;
    } catch {
      return buildSeededData();
    }
  }

  private save(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore quota / privacy mode storage errors in offline kiosk environments.
    }
  }
}

function boardKey(trackId: TrackId, mode: RideMode): string {
  return `${trackId}:${mode}`;
}

function buildSeededData(): LeaderboardStoreData {
  const result: LeaderboardStoreData = {};
  SEEDED_BOARDS.forEach((seed, index) => {
    const key = boardKey(seed.trackId, seed.mode);
    if (!result[key]) result[key] = [];
    result[key].push({
      ...seed,
      id: `seed-${index}`,
      createdAt: index,
    });
  });
  for (const key of Object.keys(result)) {
    result[key] = sortLeaderboardEntries(result[key]).slice(0, MAX_ENTRIES_PER_BOARD);
  }
  return result;
}

function resolveBrowserStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // localStorage blocked
  }
  return null;
}
