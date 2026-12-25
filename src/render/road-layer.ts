import { AnimatedSprite, Container, Graphics, Sprite, Text, type Ticker } from 'pixi.js';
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
const STREAK_SPACING_METERS = 8;

interface RoadStreak {
  graphics: Graphics;
  baseLength: number;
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
  private readonly chevrons: AnimatedSprite[] = [];
  private readonly loopPulses: LoopPulseNode[] = [];
  private readonly launchBeacons: LaunchLipBeacon[] = [];
  private readonly gantryBeacons: GantryBeacon[] = [];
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
    this.chevrons.length = 0;
    this.loopPulses.length = 0;
    this.launchBeacons.length = 0;
    this.gantryBeacons.length = 0;
    this.checkpoints.length = 0;
    this.sponsorBoards.length = 0;

    this.buildRoadGeometry();
    this.buildLoopRamps();
    this.buildLaunchRampAccents();
    this.buildSpeedStreaks();
    this.buildRampChevrons(this.assets);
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

    // 1. Speed-reactive & shimmering road streaks
    const speedFactor = Math.min(1, speedMetersPerSecond / 38);
    const stretch = 0.65 + speedFactor * 2.1;
    const baseAlpha = 0.28 + speedFactor * 0.64;
    for (const streak of this.streaks) {
      const shimmer = 0.85 + 0.15 * Math.sin(this.elapsedSeconds * 5 + streak.phase);
      streak.graphics.scale.x = stretch;
      streak.graphics.alpha = baseAlpha * shimmer;
    }

    // 2. Animated ramp leading-line chevrons (level-design sightlines)
    const tickerShim = { deltaTime: dtSeconds * 60 } as Ticker;
    for (let i = 0; i < this.chevrons.length; i += 1) {
      const chevron = this.chevrons[i];
      chevron.update(tickerShim);
      chevron.alpha = 0.72 + 0.28 * Math.sin(this.elapsedSeconds * 6 - i * 0.8);
    }

    // 3. Pulsing START / FINISH gantry beacons
    for (const b of this.gantryBeacons) {
      const pulse = 0.45 + 0.55 * Math.sin(this.elapsedSeconds * 4.8 - b.phase);
      b.lamp.alpha = pulse;
      const s = 0.9 + pulse * 0.25;
      b.lamp.scale.set(s, s);
    }

    // 4. Checkpoint beacons & pass-through celebration pop
    for (const cp of this.checkpoints) {
      if (!cp.passed && bikeX >= cp.x) {
        cp.passed = true;
        cp.popElapsed = 0.0001;
        cp.beacon.tint = DISPLAY.palette.amber;
      }
      if (cp.popElapsed > 0) {
        cp.popElapsed += dtSeconds;
        const duration = 0.36;
        if (cp.popElapsed >= duration) {
          cp.popElapsed = 0;
          cp.signGroup.scale.set(1, 1);
        } else {
          const eased = easeOutBack(cp.popElapsed / duration);
          const s = 1.38 + (1 - 1.38) * eased;
          cp.signGroup.scale.set(s, s);
        }
      }
      const idlePulse = 0.65 + 0.35 * Math.sin(this.elapsedSeconds * 4 + cp.x * 0.05);
      cp.beacon.alpha = cp.passed ? 1 : idlePulse;
    }

    // 5. Trackside sponsor board proximity neon shimmer
    for (const board of this.sponsorBoards) {
      const dist = Math.abs(bikeX - board.x);
      const proximity = Math.max(0, 1 - dist / 14);
      const idle = 0.32 + 0.18 * Math.sin(this.elapsedSeconds * 3.2 + board.x * 0.1);
      board.glowStrip.alpha = Math.min(1, idle + proximity * 0.65);
    }

    // 6. Chasing neon-blue flow dashes inside vertical loop ramps
    const loopPulseRate = 5.5 + speedFactor * 4.5;
    for (const pulse of this.loopPulses) {
      const wave = 0.5 + 0.5 * Math.sin(this.elapsedSeconds * loopPulseRate - pulse.phase);
      pulse.graphics.alpha = 0.22 + wave * 0.78;
      const sx = 0.85 + wave * 0.45;
      pulse.graphics.scale.set(sx, 1);
    }

