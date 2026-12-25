import { describe, expect, it } from 'vitest';
import {
  applyOskKey,
  DEFAULT_OSK_CURSOR,
  getOskKey,
  moveOskCursor,
  OSK_GRID_COLUMNS,
  OSK_ROWS,
} from '../src/render/on-screen-keyboard';

describe('on-screen keyboard layout and input logic', () => {
  it('fills all 10 grid columns cleanly on every row with no jagged gaps', () => {
    for (const row of OSK_ROWS) {
      const totalSpan = row.reduce((sum, key) => sum + key.span, 0);
      expect(totalSpan).toBe(OSK_GRID_COLUMNS);
    }
  });

  it('wraps horizontally and preserves visual column alignment across wider action keys', () => {
    // Wrap left from Q (row 1, col 0) -> P (row 1, col 9)
    const wrappedLeft = moveOskCursor(DEFAULT_OSK_CURSOR, 'left');
    expect(getOskKey(wrappedLeft).label).toBe('P');

    // Move down from P (col 9) -> '-' (row 2, col 9) -> DEL (row 3, col 8) -> DONE (row 4, col 2)
    const row2 = moveOskCursor(wrappedLeft, 'down');
    expect(getOskKey(row2).label).toBe('-');
    const row3 = moveOskCursor(row2, 'down');
    expect(getOskKey(row3).action).toBe('backspace');
    const row4 = moveOskCursor(row3, 'down');
    expect(getOskKey(row4).action).toBe('done');

    // Moving down from row 4 wraps back to row 0 near the right side
    const wrappedRow0 = moveOskCursor(row4, 'down');
    expect(wrappedRow0.row).toBe(0);
    expect(wrappedRow0.col).toBeGreaterThanOrEqual(6);
  });

  it('applies character, space, backspace, clear, and done keys within maxLength', () => {
    const kA = { id: 'char-A', label: 'A', action: 'char' as const, value: 'A', span: 1 };
    const kSpace = { id: 'space', label: 'SPACE', action: 'space' as const, span: 4 };
    const kDel = { id: 'backspace', label: '⌫ DEL', action: 'backspace' as const, span: 2 };
    const kClear = { id: 'clear', label: 'CLEAR', action: 'clear' as const, span: 2 };
    const kDone = { id: 'done', label: 'DONE', action: 'done' as const, span: 4 };

    // Leading space is ignored
    expect(applyOskKey('', kSpace, 10)).toEqual({ value: '', done: false, changed: false });

    // Type characters and single space
    let state = applyOskKey('', kA, 4);
    expect(state).toEqual({ value: 'A', done: false, changed: true });
    state = applyOskKey(state.value, kSpace, 4);
    expect(state).toEqual({ value: 'A ', done: false, changed: true });
    // Consecutive space is ignored
    expect(applyOskKey(state.value, kSpace, 4)).toEqual({ value: 'A ', done: false, changed: false });

    // Enforces maxLength
    state = applyOskKey('ALEX', kA, 4);
    expect(state).toEqual({ value: 'ALEX', done: false, changed: false });

    // Backspace & clear
    state = applyOskKey('ALEX', kDel, 10);
    expect(state).toEqual({ value: 'ALE', done: false, changed: true });
    state = applyOskKey('ALE', kClear, 10);
    expect(state).toEqual({ value: '', done: false, changed: true });

    // Done signals completion without altering value
    expect(applyOskKey('SALMAN', kDone, 10)).toEqual({ value: 'SALMAN', done: true, changed: false });
  });
});
