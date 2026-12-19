import { AnimatedSprite, Container, Graphics, Text, type Ticker } from 'pixi.js';
import { SPONSORS } from '../assets/manifest';
import type { GameAssets } from '../assets/registry';
import { DISPLAY } from '../config';
import { courseHeightAt, courseSlopeAt, TRACKS, type TrackDefinition } from '../sim/course';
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

export class RoadLayer extends Container {
  private readonly assets: GameAssets;
  private track: TrackDefinition;
  private readonly propsContainer = new Container();
  private readonly roadFill = new Graphics();
  private readonly roadRibs = new Graphics();
  private readonly roadEdgeGlow = new Graphics();
  private readonly roadEdgeCore = new Graphics();
  private readonly streaksContainer = new Container();
  private readonly chevronsContainer = new Container();
  private readonly streaks: RoadStreak[] = [];
  private readonly chevrons: AnimatedSprite[] = [];
  private readonly gantryBeacons: GantryBeacon[] = [];
  private readonly checkpoints: CheckpointNode[] = [];
  private readonly sponsorBoards: SponsorBoardNode[] = [];
  private elapsedSeconds = 0;

  constructor(assets: GameAssets, track: TrackDefinition = TRACKS[0]) {
    super();
    this.assets = assets;
    this.track = track;
    this.addChild(
      this.propsContainer,
      this.roadFill,
      this.roadRibs,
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
    this.roadEdgeGlow.clear();
    this.roadEdgeCore.clear();

    for (const child of this.propsContainer.removeChildren()) child.destroy({ children: true });
    for (const child of this.streaksContainer.removeChildren()) child.destroy({ children: true });
    for (const child of this.chevronsContainer.removeChildren()) child.destroy({ children: true });

    this.streaks.length = 0;
    this.chevrons.length = 0;
    this.gantryBeacons.length = 0;
    this.checkpoints.length = 0;
    this.sponsorBoards.length = 0;

    this.buildRoadGeometry();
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
}
