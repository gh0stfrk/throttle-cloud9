import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { getDetailedBannersForTrack, SPONSORS, type DetailedSponsorBanner } from '../assets/manifest';
import type { GameAssets } from '../assets/registry';
import { DISPLAY } from '../config';
import {
  courseHeightAt,
  courseSlopeAt,
  TRACKS,
  type LaunchRampDefinition,
  type LoopRampDefinition,
  type TrackDefinition,
} from '../sim/course';
import { easeOutBack } from './feedback';

const ROAD_DEPTH_METERS = 24;
const STREAK_SPACING_METERS = 16;

interface RoadStreak {
  graphics: Graphics;
  baseLength: number;
  phase: number;
}

interface RampMarkerNode {
  graphics: Graphics;
  phase: number;
}

interface GantryBeacon {
  lamp: Graphics;
  phase: number;
}

interface CheckpointNode {
  x: number;
  signGroup: Container;
  beacon: Graphics;
  passed: boolean;
  popElapsed: number;
}

interface SponsorBoardNode {
  x: number;
  glowStrip: Graphics;
}

interface LoopPulseNode {
  graphics: Graphics;
  phase: number;
}

interface LaunchLipBeacon {
  graphics: Graphics;
  phase: number;
}

export class RoadLayer extends Container {
  private readonly assets: GameAssets;
  private track: TrackDefinition;
  private readonly bannersContainer = new Container();
  private readonly propsContainer = new Container();
  private readonly loopsContainer = new Container();
  private readonly roadFill = new Graphics();
  private readonly roadRibs = new Graphics();
  private readonly launchAccents = new Graphics();
  private readonly roadEdgeGlow = new Graphics();
  private readonly roadEdgeCore = new Graphics();
  private readonly streaksContainer = new Container();
  private readonly chevronsContainer = new Container();
  private readonly streaks: RoadStreak[] = [];
  private readonly rampMarkers: RampMarkerNode[] = [];
  private readonly loopPulses: LoopPulseNode[] = [];
  private readonly launchBeacons: LaunchLipBeacon[] = [];
  private readonly gantryBeacons: GantryBeacon[] = [];
  /** The START gantry, faded while the big track title is up so the two don't overlap. */
  private startGantry: Container | null = null;
  private readonly checkpoints: CheckpointNode[] = [];
  private readonly sponsorBoards: SponsorBoardNode[] = [];
  private elapsedSeconds = 0;

  constructor(assets: GameAssets, track: TrackDefinition = TRACKS[0]) {
    super();
    this.assets = assets;
    this.track = track;
    this.addChild(
      this.bannersContainer,
      this.propsContainer,
      this.loopsContainer,
      this.roadFill,
      this.roadRibs,
      this.launchAccents,
      this.streaksContainer,
      this.chevronsContainer,
      this.roadEdgeGlow,
      this.roadEdgeCore,
    );
    this.rebuildTrack(track);
  }

  setTrack(track: TrackDefinition): void {
    this.track = track;
    this.rebuildTrack(track);
  }

  private rebuildTrack(track: TrackDefinition): void {
    this.track = track;
    this.roadFill.clear();
    this.roadRibs.clear();
    this.launchAccents.clear();
    this.roadEdgeGlow.clear();
    this.roadEdgeCore.clear();

    for (const child of this.bannersContainer.removeChildren()) child.destroy({ children: true });
    for (const child of this.propsContainer.removeChildren()) child.destroy({ children: true });
    for (const child of this.loopsContainer.removeChildren()) child.destroy({ children: true });
    for (const child of this.streaksContainer.removeChildren()) child.destroy({ children: true });
    for (const child of this.chevronsContainer.removeChildren()) child.destroy({ children: true });

    this.streaks.length = 0;
    this.rampMarkers.length = 0;
    this.loopPulses.length = 0;
    this.launchBeacons.length = 0;
    this.gantryBeacons.length = 0;
    this.checkpoints.length = 0;
    this.sponsorBoards.length = 0;

    this.buildRoadGeometry();
    this.buildLoopRamps();
    this.buildLaunchRampAccents();
    this.buildSpeedStreaks();
    this.buildRampChevrons();
    this.buildTracksideProps();
  }

  resetCheckpoints(): void {
    for (const cp of this.checkpoints) {
      cp.passed = false;
      cp.popElapsed = 0;
      cp.signGroup.scale.set(1, 1);
      cp.beacon.tint = DISPLAY.palette.blue;
    }
  }

