export const LEADERBOARD_DISPLAY_LIMIT = 5;

export const MODAL_FIT_DEFAULTS = {
  referenceWidth: 1920,
  referenceHeight: 1080,
  marginX: 0.04,
  marginY: 0.05,
  minScale: 0.2,
  maxScale: 8.0,
} as const;

/**
 * Pure reference-viewport scale factor matching the 1920x1080 @ 100% look
 * across any booth resolution (720p to 8K) and browser zoom level (25% to 250%).
 */
export function computeUiScale(viewportWidth: number, viewportHeight: number): number {
  const vw = Math.max(1, viewportWidth);
  const vh = Math.max(1, viewportHeight);
  const raw = Math.min(
    vw / MODAL_FIT_DEFAULTS.referenceWidth,
    vh / MODAL_FIT_DEFAULTS.referenceHeight,
  );
  return Math.max(MODAL_FIT_DEFAULTS.minScale, Math.min(MODAL_FIT_DEFAULTS.maxScale, raw));
}

export interface ModalFitInput {
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly contentWidth: number;
  readonly contentHeight: number;
  readonly marginX?: number;
  readonly marginY?: number;
  readonly minScale?: number;
  readonly maxScale?: number;
}

export interface ModalFitResult {
  readonly scale: number;
  readonly fittedWidth: number;
  readonly fittedHeight: number;
  readonly fitsViewport: boolean;
}

/**
 * Pure, deterministic viewport-fit scaler for overlay modals.
 * Guarantees that modals keep identical layout proportions across any booth
 * screen resolution (720p, 768p, 1080p, 1440p, 4K) and browser zoom level
 * (75%–200%) without clipping or triggering vertical scrollbars.
 */
export function computeModalFitScale(input: ModalFitInput): ModalFitResult {
  const vw = Math.max(1, input.viewportWidth);
  const vh = Math.max(1, input.viewportHeight);
  const cw = Math.max(1, input.contentWidth);
  const ch = Math.max(1, input.contentHeight);

  const marginX = input.marginX ?? MODAL_FIT_DEFAULTS.marginX;
  const marginY = input.marginY ?? MODAL_FIT_DEFAULTS.marginY;
  const minScale = input.minScale ?? MODAL_FIT_DEFAULTS.minScale;
  const maxScale = input.maxScale ?? MODAL_FIT_DEFAULTS.maxScale;

  const usableWidth = vw * Math.max(0.1, 1 - marginX * 2);
  const usableHeight = vh * Math.max(0.1, 1 - marginY * 2);

  const fitScale = Math.min(usableWidth / cw, usableHeight / ch);
  const refScale = Math.min(
    vw / MODAL_FIT_DEFAULTS.referenceWidth,
    vh / MODAL_FIT_DEFAULTS.referenceHeight,
  );

  // Stay at 1.0 on standard desktop screens when content fits, scale down smoothly
  // on smaller or zoomed viewports, and scale up proportionally on 1440p / 4K displays.
  const targetScale = Math.min(fitScale, Math.max(1.0, refScale));
  const scale = Math.max(minScale, Math.min(maxScale, targetScale));

  const fittedWidth = cw * scale;
  const fittedHeight = ch * scale;

  return {
    scale,
    fittedWidth,
    fittedHeight,
    fitsViewport: fittedWidth <= vw + 0.5 && fittedHeight <= vh + 0.5,
  };
}
