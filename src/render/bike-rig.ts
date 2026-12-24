import { AnimatedSprite, Container, Graphics, Sprite, TilingSprite, type Ticker } from 'pixi.js';
import type { GameAssets } from '../assets/registry';
import { DISPLAY, ENGINE } from '../config';
import type { RideMode } from '../sim/input';
import type { SimulationSnapshot } from '../sim/sim';

// Local chassis anchor points for suspension linkage and rider seating (in meters, relative to chassis center)
const REAR_SWINGARM_PIVOT = { x: -0.18, y: -0.12 };
const FRONT_FORK_PIVOT = { x: 0.48, y: 0.24 };

interface BikeVisualProfile {
  readonly seatBase: { readonly x: number; readonly y: number };
  readonly baseLeanRad: number;
  readonly flamePos: { readonly x: number; readonly y: number };
  readonly headlightOffset: { readonly x: number; readonly y: number };
  readonly showFairingDoodles: boolean;
}

const BIKE_VISUAL_PROFILES: Record<RideMode, BikeVisualProfile> = {
  rookie: {
    seatBase: { x: -0.05, y: 0.22 },
    baseLeanRad: -0.08,
    flamePos: { x: -0.74, y: 0.01 },
    headlightOffset: { x: 0, y: 0 },
    showFairingDoodles: true,
  },
  pro: {
    // Cafe racer (roadster) posture: slightly more upright on the flat ribbed seat, aligned with low megaphone & round lamp
    seatBase: { x: -0.08, y: 0.24 },
    baseLeanRad: -0.03,
    flamePos: { x: -0.68, y: -0.06 },
    headlightOffset: { x: -0.02, y: 0.06 },
    showFairingDoodles: false,
  },
};

export class BikeRig {
  readonly container = new Container();

  private readonly assets: GameAssets;
  private readonly rearWheelGroup = new Container();
  private readonly frontWheelGroup = new Container();
  private readonly rearWheelSprite: Sprite;
  private readonly frontWheelSprite: Sprite;
  private readonly rearSpeedBlur: Graphics;
  private readonly frontSpeedBlur: Graphics;
  private readonly swingarmSprite: Sprite;
  private readonly forkSprite: Sprite;
  private readonly chassisGroup = new Container();
  /** Visual-only pivot for squash/stretch and engine idle thrum (never touches physics). */
  private readonly visualPivot = new Container();
  private readonly bodySprite: Sprite;
  private readonly doodleMask: Graphics;
  private readonly doodleOverlay: TilingSprite;
  private readonly riderSprite: Sprite;
  private readonly flameSprite: AnimatedSprite;
  private readonly headlightCone: Graphics;

  private doodleScrollX = 0;
  private animTime = 0;
  private backfireTimer = 0;
  private riderBob = 0;
  private riderTuck = 0;
  private lastRearDist = 0.52;
  private currentMode: RideMode | null = null;

  constructor(assets: GameAssets) {
    this.assets = assets;
    this.rearWheelSprite = assets.createWorldSprite('bikeWheel');
    this.frontWheelSprite = assets.createWorldSprite('bikeWheel');
    this.rearSpeedBlur = this.createSpeedBlurRing();
    this.frontSpeedBlur = this.createSpeedBlurRing();
    this.rearWheelGroup.addChild(this.rearWheelSprite, this.rearSpeedBlur);
    this.frontWheelGroup.addChild(this.frontWheelSprite, this.frontSpeedBlur);

    this.swingarmSprite = assets.createWorldSprite('bikeSwingarm');
    this.forkSprite = assets.createWorldSprite('bikeFork');
    this.bodySprite = assets.createWorldSprite('bikeBody');
    this.riderSprite = assets.createWorldSprite('bikeRider');
    this.flameSprite = assets.createAnimatedWorldSprite('exhaustFlameAnim');
    this.flameSprite.blendMode = 'add';
    this.flameSprite.position.set(-0.74, 0.01);

    // Soft additive headlight beam ahead of the nose
    this.headlightCone = new Graphics()
      .moveTo(0.76, 0.14)
      .lineTo(4.2, 0.92)
      .lineTo(4.2, -0.58)
      .closePath()
      .fill({ color: DISPLAY.palette.blue, alpha: 0.15 });
    this.headlightCone.blendMode = 'add';

    // Drifting hand-drawn doodles masked to the white fairing area
    const doodleTex = assets.getTexture('doodleTile');
    this.doodleOverlay = new TilingSprite({
      texture: doodleTex,
      width: 1.05,
      height: 0.56,
    });
    this.doodleOverlay.position.set(-0.18, 0.34);
    this.doodleOverlay.scale.set(1, -1);
    this.doodleOverlay.tileScale.set(0.0055, 0.0055);
    this.doodleOverlay.alpha = 0.72;

    this.doodleMask = new Graphics()
      .poly([
        -0.06, 0.16,
        0.42, 0.25,
        0.74, 0.28,
        0.82, 0.16,
        0.60, -0.10,
        0.24, -0.16,
        -0.02, -0.08,
      ])
      .fill(0xffffff);
    this.doodleOverlay.mask = this.doodleMask;

    this.riderSprite.position.set(
      BIKE_VISUAL_PROFILES.rookie.seatBase.x,
      BIKE_VISUAL_PROFILES.rookie.seatBase.y,
    );
    this.riderSprite.rotation = BIKE_VISUAL_PROFILES.rookie.baseLeanRad;

    this.visualPivot.addChild(
      this.headlightCone,
      this.flameSprite,
      this.bodySprite,
      this.doodleMask,
      this.doodleOverlay,
      this.riderSprite,
    );
    this.chassisGroup.addChild(this.visualPivot);

    // Z-order: wheels behind swingarm/fork, chassis on top
    this.container.addChild(
      this.rearWheelGroup,
      this.frontWheelGroup,
      this.swingarmSprite,
      this.forkSprite,
      this.chassisGroup,
    );

    this.applyModeVisuals('rookie');
  }

