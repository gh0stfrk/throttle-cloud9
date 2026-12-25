export type OskKeyAction = 'char' | 'space' | 'backspace' | 'clear' | 'done';

export interface OskKey {
  readonly id: string;
  readonly label: string;
  readonly action: OskKeyAction;
  readonly value?: string;
  readonly span: number;
  readonly tone?: 'default' | 'action' | 'danger' | 'primary';
}

export interface OskCursor {
  row: number;
  col: number;
}

export interface OskApplyResult {
  readonly value: string;
  readonly done: boolean;
  readonly changed: boolean;
}

function charKey(ch: string): OskKey {
  return { id: `char-${ch}`, label: ch, action: 'char', value: ch, span: 1, tone: 'default' };
}

export const OSK_GRID_COLUMNS = 10;

export const OSK_ROWS: readonly (readonly OskKey[])[] = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map(charKey),
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'].map(charKey),
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', '-'].map(charKey),
  [
    ...['Z', 'X', 'C', 'V', 'B', 'N', 'M', '_'].map(charKey),
    { id: 'backspace', label: '⌫ DEL', action: 'backspace', span: 2, tone: 'action' },
  ],
  [
    { id: 'space', label: 'SPACE', action: 'space', span: 4, tone: 'action' },
    { id: 'clear', label: 'CLEAR', action: 'clear', span: 2, tone: 'danger' },
    { id: 'done', label: 'DONE', action: 'done', span: 4, tone: 'primary' },
  ],
];

export const DEFAULT_OSK_CURSOR: Readonly<OskCursor> = { row: 1, col: 0 };

function getKeyVisualCenter(rowIdx: number, colIdx: number): number {
  const row = OSK_ROWS[rowIdx];
  let x = 0;
  for (let i = 0; i < row.length; i++) {
    const span = row[i].span;
    if (i === colIdx) {
      return x + span / 2;
    }
    x += span;
  }
  return 0;
}

function findColForVisualX(rowIdx: number, targetX: number): number {
  const row = OSK_ROWS[rowIdx];
  let bestCol = 0;
  let bestDist = Infinity;
  let x = 0;
  for (let i = 0; i < row.length; i++) {
    const center = x + row[i].span / 2;
    const dist = Math.abs(center - targetX);
    if (dist < bestDist) {
      bestDist = dist;
      bestCol = i;
    }
    x += row[i].span;
  }
  return bestCol;
}

export function clampOskCursor(cursor: OskCursor): OskCursor {
  const row = ((cursor.row % OSK_ROWS.length) + OSK_ROWS.length) % OSK_ROWS.length;
  const rowLen = OSK_ROWS[row].length;
  const col = ((cursor.col % rowLen) + rowLen) % rowLen;
  return { row, col };
}

export function getOskKey(cursor: OskCursor): OskKey {
  const safe = clampOskCursor(cursor);
  return OSK_ROWS[safe.row][safe.col];
}

export function moveOskCursor(
  cursor: OskCursor,
  direction: 'up' | 'down' | 'left' | 'right',
): OskCursor {
  const safe = clampOskCursor(cursor);
  if (direction === 'left') {
    const len = OSK_ROWS[safe.row].length;
    return { row: safe.row, col: (safe.col - 1 + len) % len };
  }
  if (direction === 'right') {
    const len = OSK_ROWS[safe.row].length;
    return { row: safe.row, col: (safe.col + 1) % len };
  }
  const visualX = getKeyVisualCenter(safe.row, safe.col);
  const nextRow = direction === 'up'
    ? (safe.row - 1 + OSK_ROWS.length) % OSK_ROWS.length
    : (safe.row + 1) % OSK_ROWS.length;
  return {
    row: nextRow,
    col: findColForVisualX(nextRow, visualX),
  };
}

export function applyOskKey(
  currentValue: string,
  key: OskKey,
  maxLength: number,
): OskApplyResult {
  if (key.action === 'done') {
    return { value: currentValue, done: true, changed: false };
  }
  if (key.action === 'clear') {
    return { value: '', done: false, changed: currentValue.length > 0 };
  }
  if (key.action === 'backspace') {
    if (currentValue.length === 0) {
      return { value: currentValue, done: false, changed: false };
    }
    return { value: currentValue.slice(0, -1), done: false, changed: true };
  }
  if (key.action === 'space') {
    if (
      currentValue.length === 0
      || currentValue.length >= maxLength
      || currentValue.endsWith(' ')
    ) {
      return { value: currentValue, done: false, changed: false };
    }
    return { value: `${currentValue} `, done: false, changed: true };
  }
  const ch = (key.value ?? '').toUpperCase();
  if (!ch || currentValue.length >= maxLength) {
    return { value: currentValue, done: false, changed: false };
  }
  return { value: `${currentValue}${ch}`, done: false, changed: true };
}