  update(speedMetersPerSecond: number, bikeX: number, dtSeconds: number): void {
    this.elapsedSeconds += dtSeconds;

    // 1. Quiet, minimal lane dashes that lengthen gently with speed
    const speedFactor = Math.min(1, speedMetersPerSecond / 42);
    const stretch = 0.85 + speedFactor * 0.95;
    const baseAlpha = 0.14 + speedFactor * 0.18;
    for (const streak of this.streaks) {
      streak.graphics.scale.x = stretch;
      streak.graphics.alpha = baseAlpha;
    }

    // 2. Calm, flush-mounted ramp sightline ticks
    for (const marker of this.rampMarkers) {
      const wave = 0.5 + 0.5 * Math.sin(this.elapsedSeconds * 1.8 - marker.phase);
      marker.graphics.alpha = 0.24 + wave * 0.22;
    }

    // 3. Subtle steady breathing on START / FINISH gantry status LEDs
    for (const b of this.gantryBeacons) {
      const pulse = 0.55 + 0.22 * Math.sin(this.elapsedSeconds * 2.0 - b.phase);
      b.lamp.alpha = pulse;
    }

    // 4. Checkpoint beacons & clean pass-through settle
    for (const cp of this.checkpoints) {
      if (!cp.passed && bikeX >= cp.x) {
        cp.passed = true;
        cp.popElapsed = 0.0001;
        cp.beacon.tint = DISPLAY.palette.amber;
      }
      if (cp.popElapsed > 0) {
        cp.popElapsed += dtSeconds;
        const duration = 0.3;
        if (cp.popElapsed >= duration) {
          cp.popElapsed = 0;
          cp.signGroup.scale.set(1, 1);
        } else {
          const eased = easeOutBack(cp.popElapsed / duration);
          const s = 1.2 + (1 - 1.2) * eased;
          cp.signGroup.scale.set(s, s);
        }
      }
      cp.beacon.alpha = cp.passed ? 0.92 : 0.65;
    }

    // 5. Calm proximity accent on trackside boards & banners
    for (const board of this.sponsorBoards) {
      const dist = Math.abs(bikeX - board.x);
      const proximity = Math.max(0, 1 - dist / 16);
      board.glowStrip.alpha = 0.14 + proximity * 0.26;
    }

    // 6. Gentle directional flow ticks inside vertical loop ramps
    const loopPulseRate = 2.0 + speedFactor * 1.5;
    for (const pulse of this.loopPulses) {
      const wave = 0.5 + 0.5 * Math.sin(this.elapsedSeconds * loopPulseRate - pulse.phase);
      pulse.graphics.alpha = 0.14 + wave * 0.24;
    }

    // 7. Restrained takeoff lip accent on big-air launch ramps
    for (const beacon of this.launchBeacons) {
      const wave = 0.5 + 0.5 * Math.sin(this.elapsedSeconds * 2.0 - beacon.phase);
      beacon.graphics.alpha = 0.52 + wave * 0.26;
    }
  }