  private applyModeVisuals(mode: RideMode): void {
    if (this.currentMode === mode) return;
    this.currentMode = mode;

    const isPro = mode === 'pro';
    const profile = BIKE_VISUAL_PROFILES[mode];

    this.bodySprite.texture = this.assets.getTexture(isPro ? 'bikeCafeBody' : 'bikeBody');
    const wheelTex = this.assets.getTexture(isPro ? 'bikeCafeWheel' : 'bikeWheel');
    this.rearWheelSprite.texture = wheelTex;
    this.frontWheelSprite.texture = wheelTex;
    this.forkSprite.texture = this.assets.getTexture(isPro ? 'bikeCafeFork' : 'bikeFork');
    this.swingarmSprite.texture = this.assets.getTexture(isPro ? 'bikeCafeSwingarm' : 'bikeSwingarm');

    this.doodleOverlay.visible = profile.showFairingDoodles;
    this.flameSprite.position.set(profile.flamePos.x, profile.flamePos.y);
    this.headlightCone.position.set(profile.headlightOffset.x, profile.headlightOffset.y);
  }

  triggerBackfire(): void {
    this.backfireTimer = 0.14;
    this.flameSprite.gotoAndPlay(0);
  }

  update(
    snapshot: SimulationSnapshot,
    rearWheelPos: { x: number; y: number },
    frontWheelPos: { x: number; y: number },
    dtSeconds: number,
    squashX = 1,
    squashY = 1,
  ): void {
    this.applyModeVisuals(snapshot.mode);
    const profile = BIKE_VISUAL_PROFILES[snapshot.mode];

    this.animTime += dtSeconds;
    if (this.backfireTimer > 0) {
      this.backfireTimer = Math.max(0, this.backfireTimer - dtSeconds);
    }

    const cx = snapshot.position.x;
    const cy = snapshot.position.y;
    const angle = snapshot.angle;

    // Position and orient chassis
    this.chassisGroup.position.set(cx, cy);
    this.chassisGroup.rotation = angle;
    this.chassisGroup.alpha = snapshot.crashed ? 0.78 : 1;

    // Visual-only squash/stretch + subtle engine idle vibration
    const rpmNorm = Math.max(0, Math.min(1, (snapshot.rpm - ENGINE.idleRpm) / (ENGINE.redlineRpm - ENGINE.idleRpm)));
    const vibAmp = !snapshot.stalled && !snapshot.crashed ? 0.004 + rpmNorm * 0.006 : 0;
    const vibFreq = 26 + rpmNorm * 42;
    this.visualPivot.position.set(0, Math.sin(this.animTime * vibFreq) * vibAmp);
    this.visualPivot.scale.set(squashX, squashY);

    // Headlight beam breathing & speed flare
    const speedNorm = Math.min(1, snapshot.speed / 35);
    this.headlightCone.alpha = snapshot.crashed
      ? 0.25
      : 0.78 + speedNorm * 0.35 + Math.sin(this.animTime * 4.5) * 0.06;
    this.headlightCone.scale.set(0.92 + speedNorm * 0.3, 1);

    // Articulate rear swingarm from chassis pivot to rear wheel axle
    const rearPivotWorld = localToWorld(cx, cy, angle, REAR_SWINGARM_PIVOT);
    const rdx = rearWheelPos.x - rearPivotWorld.x;
    const rdy = rearWheelPos.y - rearPivotWorld.y;
    const rearDist = Math.max(0.25, Math.hypot(rdx, rdy));
    const compressionImpulse = (this.lastRearDist - rearDist) * 0.35;
    this.lastRearDist = rearDist;

    // Animated rider: breathing at idle, aero speed-tuck, lean weight shift, suspension lag bob
    const targetTuck = Math.min(1, snapshot.speed / 24);
    const lerpAlpha = 1 - Math.exp(-8 * dtSeconds);
    this.riderTuck += (targetTuck - this.riderTuck) * lerpAlpha;
    this.riderBob += (compressionImpulse - this.riderBob) * (1 - Math.exp(-12 * dtSeconds));

    const idleBreath = Math.sin(this.animTime * 2.6) * 0.009 * (1 - this.riderTuck);
    const clampedLean = Math.max(-0.6, Math.min(0.6, snapshot.lean));
    this.riderSprite.position.set(
      profile.seatBase.x + clampedLean * 0.07 + this.riderTuck * 0.04,
      profile.seatBase.y - this.riderTuck * 0.045 + idleBreath - this.riderBob * 0.6,
    );
    this.riderSprite.rotation = profile.baseLeanRad - clampedLean * 0.18 - this.riderTuck * 0.12;

    // Slowly drift the hand-drawn fairing doodles (sportbike only)
    if (profile.showFairingDoodles) {
      this.doodleScrollX += dtSeconds * (14 + snapshot.speed * 1.6);
      this.doodleOverlay.tilePosition.set(
        -this.doodleScrollX,
        Math.sin(this.doodleScrollX * 0.025) * 9,
      );
    }

    // Multi-frame animated exhaust flame + shift backfire pop
    const flameRpmNorm = Math.max(0, (snapshot.rpm - 4800) / (ENGINE.redlineRpm - 4800));
    const backfireActive = this.backfireTimer > 0 && !snapshot.crashed;
    const showFlame = (!snapshot.stalled && !snapshot.crashed && flameRpmNorm > 0.12) || backfireActive;
    this.flameSprite.visible = showFlame;
    if (showFlame) {
      this.flameSprite.animationSpeed = (16 + flameRpmNorm * 18) / 60;
      this.flameSprite.update({ deltaTime: dtSeconds * 60 } as Ticker);
      const backfireBoost = backfireActive ? 1.45 : 1;
      const flicker = 0.88 + 0.18 * Math.sin(this.animTime * 48);
      const baseScaleX = 0.76 / this.flameSprite.texture.width;
      const baseScaleY = 0.3 / this.flameSprite.texture.height;
      const scaleLen = (0.48 + flameRpmNorm * 0.95) * flicker * backfireBoost;
      const scaleThick = (0.68 + flameRpmNorm * 0.45) * (backfireActive ? 1.25 : 1);
      this.flameSprite.scale.set(baseScaleX * scaleLen, -baseScaleY * scaleThick);
      this.flameSprite.alpha = Math.min(1, 0.4 + flameRpmNorm * 0.6 + (backfireActive ? 0.3 : 0));
    }

    // Update wheels directly from Planck positions & angles + high-speed blur glow
    this.rearWheelGroup.position.set(rearWheelPos.x, rearWheelPos.y);
    this.rearWheelSprite.rotation = snapshot.rearWheelAngle;
    this.rearSpeedBlur.alpha = Math.max(0, Math.min(0.55, (snapshot.speed - 10) / 30));

    this.frontWheelGroup.position.set(frontWheelPos.x, frontWheelPos.y);
    this.frontWheelSprite.rotation = snapshot.frontWheelAngle;
    this.frontSpeedBlur.alpha = Math.max(0, Math.min(0.45, (snapshot.speed - 12) / 32));

    // Apply articulated swingarm transform
    this.swingarmSprite.position.set(rearPivotWorld.x, rearPivotWorld.y);
    this.swingarmSprite.rotation = Math.atan2(rdy, rdx) + Math.PI;
    const swingarmScaleX = (rearDist / 0.76) / this.swingarmSprite.texture.width;
    const swingarmScaleY = 0.17 / this.swingarmSprite.texture.height;
    this.swingarmSprite.scale.set(swingarmScaleX, -swingarmScaleY);

    // Articulate front fork from steering head to front wheel axle
    const frontPivotWorld = localToWorld(cx, cy, angle, FRONT_FORK_PIVOT);
    const fdx = frontWheelPos.x - frontPivotWorld.x;
    const fdy = frontWheelPos.y - frontPivotWorld.y;
    const frontDist = Math.max(0.25, Math.hypot(fdx, fdy));
    this.forkSprite.position.set(frontPivotWorld.x, frontPivotWorld.y);
    this.forkSprite.rotation = Math.atan2(fdy, fdx) + Math.PI / 2;
    const forkScaleX = 0.14 / this.forkSprite.texture.width;
    const forkScaleY = (frontDist / 0.86) / this.forkSprite.texture.height;
    this.forkSprite.scale.set(forkScaleX, -forkScaleY);
  }

  private createSpeedBlurRing(): Graphics {
    const ring = new Graphics()
      .circle(0, 0, 0.215)
      .stroke({ color: DISPLAY.palette.blue, width: 0.045, alpha: 0.75 });
    ring.blendMode = 'add';
    ring.alpha = 0;
    return ring;
  }
}

function localToWorld(
  cx: number,
  cy: number,
  angle: number,
  local: { readonly x: number; readonly y: number },
): { x: number; y: number } {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: cx + local.x * cos - local.y * sin,
    y: cy + local.x * sin + local.y * cos,
  };
}
