import { DISPLAY, ENGINE } from '../config';

export interface HudRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface HudLayoutMetrics {
  readonly scale: number;
  readonly safeLeft: number;
  readonly safeRight: number;
  readonly safeTop: number;
  readonly safeBottom: number;
  /** Top-left frameless score + mode anchor. */
  readonly scoreBlock: HudRect;
  /** Top-center razor-thin course progress hairline. */
  readonly progressBar: HudRect;
  /** Top-right frameless broadcast timer anchor. */
  readonly timerBlock: HudRect;
  /** Bottom-right MotoGP curved tachometer cluster. */
  readonly tachCenterX: number;
  readonly tachCenterY: number;
  readonly tachOuterRadius: number;
  readonly tachInnerRadius: number;
  readonly tachBounds: HudRect;
  /** Gear badge anchor tucked at the open mouth of the arc. */
  readonly gearCenterX: number;
  readonly gearCenterY: number;
  /** Debug panel anchor (above tachometer when F1 is enabled). */
  readonly debugBlock: HudRect;
}

export interface TachSegmentGeometry {
  readonly index: number;
  readonly ratio: number;
  readonly startRad: number;
  readonly endRad: number;
  readonly zone: 'normal' | 'powerband' | 'redline';
  /** 8-number flat polygon [x0, y0, x1, y1, x2, y2, x3, y3] relative to tach center. */
  readonly polygon: readonly number[];
}

export interface TachDisplayState {
  readonly rpmRatio: number;
  readonly litSegments: number;
  readonly litShiftLights: number;
  readonly nearRedline: boolean;
  readonly atLimiter: boolean;
}

const DEG_TO_RAD = Math.PI / 180;

/**
 * Pure safe-area HUD layout calculator following game-ui-ux responsive anchoring rules.
 * Guarantees all critical HUD elements stay inside the safe frame and never overlap
 * across 720p, 1080p, 1440p, 4K, and ultrawide viewports.
 */
export function computeHudLayout(width: number, height: number): HudLayoutMetrics {
  const cfg = DISPLAY.hud;
  const rawScale = Math.min(width / cfg.referenceWidth, height / cfg.referenceHeight);
  const scale = Math.max(cfg.minScale, Math.min(cfg.maxScale, rawScale));

  const safeLeft = Math.max(cfg.minSafeInsetX, Math.round(width * cfg.safeInsetXFraction));
  const safeRight = width - safeLeft;
  const safeTop = Math.max(cfg.minSafeInsetY, Math.round(height * cfg.safeInsetYFraction));
  const safeBottom = height - safeTop;

  const scoreWidth = Math.round(230 * scale);
  const scoreHeight = Math.round(64 * scale);
  const scoreBlock: HudRect = {
    x: safeLeft,
    y: safeTop,
    width: scoreWidth,
    height: scoreHeight,
  };

  const timerWidth = Math.round(210 * scale);
  const timerHeight = Math.round(64 * scale);
  const timerBlock: HudRect = {
    x: safeRight - timerWidth,
    y: safeTop,
    width: timerWidth,
    height: timerHeight,
  };

  // Top-center razor-thin progress line, strictly between scoreBlock and timerBlock
  const centerGap = Math.max(24, Math.round(36 * scale));
  const maxProgWidth = Math.max(120, timerBlock.x - (scoreBlock.x + scoreBlock.width) - centerGap * 2);
  const progWidth = Math.min(Math.round(420 * scale), maxProgWidth);
  const progressBar: HudRect = {
    x: Math.round(width * 0.5 - progWidth * 0.5),
    y: Math.round(safeTop + 66 * scale),
    width: progWidth,
    height: Math.round(14 * scale),
  };

  // Bottom-right MotoGP Telemetry Arc cluster
  const tachOuterRadius = cfg.tachOuterRadius * scale;
  const tachInnerRadius = cfg.tachInnerRadius * scale;
  const shiftLightHeadroom = 24 * scale;
  const tachCenterX = Math.round(safeRight - tachOuterRadius - 8 * scale);
  const tachCenterY = Math.round(safeBottom - tachOuterRadius * 0.62);

  const tachBounds: HudRect = {
    x: Math.round(tachCenterX - tachOuterRadius),
    y: Math.round(tachCenterY - tachOuterRadius - shiftLightHeadroom),
    width: Math.round(tachOuterRadius * 2),
    height: Math.round(tachOuterRadius * 1.62 + shiftLightHeadroom),
  };

  const gearCenterX = Math.round(tachCenterX + tachOuterRadius * 0.64);
  const gearCenterY = Math.round(tachCenterY + tachOuterRadius * 0.30);

  const debugW = Math.round(210 * scale);
  const debugH = Math.round(138 * scale);
  const debugBlock: HudRect = {
    x: safeRight - debugW,
    y: Math.max(timerBlock.y + timerBlock.height + 14, tachBounds.y - debugH - 16),
    width: debugW,
    height: debugH,
  };

  return {
    scale,
    safeLeft,
    safeRight,
    safeTop,
    safeBottom,
    scoreBlock,
    progressBar,
    timerBlock,
    tachCenterX,
    tachCenterY,
    tachOuterRadius,
    tachInnerRadius,
    tachBounds,
    gearCenterX,
    gearCenterY,
    debugBlock,
  };
}