  private buildRoadGeometry(): void {
    const points = this.track.points;
    const first = points[0];
    const last = points[points.length - 1];

    // Deep matte architectural midnight-navy base under the surface
    this.roadFill.moveTo(first.x, first.y - ROAD_DEPTH_METERS);
    for (const pt of points) {
      this.roadFill.lineTo(pt.x, pt.y);
    }
    this.roadFill.lineTo(last.x, last.y - ROAD_DEPTH_METERS).closePath().fill(0x060f1d);

    // Clean, slim dark-slate road deck band
    this.roadFill.moveTo(first.x, first.y - 0.62);
    for (const pt of points) {
      this.roadFill.lineTo(pt.x, pt.y);
    }
    for (let i = points.length - 1; i >= 0; i -= 1) {
      this.roadFill.lineTo(points[i].x, points[i].y - 0.62);
    }
    this.roadFill.closePath().fill(0x0d1f38);

    // Subtle recessed deck shadow line for depth
    this.roadFill.moveTo(first.x, first.y - 0.64);
    for (const pt of points.slice(1)) {
      this.roadFill.lineTo(pt.x, pt.y - 0.64);
    }
    this.roadFill.stroke({ color: 0x040b16, width: 0.08, alpha: 0.75 });

    // Minimalist spaced vertical architectural piers underneath the deck
    for (let x = first.x; x <= last.x; x += 16) {
      const topY = courseHeightAt(x, points);
      this.roadRibs.moveTo(x, topY - 0.66).lineTo(x, topY - ROAD_DEPTH_METERS);
    }
    this.roadRibs.stroke({ color: DISPLAY.palette.roadRib, width: 0.08, alpha: 0.22 });

    // Restrained, crisp road crest: soft low-alpha rim + hairline blue & ice-white edge
    this.roadEdgeGlow.moveTo(first.x, first.y - 0.03);
    for (const pt of points.slice(1)) {
      this.roadEdgeGlow.lineTo(pt.x, pt.y - 0.03);
    }
    this.roadEdgeGlow.stroke({
      color: DISPLAY.palette.blue,
      width: 0.2,
      alpha: 0.14,
      cap: 'round',
      join: 'round',
    });
    this.roadEdgeGlow.blendMode = 'add';

    this.roadEdgeCore.moveTo(first.x, first.y - 0.02);
    for (const pt of points.slice(1)) {
      this.roadEdgeCore.lineTo(pt.x, pt.y - 0.02);
    }
    this.roadEdgeCore.stroke({
      color: DISPLAY.palette.blue,
      width: 0.085,
      alpha: 0.85,
      cap: 'round',
      join: 'round',
    });

    this.roadEdgeCore.moveTo(first.x, first.y + 0.005);
    for (const pt of points.slice(1)) {
      this.roadEdgeCore.lineTo(pt.x, pt.y + 0.005);
    }
    this.roadEdgeCore.stroke({
      color: 0xd9f2ff,
      width: 0.026,
      alpha: 0.65,
      cap: 'round',
      join: 'round',
    });
  }

  private buildLoopRamps(): void {
    const loops = this.track.loops;
    if (!loops?.length) return;
    for (const loop of loops) {
      this.addLoopRampVisual(loop);
    }
  }

  private addLoopRampVisual(loop: LoopRampDefinition): void {
    const baseY = courseHeightAt(loop.centerX, this.track.points);
    const centerY = baseY + loop.radius;
    const innerR = loop.radius;
    const bandThickness = 0.88;
    const outerR = innerR + bandThickness;

    const group = new Container();

    // 1. Minimalist tapered matte architectural A-frame supports
    const pylons = new Graphics();
    for (const side of [-1, 1]) {
      const topX = loop.centerX + side * (outerR * 0.86);
      const topY = centerY - outerR * 0.34;
      const footX = loop.centerX + side * (outerR * 1.14);
      const footInnerX = loop.centerX + side * (outerR * 0.78);
      pylons
        .moveTo(topX, topY)
        .lineTo(footX, baseY - 0.08)
        .lineTo(footInnerX, baseY - 0.08)
        .closePath()
        .fill({ color: 0x071324, alpha: 0.92 })
        .stroke({ color: DISPLAY.palette.roadRib, width: 0.06, alpha: 0.45 });
    }
    group.addChild(pylons);

    // 2. Sculptural matte midnight-navy structural ring
    const ringBody = new Graphics();
    const ringMidR = (innerR + outerR) * 0.5;
    ringBody.circle(loop.centerX, centerY, ringMidR).stroke({
      color: 0x071324,
      width: bandThickness,
      alpha: 0.92,
    });
    const shoulderWidth = 0.34;
    ringBody.circle(loop.centerX, centerY, innerR + shoulderWidth * 0.5).stroke({
      color: 0x0e233f,
      width: shoulderWidth,
      alpha: 0.85,
    });
    group.addChild(ringBody);

    // 3. Minimal hairline radial panel seams (no heavy cross-hatching)
    const ribs = new Graphics();
    const ribCount = 12;
    for (let i = 0; i < ribCount; i += 1) {
      const phi = (i / ribCount) * Math.PI * 2;
      const ix = loop.centerX + Math.sin(phi) * innerR;
      const iy = centerY - Math.cos(phi) * innerR;
      const ox = loop.centerX + Math.sin(phi) * outerR;
      const oy = centerY - Math.cos(phi) * outerR;
      ribs.moveTo(ix, iy).lineTo(ox, oy);
    }
    ribs.stroke({ color: DISPLAY.palette.roadRib, width: 0.055, alpha: 0.3 });
    group.addChild(ribs);

    // 4. Clean slate-blue outer hairline & crisp inner riding track edge
    const outerRim = new Graphics();
    outerRim.circle(loop.centerX, centerY, outerR).stroke({
      color: DISPLAY.palette.blue,
      width: 0.06,
      alpha: 0.32,
    });
    group.addChild(outerRim);

    const innerGlow = new Graphics();
    innerGlow.circle(loop.centerX, centerY, innerR + 0.03).stroke({
      color: DISPLAY.palette.blue,
      width: 0.22,
      alpha: 0.14,
    });
    innerGlow.blendMode = 'add';
    group.addChild(innerGlow);

    const innerCore = new Graphics();
    innerCore.circle(loop.centerX, centerY, innerR + 0.015).stroke({
      color: DISPLAY.palette.blue,
      width: 0.09,
      alpha: 0.84,
    });
    innerCore.circle(loop.centerX, centerY, innerR).stroke({
      color: 0xd9f2ff,
      width: 0.028,
      alpha: 0.65,
    });
    group.addChild(innerCore);

    // 5. Subtle, low-contrast directional flow ticks inside the ring
    const pulseCount = 8;
    const pulseR = innerR + 0.34;
    for (let i = 0; i < pulseCount; i += 1) {
      const phi = (i / pulseCount) * Math.PI * 2;
      const px = loop.centerX + Math.sin(phi) * pulseR;
      const py = centerY - Math.cos(phi) * pulseR;
      const dash = new Graphics()
        .roundRect(-0.36, -0.035, 0.72, 0.07, 0.035)
        .fill(0x56d4ff);
      dash.position.set(px, py);
      dash.rotation = phi;
      group.addChild(dash);
      this.loopPulses.push({ graphics: dash, phase: (i / pulseCount) * Math.PI * 2 });
    }

    this.loopsContainer.addChild(group);
  }

