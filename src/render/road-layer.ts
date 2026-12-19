import { Container, Graphics, Text } from 'pixi.js';
import { SPONSORS } from '../assets/manifest';
import { DISPLAY } from '../config';
import { COURSE_POINTS, courseHeightAt, courseSlopeAt } from '../sim/course';

const ROAD_DEPTH_METERS = 24;
const STREAK_SPACING_METERS = 8;

interface RoadStreak {
  graphics: Graphics;
  baseLength: number;
}

export class RoadLayer extends Container {
  private readonly propsContainer = new Container();
  private readonly roadFill = new Graphics();
  private readonly roadRibs = new Graphics();
  private readonly roadEdgeGlow = new Graphics();
  private readonly roadEdgeCore = new Graphics();
  private readonly streaksContainer = new Container();
  private readonly streaks: RoadStreak[] = [];

  constructor() {
    super();
    this.addChild(
      this.propsContainer,
      this.roadFill,
      this.roadRibs,
      this.streaksContainer,
      this.roadEdgeGlow,
      this.roadEdgeCore,
    );
    this.buildRoadGeometry();
    this.buildSpeedStreaks();
    this.buildTracksideProps();
  }

  updateSpeedStreaks(speedMetersPerSecond: number): void {
    const speedFactor = Math.min(1, speedMetersPerSecond / 38);
    const stretch = 0.65 + speedFactor * 1.95;
    const alpha = 0.28 + speedFactor * 0.62;
    for (const streak of this.streaks) {
      streak.graphics.scale.x = stretch;
      streak.graphics.alpha = alpha;
    }
  }

  private buildRoadGeometry(): void {
    const first = COURSE_POINTS[0];
    const last = COURSE_POINTS[COURSE_POINTS.length - 1];

    // Deep solid road body under the surface
    this.roadFill.moveTo(first.x, first.y - ROAD_DEPTH_METERS);
    for (const pt of COURSE_POINTS) {
      this.roadFill.lineTo(pt.x, pt.y);
    }
    this.roadFill.lineTo(last.x, last.y - ROAD_DEPTH_METERS).closePath().fill(DISPLAY.palette.roadBody);

    // Subtle upper asphalt shoulder band
    this.roadFill.moveTo(first.x, first.y - 1.45);
    for (const pt of COURSE_POINTS) {
      this.roadFill.lineTo(pt.x, pt.y);
    }
    for (let i = COURSE_POINTS.length - 1; i >= 0; i -= 1) {
      this.roadFill.lineTo(COURSE_POINTS[i].x, COURSE_POINTS[i].y - 1.45);
    }
    this.roadFill.closePath().fill(DISPLAY.palette.midNavy);

    // Diagonal structural support ribs underneath the road
    for (let x = first.x; x <= last.x; x += 6) {
      const topY = courseHeightAt(x);
      this.roadRibs.moveTo(x, topY - 1.45).lineTo(x - 2.6, topY - ROAD_DEPTH_METERS);
    }
    this.roadRibs.stroke({ color: DISPLAY.palette.roadRib, width: 0.12, alpha: 0.6 });

    // Glowing neon blue road edge (layered additive outer halo + crisp bright core)
    this.roadEdgeGlow.moveTo(first.x, first.y - 0.06);
    for (const pt of COURSE_POINTS.slice(1)) {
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
    for (const pt of COURSE_POINTS.slice(1)) {
      this.roadEdgeCore.lineTo(pt.x, pt.y - 0.03);
    }
    this.roadEdgeCore.stroke({
      color: DISPLAY.palette.blue,
      width: 0.16,
      cap: 'round',
      join: 'round',
    });

    this.roadEdgeCore.moveTo(first.x, first.y + 0.01);
    for (const pt of COURSE_POINTS.slice(1)) {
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
    const startX = COURSE_POINTS[0].x + 4;
    const endX = COURSE_POINTS[COURSE_POINTS.length - 1].x - 4;

    for (let x = startX; x <= endX; x += STREAK_SPACING_METERS) {
      const y = courseHeightAt(x) - 0.62;
      const slope = courseSlopeAt(x);
      const baseLength = 1.8;
      const g = new Graphics()
        .roundRect(-baseLength / 2, -0.05, baseLength, 0.1, 0.05)
        .fill(DISPLAY.palette.blue);
      g.position.set(x, y);
      g.rotation = slope;
      g.blendMode = 'add';
      this.streaksContainer.addChild(g);
      this.streaks.push({ graphics: g, baseLength });
    }
  }

  private buildTracksideProps(): void {
    // Start gate at x = 6
    this.addGantry(6, 'START', DISPLAY.palette.blue);

    // Finish gate near course end
    this.addGantry(435, 'FINISH', DISPLAY.palette.amber);

    // 100 m checkpoint markers
    for (const x of [100, 200, 300, 400]) {
      this.addCheckpointMarker(x, `${x}M`);
    }

    // Trackside placeholder sponsor boards from sponsors.json
    const boardPositions = [18, 96, 162, 260, 330, 412];
    boardPositions.forEach((x, idx) => {
      const sponsor = SPONSORS[idx % SPONSORS.length];
      this.addSponsorBoard(x, sponsor.name, sponsor.tagline, sponsor.accent);
    });
  }

  private addGantry(x: number, label: string, accent: number): void {
    const y = courseHeightAt(x);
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
  }

  private addCheckpointMarker(x: number, label: string): void {
    const y = courseHeightAt(x);
    const post = new Graphics();
    post.position.set(x, y);
    post.rect(-0.07, 0, 0.14, 2.8).fill(DISPLAY.palette.midNavy);
    post.roundRect(-0.62, 2.4, 1.24, 0.56, 0.1).fill(DISPLAY.palette.nightNavy).stroke({ color: DISPLAY.palette.blue, width: 0.06 });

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
    text.position.set(x, y + 2.68);

    this.propsContainer.addChild(post, text);
  }

  private addSponsorBoard(x: number, name: string, tagline: string, accentHex: string): void {
    const y = courseHeightAt(x);
    const slope = courseSlopeAt(x);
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

    holder.addChild(board, title, sub);
    this.propsContainer.addChild(holder);
  }
}
