import { AUDIO, VOLUME } from '../config';

/** Keeps a volume level in 0..1 and rounds it to whole percent so slider steps stay clean. */
export function clampVolume(level: number): number {
  if (!Number.isFinite(level)) return VOLUME.defaultLevel;
  return Math.round(Math.min(1, Math.max(0, level)) * 100) / 100;
}

/** Moves the level by whole steps (e.g. +1 or -1 press of left/right). */
export function stepVolume(level: number, steps: number): number {
  return clampVolume(level + steps * VOLUME.step);
}

/**
 * Slider level to master gain. Squared so the slider feels even to the ear:
 * a straight line makes the top half of the slider sound like it does nothing.
 */
export function volumeToGain(level: number): number {
  const v = clampVolume(level);
  return AUDIO.masterGain * v * v;
}

export function formatVolume(level: number): string {
  return `${Math.round(clampVolume(level) * 100)}%`;
}

interface VolumeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Reads the saved level; falls back to the default if nothing (or garbage) is stored. */
export function loadVolume(storage: VolumeStorage | null | undefined): number {
  try {
    const raw = storage?.getItem(VOLUME.storageKey);
    if (raw === null || raw === undefined || raw.trim() === '') return VOLUME.defaultLevel;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? clampVolume(parsed) : VOLUME.defaultLevel;
  } catch {
    return VOLUME.defaultLevel;
  }
}

export function saveVolume(storage: VolumeStorage | null | undefined, level: number): void {
  try {
    storage?.setItem(VOLUME.storageKey, String(clampVolume(level)));
  } catch {
    // Private mode or full storage: the volume still works for this session.
  }
}