    // 7. Pulsing neon-blue takeoff lip beacons on big-air launch ramps
    for (const beacon of this.launchBeacons) {
      const wave = 0.55 + 0.45 * Math.sin(this.elapsedSeconds * 5.2 - beacon.phase);
      beacon.graphics.alpha = wave;
    }
  }

  private buildRoadGeometry(): void {
    const points = this.track.points;
    const first = points[0];
    const last = points[points.length - 1];

    // Deep solid road body under the surface
    this.roadFill.moveTo(first.x, first.y - ROAD_DEPTH_METERS);
    for (const pt of points) {
      this.roadFill.lineTo(pt.x, pt.y);
    }
    this.roadFill.lineTo(last.x, last.y - ROAD_DEPTH_METERS).closePath().fill(DISPLAY.palette.roadBody);

    // Subtle upper asphalt shoulder band
    this.roadFill.moveTo(first.x, first.y - 1.45);
    for (const pt of points) {
      this.roadFill.lineTo(pt.x, pt.y);
    }
    for (let i = points.length - 1; i >= 0; i -= 1) {
      this.roadFill.lineTo(points[i].x, points[i].y - 1.45);
    }
    this.roadFill.closePath().fill(DISPLAY.palette.midNavy);

    // Diagonal structural support ribs underneath the road
    for (let x = first.x; x <= last.x; x += 6) {
      const topY = courseHeightAt(x, points);
      this.roadRibs.moveTo(x, topY - 1.45).lineTo(x - 2.6, topY - ROAD_DEPTH_METERS);
    }
    this.roadRibs.stroke({ color: DISPLAY.palette.roadRib, width: 0.12, alpha: 0.6 });

    // Glowing neon blue road edge (layered additive outer halo + crisp bright core)
    this.roadEdgeGlow.moveTo(first.x, first.y - 0.06);
    for (const pt of points.slice(1)) {
      this.roadEdgeGlow.lineTo(pt.x, pt.y - 0.06);
    }
    this.roadEdgeGlow.stroke({
      color: DISPLAY.palette.blue,
      width: 0.44,
      alpha: 0.32,
      cap: 'round',
      join: 'round',
    });
    this.roadEdgeGlow.blendMode = 'add';

    this.roadEdgeCore.moveTo(first.x, first.y - 0.03);
    for (const pt of points.slice(1)) {
      this.roadEdgeCore.lineTo(pt.x, pt.y - 0.03);
    }
    this.roadEdgeCore.stroke({
      color: DISPLAY.palette.blue,
      width: 0.16,
      cap: 'round',
      join: 'round',
    });

    this.roadEdgeCore.moveTo(first.x, first.y + 0.01);
    for (const pt of points.slice(1)) {
      this.roadEdgeCore.lineTo(pt.x, pt.y + 0.01);
    }
    this.roadEdgeCore.stroke({
      color: DISPLAY.palette.white,
      width: 0.045,
      alpha: 0.92,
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
    const bandThickness = 1.18;
    const outerR = innerR + bandThickness;

    const group = new Container();

    // 1. Sturdy angled neon-navy A-frame ground pylons supporting the loop ring
    const pylons = new Graphics();
    const supportAngles = [-Math.PI * 0.32, Math.PI * 0.32];
    for (const side of [-1, 1]) {
      const topX = loop.centerX + side * (outerR * 0.86);
      const topY = centerY - outerR * 0.32;
      const footX = loop.centerX + side * (outerR * 1.18);
      const footInnerX = loop.centerX + side * (outerR * 0.72);
      pylons
        .moveTo(topX, topY)
        .lineTo(footX, baseY - 0.1)
        .lineTo(footInnerX, baseY - 0.1)
        .closePath()
        .fill({ color: DISPLAY.palette.roadBody, alpha: 0.94 })
        .stroke({ color: DISPLAY.palette.roadRib, width: 0.12 });
      pylons
        .moveTo(topX, topY)
        .lineTo(footX, baseY - 0.05)
        .stroke({ color: DISPLAY.palette.blue, width: 0.09, alpha: 0.55 });
    }
    for (const angle of supportAngles) {
      const braceTopX = loop.centerX + Math.sin(angle) * outerR;
      const braceTopY = centerY - Math.cos(angle) * outerR;
      pylons
        .moveTo(braceTopX, braceTopY)
        .lineTo(braceTopX, baseY)
        .stroke({ color: DISPLAY.palette.midNavy, width: 0.18 });
    }
    group.addChild(pylons);

    // 2. Dark navy structural ring body (annulus between outerR and innerR)
    const ringBody = new Graphics();
    const ringMidR = (innerR + outerR) * 0.5;
    ringBody.circle(loop.centerX, centerY, ringMidR).stroke({
      color: DISPLAY.palette.roadBody,
      width: bandThickness,
      alpha: 0.92,
    });
    // Subtle mid-navy inner structural shoulder
    const shoulderWidth = 0.52;
    ringBody.circle(loop.centerX, centerY, innerR + shoulderWidth * 0.5).stroke({
      color: DISPLAY.palette.midNavy,
      width: shoulderWidth,
      alpha: 0.84,
    });
    group.addChild(ringBody);

    // 3. Radial structural ribs + diagonal neon-blue bracing inside the ring
    const ribs = new Graphics();
    const ribCount = 24;
    for (let i = 0; i < ribCount; i += 1) {
      const phi = (i / ribCount) * Math.PI * 2;
      const nextPhi = ((i + 1) / ribCount) * Math.PI * 2;
      const ix = loop.centerX + Math.sin(phi) * innerR;
      const iy = centerY - Math.cos(phi) * innerR;
      const ox = loop.centerX + Math.sin(phi) * outerR;
      const oy = centerY - Math.cos(phi) * outerR;
      const nox = loop.centerX + Math.sin(nextPhi) * outerR;
      const noy = centerY - Math.cos(nextPhi) * outerR;
      ribs.moveTo(ix, iy).lineTo(ox, oy);
      ribs.moveTo(ix, iy).lineTo(nox, noy);
    }
    ribs.stroke({ color: DISPLAY.palette.roadRib, width: 0.08, alpha: 0.85 });
    group.addChild(ribs);

    // 4. Outer neon-blue rim & triple-layered additive inner riding surface glow
    const outerRim = new Graphics();
    outerRim.circle(loop.centerX, centerY, outerR).stroke({
      color: DISPLAY.palette.blue,
      width: 0.11,
      alpha: 0.6,
    });
    group.addChild(outerRim);

    const innerGlow = new Graphics();
    innerGlow.circle(loop.centerX, centerY, innerR + 0.04).stroke({
      color: DISPLAY.palette.blue,
      width: 0.48,
      alpha: 0.34,
    });
    innerGlow.blendMode = 'add';
    group.addChild(innerGlow);

    const innerCore = new Graphics();
    innerCore.circle(loop.centerX, centerY, innerR + 0.02).stroke({
      color: DISPLAY.palette.blue,
      width: 0.16,
      alpha: 0.96,
    });
    innerCore.circle(loop.centerX, centerY, innerR).stroke({
      color: DISPLAY.palette.white,
      width: 0.05,
      alpha: 0.92,
    });
    group.addChild(innerCore);

    // 5. Chasing neon-blue directional speed dashes flowing counter-clockwise around the loop
    const pulseCount = 16;
    const pulseR = innerR + 0.36;
    for (let i = 0; i < pulseCount; i += 1) {
      const phi = (i / pulseCount) * Math.PI * 2;
      const px = loop.centerX + Math.sin(phi) * pulseR;
      const py = centerY - Math.cos(phi) * pulseR;
      const dash = new Graphics()
        .roundRect(-0.48, -0.055, 0.96, 0.11, 0.05)
        .fill(i % 2 === 0 ? DISPLAY.palette.blue : 0x56d4ff);
      dash.position.set(px, py);
      dash.rotation = phi;
      dash.blendMode = 'add';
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
    const samples = 10;
    const step = (ramp.lipX - ramp.startX) / samples;

    // Luminous blue structural truss ribs directly under the launch deck
    for (let i = 1; i <= samples; i += 1) {
      const x = ramp.startX + i * step;
      const topY = courseHeightAt(x, points);
      const baseY = courseHeightAt(ramp.startX, points);
      const trussBottomY = Math.min(topY - 1.2, baseY - 0.8);
      this.launchAccents
        .moveTo(x, topY - 0.15)
        .lineTo(x, trussBottomY)
        .stroke({ color: DISPLAY.palette.blue, width: 0.09, alpha: 0.34 });
      if (i > 1) {
        const prevX = ramp.startX + (i - 1) * step;
        this.launchAccents
          .moveTo(prevX, trussBottomY)
          .lineTo(x, topY - 0.25)
          .stroke({ color: 0x56d4ff, width: 0.06, alpha: 0.22 });
      }
    }

    // Glowing ice-blue additive highlight running up the curved takeoff surface
    const lipGlow = new Graphics();
    const firstY = courseHeightAt(ramp.startX, points);
    lipGlow.moveTo(ramp.startX, firstY + 0.04);
    for (let i = 1; i <= samples; i += 1) {
      const x = ramp.startX + i * step;
      lipGlow.lineTo(x, courseHeightAt(x, points) + 0.04);
    }
    lipGlow.stroke({
      color: 0x56d4ff,
      width: 0.28,
      alpha: 0.55,
      cap: 'round',
      join: 'round',
    });
    lipGlow.blendMode = 'add';

    // Crisp neon takeoff lip beacon right at the crest
    const lipY = courseHeightAt(ramp.lipX, points);
    const lipSlope = courseSlopeAt(ramp.lipX - 0.5, points);
    const beacon = new Graphics()
      .roundRect(-1.1, -0.1, 1.35, 0.2, 0.08)
      .fill(0x56d4ff)
      .circle(0.18, 0, 0.18)
      .fill(DISPLAY.palette.white);
    beacon.position.set(ramp.lipX, lipY + 0.02);
    beacon.rotation = lipSlope;
    beacon.blendMode = 'add';

    this.loopsContainer.addChild(lipGlow, beacon);
    this.launchBeacons.push({ graphics: beacon, phase: index * 1.1 });
  }

  private buildSpeedStreaks(): void {
    const points = this.track.points;
    const startX = points[0].x + 4;
    const endX = points[points.length - 1].x - 4;
    let index = 0;

    for (let x = startX; x <= endX; x += STREAK_SPACING_METERS) {
      const y = courseHeightAt(x, points) - 0.62;
      const slope = courseSlopeAt(x, points);
      const baseLength = 1.8;
      const isRunoff = x > this.track.finishX;
      const g = new Graphics()
        .roundRect(-baseLength / 2, -0.05, baseLength, 0.1, 0.05)
        .fill(isRunoff ? DISPLAY.palette.amber : DISPLAY.palette.blue);
      g.position.set(x, y);
      g.rotation = slope;
      g.blendMode = 'add';
      this.streaksContainer.addChild(g);
      this.streaks.push({ graphics: g, baseLength, phase: index * 0.65 });
      index += 1;
    }
  }

  private buildRampChevrons(assets: GameAssets): void {
    const points = this.track.points;
    for (const x of this.track.rampChevrons) {
      const y = courseHeightAt(x, points) + 0.55;
      const slope = courseSlopeAt(x, points);
      const chevron = assets.createAnimatedWorldSprite('rampChevronAnim');
      chevron.position.set(x, y);
      chevron.rotation = slope;
      chevron.blendMode = 'add';
      this.chevronsContainer.addChild(chevron);
      this.chevrons.push(chevron);
    }
  }

  private buildTracksideProps(): void {
    // Start gate
    this.addGantry(this.track.startX, 'START', DISPLAY.palette.blue);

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
      .roundRect(-0.3, 0, 0.6, 3.2, 0.08)
      .fill(DISPLAY.palette.nightNavy)
      .stroke({ color: DISPLAY.palette.amber, width: 0.08 });
    for (let i = 0; i < 4; i += 1) {
      barrier.rect(-0.24, 0.3 + i * 0.72, 0.48, 0.32).fill(DISPLAY.palette.amber);
    }
    this.propsContainer.addChild(barrier);
  }

  private addGantry(x: number, label: string, accent: number): void {
    const y = courseHeightAt(x, this.track.points);
    const gantry = new Graphics();
    gantry.position.set(x, y);

    // Twin vertical trusses & overhead arch
    gantry.rect(-0.22, 0, 0.22, 5.4).fill(DISPLAY.palette.midNavy).stroke({ color: accent, width: 0.05 });
    gantry.rect(-0.35, 4.7, 2.4, 0.72).fill(DISPLAY.palette.nightNavy).stroke({ color: accent, width: 0.07 });
    gantry.rect(-0.35, 4.58, 2.4, 0.09).fill(accent);

    const text = new Text({
      text: label,
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: 'Impact, "Arial Black", sans-serif',
        fontSize: 36,
        fontWeight: 'bold',
        letterSpacing: 3,
      },
    });
    text.anchor.set(0.5);
    // Flip Y scale so text is upright inside the Y-flipped worldLayer
    text.scale.set(0.013, -0.013);
    text.position.set(0.85, 5.06);

    this.propsContainer.addChild(gantry, text);
    text.position.set(x + 0.85, y + 5.06);

    // Animated sequential racing beacon lamps under the overhead arch
    for (let i = 0; i < 3; i += 1) {
      const lamp = new Graphics().circle(0, 0, 0.12).fill(accent);
      lamp.position.set(x + 0.25 + i * 0.6, y + 4.42);
      lamp.blendMode = 'add';
      this.propsContainer.addChild(lamp);
      this.gantryBeacons.push({ lamp, phase: i * 1.1 });
    }
  }

  private addCheckpointMarker(x: number, label: string): void {
    const y = courseHeightAt(x, this.track.points);
    const post = new Graphics();
    post.position.set(x, y);
    post.rect(-0.07, 0, 0.14, 2.8).fill(DISPLAY.palette.midNavy);

    const signGroup = new Container();
    signGroup.position.set(x, y + 2.68);
    const signBg = new Graphics()
      .roundRect(-0.62, -0.28, 1.24, 0.56, 0.1)
      .fill(DISPLAY.palette.nightNavy)
      .stroke({ color: DISPLAY.palette.blue, width: 0.06 });

    const text = new Text({
      text: label,
      style: {
        fill: DISPLAY.palette.blue,
        fontFamily: '"Courier New", monospace',
        fontSize: 28,
        fontWeight: 'bold',
      },
    });
    text.anchor.set(0.5);
    text.scale.set(0.013, -0.013);

    const beacon = new Graphics().circle(0, 0, 0.13).fill(DISPLAY.palette.white);
    beacon.tint = DISPLAY.palette.blue;
    beacon.position.set(0, 0.44);
    beacon.blendMode = 'add';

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
    // Support legs
    board.rect(-2.0, -0.1, 0.14, 0.65).fill(DISPLAY.palette.nearRidge);
    board.rect(1.86, -0.1, 0.14, 0.65).fill(DISPLAY.palette.nearRidge);
    // Main panel
    board.roundRect(-2.4, 0.45, 4.8, 1.22, 0.1).fill({ color: DISPLAY.palette.nightNavy, alpha: 0.92 }).stroke({ color: accent, width: 0.06 });
    board.rect(-2.4, 0.45, 0.18, 1.22).fill(accent);

    // Animated proximity neon top strip
    const glowStrip = new Graphics().roundRect(-2.2, 1.58, 4.5, 0.08, 0.04).fill(accent);
    glowStrip.blendMode = 'add';
    glowStrip.alpha = 0.4;

    const title = new Text({
      text: name,
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: 'Impact, "Arial Black", sans-serif',
        fontSize: 38,
        letterSpacing: 2,
      },
    });
    title.anchor.set(0.5);
    title.scale.set(0.0135, -0.0135);
    title.position.set(0.1, 1.22);

    const sub = new Text({
      text: tagline,
      style: {
        fill: accent,
        fontFamily: '"Courier New", monospace',
        fontSize: 20,
        fontWeight: 'bold',
        letterSpacing: 2,
      },
    });
    sub.anchor.set(0.5);
    sub.scale.set(0.012, -0.012);
    sub.position.set(0.1, 0.78);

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
    // Twin steel stadium truss towers anchored behind the road
    structure.rect(-legInset - 0.14, -4.5, 0.28, baseY + 4.7).fill(DISPLAY.palette.nearRidge);
    structure.rect(legInset - 0.14, -4.5, 0.28, baseY + 4.7).fill(DISPLAY.palette.nearRidge);
    // Cross-bracing struts
    structure
      .moveTo(-legInset, baseY * 0.35)
      .lineTo(legInset, baseY * 0.85)
      .moveTo(legInset, baseY * 0.35)
      .lineTo(-legInset, baseY * 0.85)
      .stroke({ color: DISPLAY.palette.midNavy, width: 0.08, alpha: 0.7 });

    // Main stadium billboard housing
    structure
      .roundRect(-halfW - 0.14, baseY - 0.14, w + 0.28, h + 0.28, 0.22)
      .fill({ color: bg, alpha: 0.94 })
      .stroke({ color: accent, width: 0.09, alpha: 0.88 });

    // Subtle top "SPONSOR" tab on the billboard frame
    structure
      .roundRect(-1.15, baseY + h + 0.06, 2.3, 0.42, 0.12)
      .fill({ color: DISPLAY.palette.nightNavy, alpha: 0.96 })
      .stroke({ color: accent, width: 0.05, alpha: 0.75 });

    const sponsorBadge = new Text({
      text: banner.tier === 'headline' ? 'HEADLINE SPONSOR' : 'OFFICIAL SPONSOR',
      style: {
        fill: accent,
        fontFamily: DISPLAY.fonts.mono,
        fontSize: 16,
        fontWeight: '700',
        letterSpacing: 1.8,
      },
    });
    sponsorBadge.anchor.set(0.5);
    sponsorBadge.scale.set(0.012, -0.012);
    sponsorBadge.position.set(0, baseY + h + 0.27);

    // Proximity neon top rail
    const glowStrip = new Graphics()
      .roundRect(-halfW + 0.1, baseY + h + 0.02, w - 0.2, 0.09, 0.04)
      .fill(accent);
    glowStrip.blendMode = 'add';
    glowStrip.alpha = 0.42;

    holder.addChild(structure, glowStrip, sponsorBadge);

    const texture = this.assets.getBannerTexture(banner.id);
    if (texture && texture.width > 0 && texture.height > 0) {
      const innerW = w - 0.16;
      const innerH = h - 0.16;
      const photo = new Sprite(texture);
      photo.anchor.set(0.5);
      // worldLayer has negative Y scale; negate sprite Y scale so the photo stays upright.
      photo.scale.set(innerW / texture.width, -(innerH / texture.height));
      photo.position.set(0, baseY + h * 0.5);
      photo.alpha = 0.94;
      holder.addChild(photo);
    } else {
      // Vector fallback when no .jpg/.png image is configured
      const nameText = new Text({
        text: banner.name,
        style: {
          fill: DISPLAY.palette.white,
          fontFamily: DISPLAY.fonts.display,
          fontSize: 56,
          fontWeight: '700',
          fontStyle: 'italic',
          letterSpacing: 3,
        },
      });
      nameText.anchor.set(0.5);
      nameText.scale.set(0.016, -0.016);
      nameText.position.set(0, baseY + h * 0.6);

      const tagText = new Text({
        text: banner.tagline,
        style: {
          fill: accent,
          fontFamily: DISPLAY.fonts.mono,
          fontSize: 22,
          fontWeight: '700',
          letterSpacing: 2.5,
        },
      });
      tagText.anchor.set(0.5);
      tagText.scale.set(0.014, -0.014);
      tagText.position.set(0, baseY + h * 0.28);

      holder.addChild(nameText, tagText);
    }

    this.bannersContainer.addChild(holder);
    this.sponsorBoards.push({ x, glowStrip });
  }
}
