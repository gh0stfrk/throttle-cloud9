import { START_LIGHTS } from '../config';

export type ChipTone = 'good' | 'warn' | 'neutral';

export interface SummaryChip {
  readonly value: string;
  readonly label: string;
  readonly tone: ChipTone;
}

/** Results chip for the start: reaction time from green, or the false-start penalty. */
export function reactionChip(reactionTimeSeconds: number | null, falseStart: boolean): SummaryChip {
  if (falseStart) {
    return { value: `+${START_LIGHTS.falseStartPenaltySeconds.toFixed(2)}s`, label: 'FALSE START', tone: 'warn' };
  }
  if (reactionTimeSeconds === null) return { value: '—', label: 'REACTION', tone: 'neutral' };
  return {
    value: `${reactionTimeSeconds.toFixed(3)}s`,
    label: 'REACTION',
    tone: reactionTimeSeconds <= 0.3 ? 'good' : 'neutral',
  };
}