  private buildLaunchRampAccents(): void {
    const ramps = this.track.launchRamps;
    if (!ramps?.length) return;
    ramps.forEach((ramp, index) => {
      this.addLaunchRampVisual(ramp, index);
    });
  }

  private addLaunchRampVisual(ramp: LaunchRampDefinition, index: number): void {
    const points = this.track.points;
    const samples = 8;
    const step = (ramp.lipX - ramp.startX) / samples;

    // Subtle dark architectural support piers under the launch deck
    for (let i = 2; i <= samples; i += 2) {
      const x = ramp.startX + i * step;
      const topY = courseHeightAt(x, points);
      const baseY = courseHeightAt(ramp.startX, points);
      const trussBottomY = Math.min(topY - 1.2, baseY - 0.8);
      this.launchAccents
        .moveTo(x, topY - 0.16)
        .lineTo(x, trussBottomY)
        .stroke({ color: DISPLAY.palette.roadRib, width: 0.07, alpha: 0.34 });
    }

    // Refined ice-blue surface edge accent along the takeoff curve
    const lipAccent = new Graphics();
    const firstY = courseHeightAt(ramp.startX, points);
    lipAccent.moveTo(ramp.startX, firstY + 0.02);
    for (let i = 1; i <= samples; i += 1) {
      const x = ramp.startX + i * step;
      lipAccent.lineTo(x, courseHeightAt(x, points) + 0.02);
    }
    lipAccent.stroke({
      color: 0x56d4ff,
      width: 0.11,
      alpha: 0.55,
      cap: 'round',
      join: 'round',
    });

    // Clean, minimal takeoff crest cap
    const lipY = courseHeightAt(ramp.lipX, points);
    const lipSlope = courseSlopeAt(ramp.lipX - 0.5, points);
    const beacon = new Graphics()
      .roundRect(-0.85, -0.055, 0.95, 0.11, 0.055)
      .fill(0x56d4ff);
    beacon.position.set(ramp.lipX, lipY + 0.015);
    beacon.rotation = lipSlope;

    this.loopsContainer.addChild(lipAccent, beacon);
    this.launchBeacons.push({ graphics: beacon, phase: index * 1.1 });
  }

