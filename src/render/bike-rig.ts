import { Container, Graphics, Sprite, TilingSprite } from 'pixi.js';
import type { GameAssets } from '../assets/registry';
import { DISPLAY, ENGINE } from '../config';
import type { SimulationSnapshot } from '../sim/sim';

// Local chassis anchor points for suspension linkage (in meters, relative to chassis center)
const REAR_SWINGARM_PIVOT = { x: -0.18, y: -0.12 };
const FRONT_FORK_PIVOT = { x: 0.48, y: 0.24 };

export class BikeRig {
  readonly container = new Container();

  private readonly rearWheelSprite: Sprite;
  private readonly frontWheelSprite: Sprite;
  private readonly swingarmSprite: Sprite;
  private readonly forkSprite: Sprite;
  private readonly chassisGroup = new Container();
  private readonly bodySprite: Sprite;
  private readonly doodleMask: Graphics;
  private readonly doodleOverlay: TilingSprite;
  private readonly riderSprite: Sprite;
  private readonly flameSprite: Sprite;
  private readonly headlightCone: Graphics;
  private doodleScrollX = 0;

  constructor(assets: GameAssets) {
    this.rearWheelSprite = assets.createWorldSprite('bikeWheel');
    this.frontWheelSprite = assets.createWorldSprite('bikeWheel');
    this.swingarmSprite = assets.createWorldSprite('bikeSwingarm');
    this.forkSprite = assets.createWorldSprite('bikeFork');
    this.bodySprite = assets.createWorldSprite('bikeBody');
    this.riderSprite = assets.createWorldSprite('bikeRider');
    this.flameSprite = assets.createWorldSprite('exhaustFlame');
    this.flameSprite.blendMode = 'add';
    this.flameSprite.position.set(-0.74, 0.01);

    // Soft additive headlight beam ahead of the nose
    this.headlightCone = new Graphics()
      .moveTo(0.76, 0.14)
      .lineTo(3.8, 0.85)
      .lineTo(3.8, -0.55)
      .closePath()
      .fill({ color: DISPLAY.palette.blue, alpha: 0.14 });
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

    this.riderSprite.position.set(-0.08, 0.62);

    this.chassisGroup.addChild(
      this.headlightCone,
      this.flameSprite,
      this.riderSprite,
      this.bodySprite,
      this.doodleMask,
      this.doodleOverlay,
    );

    // Z-order: wheels behind swingarm/fork, chassis on top
    this.container.addChild(
      this.rearWheelSprite,
      this.frontWheelSprite,
      this.swingarmSprite,
      this.forkSprite,
      this.chassisGroup,
    );
  }

  update(
    snapshot: SimulationSnapshot,
    rearWheelPos: { x: number; y: number },
    frontWheelPos: { x: number; y: number },
    dtSeconds: number,
  ): void {
    const cx = snapshot.position.x;
    const cy = snapshot.position.y;
    const angle = snapshot.angle;

    // Position and orient chassis
    this.chassisGroup.position.set(cx, cy);
    this.chassisGroup.rotation = angle;
    this.chassisGroup.alpha = snapshot.crashed ? 0.78 : 1;

    // Subtle rider weight shift based on lean
    const clampedLean = Math.max(-0.6, Math.min(0.6, snapshot.lean));
    this.riderSprite.position.set(-0.08 + clampedLean * 0.08, 0.62);
    this.riderSprite.rotation = -clampedLean * 0.18;

    // Slowly drift the hand-drawn fairing doodles
    this.doodleScrollX += dtSeconds * (12 + snapshot.speed * 1.4);
    this.doodleOverlay.tilePosition.set(-this.doodleScrollX, Math.sin(this.doodleScrollX * 0.02) * 8);

    // Exhaust flame reacts to RPM & speed
    const rpmNorm = Math.max(0, (snapshot.rpm - 5000) / (ENGINE.redlineRpm - 5000));
    const showFlame = !snapshot.stalled && !snapshot.crashed && rpmNorm > 0.15;
    this.flameSprite.visible = showFlame;
    if (showFlame) {
      const flicker = 0.8 + 0.3 * Math.sin(this.doodleScrollX * 0.9);
      const baseScaleX = 0.72 / this.flameSprite.texture.width;
      const baseScaleY = 0.28 / this.flameSprite.texture.height;
      this.flameSprite.scale.set(baseScaleX * (0.45 + rpmNorm * 0.95) * flicker, -baseScaleY * (0.65 + rpmNorm * 0.45));
      this.flameSprite.alpha = Math.min(1, 0.35 + rpmNorm * 0.65);
    }

    // Update wheels directly from Planck positions & angles (no redraw!)
    this.rearWheelSprite.position.set(rearWheelPos.x, rearWheelPos.y);
    this.rearWheelSprite.rotation = snapshot.rearWheelAngle;

    this.frontWheelSprite.position.set(frontWheelPos.x, frontWheelPos.y);
    this.frontWheelSprite.rotation = snapshot.frontWheelAngle;

    // Articulate rear swingarm from chassis pivot to rear wheel axle
    const rearPivotWorld = localToWorld(cx, cy, angle, REAR_SWINGARM_PIVOT);
    const rdx = rearWheelPos.x - rearPivotWorld.x;
    const rdy = rearWheelPos.y - rearPivotWorld.y;
    const rearDist = Math.max(0.25, Math.hypot(rdx, rdy));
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