/**
 * Pre-computes the radial wedge polygons for the MotoGP LED tachometer arc.
 * Built once on resize so per-frame updates never recalculate trigonometry.
 */
export function buildTachSegments(
  outerRadius: number,
  innerRadius: number,
  segmentCount: number = DISPLAY.hud.tachSegmentCount,
): TachSegmentGeometry[] {
  const cfg = DISPLAY.hud;
  const totalSweepRad = (cfg.tachEndDeg - cfg.tachStartDeg) * DEG_TO_RAD;
  const stepRad = totalSweepRad / segmentCount;
  const gapRad = stepRad * 0.24;
  const startBaseRad = cfg.tachStartDeg * DEG_TO_RAD;

  const segments: TachSegmentGeometry[] = [];
  for (let i = 0; i < segmentCount; i += 1) {
    const ratio = (i + 1) / segmentCount;
    const a0 = startBaseRad + i * stepRad + gapRad * 0.5;
    const a1 = startBaseRad + (i + 1) * stepRad - gapRad * 0.5;

    // Slightly flare outer radius toward redline for aggressive MotoGP look
    const flare = ratio > cfg.tachPowerbandThreshold ? (ratio - cfg.tachPowerbandThreshold) * 8 : 0;
    const rOut = outerRadius + flare;
    const rIn = innerRadius;

    const polygon = [
      Math.cos(a0) * rIn, Math.sin(a0) * rIn,
      Math.cos(a0) * rOut, Math.sin(a0) * rOut,
      Math.cos(a1) * rOut, Math.sin(a1) * rOut,
      Math.cos(a1) * rIn, Math.sin(a1) * rIn,
    ];

    const zone: TachSegmentGeometry['zone'] =
      ratio >= cfg.tachRedlineThreshold
        ? 'redline'
        : ratio >= cfg.tachPowerbandThreshold
          ? 'powerband'
          : 'normal';

    segments.push({
      index: i,
      ratio,
      startRad: a0,
      endRad: a1,
      zone,
      polygon,
    });
  }
  return segments;
}

/**
 * Maps live engine RPM to tachometer segment count and sequential MotoGP shift lights.
 */
export function computeTachDisplayState(rpm: number): TachDisplayState {
  const cfg = DISPLAY.hud;
  const rpmRatio = Math.max(0, Math.min(1, rpm / ENGINE.limiterCutRpm));
  const litSegments = rpmRatio <= 0.02
    ? 0
    : Math.max(1, Math.min(cfg.tachSegmentCount, Math.round(rpmRatio * cfg.tachSegmentCount)));

  const shiftSpan = Math.max(0.01, 1 - cfg.shiftLightStartRatio);
  const shiftNorm = Math.max(0, Math.min(1, (rpmRatio - cfg.shiftLightStartRatio) / shiftSpan));
  const litShiftLights = shiftNorm <= 0
    ? 0
    : Math.min(cfg.shiftLightCount, Math.ceil(shiftNorm * cfg.shiftLightCount));

  const nearRedline = rpm >= ENGINE.redlineRpm - 700;
  const atLimiter = rpm >= ENGINE.redlineRpm + 200;

  return {
    rpmRatio,
    litSegments,
    litShiftLights,
    nearRedline,
    atLimiter,
  };
}