  private buildSpeedStreaks(): void {
    const points = this.track.points;
    const startX = points[0].x + 6;
    const endX = points[points.length - 1].x - 6;
    let index = 0;

    for (let x = startX; x <= endX; x += STREAK_SPACING_METERS) {
      const y = courseHeightAt(x, points) - 0.34;
      const slope = courseSlopeAt(x, points);
      const baseLength = 1.35;
      const isRunoff = x > this.track.finishX;
      const g = new Graphics()
        .roundRect(-baseLength / 2, -0.032, baseLength, 0.064, 0.032)
        .fill(isRunoff ? DISPLAY.palette.amber : 0x56d4ff);
      g.position.set(x, y);
      g.rotation = slope;
      this.streaksContainer.addChild(g);
      this.streaks.push({ graphics: g, baseLength, phase: index * 0.65 });
      index += 1;
    }
  }

  private buildRampChevrons(): void {
    const points = this.track.points;
    this.track.rampChevrons.forEach((x, idx) => {
      const y = courseHeightAt(x, points) - 0.28;
      const slope = courseSlopeAt(x, points);
      const tick = new Graphics();
      // Sleek, minimal recessed double-chevron sightline flush inside the road deck
      tick
        .moveTo(-0.34, 0.14)
        .lineTo(-0.1, 0)
        .lineTo(-0.34, -0.14)
        .moveTo(0.06, 0.14)
        .lineTo(0.3, 0)
        .lineTo(0.06, -0.14)
        .stroke({ color: 0x56d4ff, width: 0.055, cap: 'round', join: 'round' });
      tick.position.set(x, y);
      tick.rotation = slope;
      this.chevronsContainer.addChild(tick);
      this.rampMarkers.push({ graphics: tick, phase: idx * 0.7 });
    });
  }

  private buildTracksideProps(): void {
    // Start gate
    this.startGantry = this.addGantry(this.track.startX, 'START', DISPLAY.palette.blue);

    // Finish gate
    this.addGantry(this.track.finishX, 'FINISH', DISPLAY.palette.amber);

    // End-of-runoff safety barrier
    this.addStopBarrier(this.track.runoffEndX);

    // Checkpoint markers
    for (const x of this.track.checkpoints) {
      this.addCheckpointMarker(x, `${x}M`);
    }

    // Trackside placeholder sponsor boards from sponsors.json
    this.track.sponsorPositions.forEach((x, idx) => {
      const sponsor = SPONSORS[idx % SPONSORS.length];
      this.addSponsorBoard(x, sponsor.name, sponsor.tagline, sponsor.accent);
    });

    // Large background stadium photo banners from sponsors-detailed.json
    const detailedBanners = getDetailedBannersForTrack(this.track.id);
    if (detailedBanners.length > 0) {
      this.track.bannerPositions.forEach((x, idx) => {
        const banner = detailedBanners[idx % detailedBanners.length];
        this.addDetailedSponsorBanner(x, banner);
      });
    }
  }

  private addStopBarrier(x: number): void {
    const y = courseHeightAt(x, this.track.points);
    const barrier = new Graphics();
    barrier.position.set(x, y);
    barrier
      .roundRect(-0.24, 0, 0.48, 2.8, 0.08)
      .fill({ color: 0x071324, alpha: 0.94 })
      .stroke({ color: DISPLAY.palette.amber, width: 0.05, alpha: 0.75 });
    for (let i = 0; i < 4; i += 1) {
      barrier.roundRect(-0.16, 0.28 + i * 0.62, 0.32, 0.2, 0.04).fill({ color: DISPLAY.palette.amber, alpha: 0.8 });
    }
    this.propsContainer.addChild(barrier);
  }

  private addGantry(x: number, label: string, accent: number): Container {
    const group = new Container();
    const y = courseHeightAt(x, this.track.points);
    const gantry = new Graphics();
    gantry.position.set(x, y);

    // Slender architectural vertical mast & matte overhead timing bar
    gantry.rect(-0.16, 0, 0.16, 5.2).fill(0x0c1d35).stroke({ color: DISPLAY.palette.roadRib, width: 0.035, alpha: 0.6 });
    gantry
      .roundRect(-0.24, 4.62, 2.24, 0.62, 0.08)
      .fill({ color: 0x071324, alpha: 0.94 })
      .stroke({ color: accent, width: 0.045, alpha: 0.65 });
    gantry.rect(-0.18, 4.62, 2.12, 0.055).fill({ color: accent, alpha: 0.9 });

    const text = new Text({
      text: label,
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: DISPLAY.fonts.display,
        fontSize: 32,
        fontWeight: '700',
        fontStyle: 'italic',
        letterSpacing: 3,
      },
    });
    text.anchor.set(0.5);
    // Flip Y scale so text is upright inside the Y-flipped worldLayer
    text.scale.set(0.0125, -0.0125);
    text.position.set(x + 0.88, y + 4.94);

    group.addChild(gantry, text);

    // 3 refined, calm timing status LEDs
    for (let i = 0; i < 3; i += 1) {
      const lamp = new Graphics().circle(0, 0, 0.068).fill(accent);
      lamp.position.set(x + 0.42 + i * 0.46, y + 4.44);
      group.addChild(lamp);
      this.gantryBeacons.push({ lamp, phase: i * 1.1 });
    }
    this.propsContainer.addChild(group);
    return group;
  }

  /** 0..1: dims the START gantry (the track title covers that part of the screen at the start). */
  setStartGantryAlpha(alpha: number): void {
    if (this.startGantry) this.startGantry.alpha = Math.max(0, Math.min(1, alpha));
  }

  private addCheckpointMarker(x: number, label: string): void {
    const y = courseHeightAt(x, this.track.points);
    const post = new Graphics();
    post.position.set(x, y);
    post.rect(-0.045, 0, 0.09, 2.45).fill({ color: 0x0e223d, alpha: 0.88 });

    const signGroup = new Container();
    signGroup.position.set(x, y + 2.48);
    const signBg = new Graphics()
      .roundRect(-0.56, -0.22, 1.12, 0.44, 0.14)
      .fill({ color: 0x071324, alpha: 0.88 })
      .stroke({ color: DISPLAY.palette.blue, width: 0.04, alpha: 0.55 });

    const text = new Text({
      text: label,
      style: {
        fill: 0xd4e8fa,
        fontFamily: DISPLAY.fonts.mono,
        fontSize: 22,
        fontWeight: '700',
        letterSpacing: 1,
      },
    });
    text.anchor.set(0.5);
    text.scale.set(0.0125, -0.0125);

    const beacon = new Graphics().circle(0, 0, 0.065).fill(DISPLAY.palette.white);
    beacon.tint = DISPLAY.palette.blue;
    beacon.position.set(0, 0.34);

    signGroup.addChild(signBg, text, beacon);
    this.propsContainer.addChild(post, signGroup);
    this.checkpoints.push({
      x,
      signGroup,
      beacon,
      passed: false,
      popElapsed: 0,
    });
  }

  private addSponsorBoard(x: number, name: string, tagline: string, accentHex: string): void {
    const y = courseHeightAt(x, this.track.points);
    const slope = courseSlopeAt(x, this.track.points);
    const accent = Number.parseInt(accentHex.replace('#', ''), 16);

    const holder = new Container();
    holder.position.set(x, y);
    holder.rotation = slope;

    const board = new Graphics();
    // Slender support legs
    board.rect(-1.85, -0.1, 0.09, 0.55).fill({ color: 0x0c1d35, alpha: 0.85 });
    board.rect(1.76, -0.1, 0.09, 0.55).fill({ color: 0x0c1d35, alpha: 0.85 });
    // Minimal matte slate panel
    board
      .roundRect(-2.2, 0.4, 4.4, 1.04, 0.12)
      .fill({ color: 0x071324, alpha: 0.84 })
      .stroke({ color: accent, width: 0.04, alpha: 0.42 });
    board.rect(-2.2, 0.4, 0.09, 1.04).fill({ color: accent, alpha: 0.8 });

    // Subtle proximity top hairline (non-additive, calm)
    const glowStrip = new Graphics().roundRect(-2.05, 1.39, 4.1, 0.04, 0.02).fill(accent);
    glowStrip.alpha = 0.18;

    const title = new Text({
      text: name,
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: DISPLAY.fonts.display,
        fontSize: 32,
        fontWeight: '700',
        fontStyle: 'italic',
        letterSpacing: 2.2,
      },
    });
    title.anchor.set(0.5);
    title.scale.set(0.0125, -0.0125);
    title.position.set(0.06, 1.06);

    const sub = new Text({
      text: tagline,
      style: {
        fill: accent,
        fontFamily: DISPLAY.fonts.mono,
        fontSize: 16,
        fontWeight: '600',
        letterSpacing: 1.8,
      },
    });
    sub.anchor.set(0.5);
    sub.scale.set(0.0115, -0.0115);
    sub.position.set(0.06, 0.68);
    sub.alpha = 0.85;

    holder.addChild(board, glowStrip, title, sub);
    this.propsContainer.addChild(holder);
    this.sponsorBoards.push({ x, glowStrip });
  }

  private addDetailedSponsorBanner(x: number, banner: DetailedSponsorBanner): void {
    const y = courseHeightAt(x, this.track.points);
    const accent = Number.parseInt(banner.accent.replace('#', ''), 16);
    const bg = Number.parseInt(banner.background.replace('#', ''), 16);
    const w = banner.widthMeters;
    const h = banner.heightMeters;
    const baseY = banner.elevationMeters;
    const halfW = w * 0.5;
    const legInset = Math.max(0.8, halfW - 1.1);

    const holder = new Container();
    holder.position.set(x, y);

    const structure = new Graphics();
    // Clean, slender architectural support columns behind the road
    structure.rect(-legInset - 0.09, -4.5, 0.18, baseY + 4.7).fill({ color: 0x0b1a30, alpha: 0.9 });
    structure.rect(legInset - 0.09, -4.5, 0.18, baseY + 4.7).fill({ color: 0x0b1a30, alpha: 0.9 });

    // Main stadium billboard housing with refined thin hairline border
    structure
      .roundRect(-halfW - 0.1, baseY - 0.1, w + 0.2, h + 0.2, 0.18)
      .fill({ color: bg, alpha: 0.9 })
      .stroke({ color: accent, width: 0.055, alpha: 0.55 });

    // Clean minimal top "SPONSOR" tab on the billboard frame
    structure
      .roundRect(-1.1, baseY + h + 0.08, 2.2, 0.36, 0.14)
      .fill({ color: 0x071324, alpha: 0.92 })
      .stroke({ color: accent, width: 0.04, alpha: 0.5 });

    const sponsorBadge = new Text({
      text: banner.tier === 'headline' ? 'HEADLINE SPONSOR' : 'OFFICIAL SPONSOR',
      style: {
        fill: accent,
        fontFamily: DISPLAY.fonts.mono,
        fontSize: 15,
        fontWeight: '700',
        letterSpacing: 1.8,
      },
    });
    sponsorBadge.anchor.set(0.5);
    sponsorBadge.scale.set(0.0115, -0.0115);
    sponsorBadge.position.set(0, baseY + h + 0.26);

    // Calm proximity top hairline
    const glowStrip = new Graphics()
      .roundRect(-halfW + 0.15, baseY + h + 0.02, w - 0.3, 0.05, 0.025)
      .fill(accent);
    glowStrip.alpha = 0.2;

    holder.addChild(structure, glowStrip, sponsorBadge);

    const texture = this.assets.getBannerTexture(banner.id);
    if (texture && texture.width > 0 && texture.height > 0) {
      const innerW = w - 0.12;
      const innerH = h - 0.12;
      const photo = new Sprite(texture);
      photo.anchor.set(0.5);
      // worldLayer has negative Y scale; negate sprite Y scale so the photo stays upright.
      photo.scale.set(innerW / texture.width, -(innerH / texture.height));
      photo.position.set(0, baseY + h * 0.5);
      photo.alpha = 0.92;
      holder.addChild(photo);
    } else {
      // Vector fallback when no .jpg/.png image is configured
      const nameText = new Text({
        text: banner.name,
        style: {
          fill: DISPLAY.palette.white,
          fontFamily: DISPLAY.fonts.display,
          fontSize: 54,
          fontWeight: '700',
          fontStyle: 'italic',
          letterSpacing: 3,
        },
      });
      nameText.anchor.set(0.5);
      nameText.scale.set(0.0155, -0.0155);
      nameText.position.set(0, baseY + h * 0.6);

      const tagText = new Text({
        text: banner.tagline,
        style: {
          fill: accent,
          fontFamily: DISPLAY.fonts.mono,
          fontSize: 20,
          fontWeight: '600',
          letterSpacing: 2.2,
        },
      });
      tagText.anchor.set(0.5);
      tagText.scale.set(0.0135, -0.0135);
      tagText.position.set(0, baseY + h * 0.28);

      holder.addChild(nameText, tagText);
    }

    this.bannersContainer.addChild(holder);
    this.sponsorBoards.push({ x, glowStrip });
  }
}
