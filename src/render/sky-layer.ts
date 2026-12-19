import { Container, FillGradient, Graphics, Sprite } from 'pixi.js';
import type { GameAssets } from '../assets/registry';
import { DISPLAY } from '../config';

interface StarNode {
  sprite: Sprite;
  baseX: number;
  baseY: number;
  baseScale: number;
  phase: number;
  speed: number;
}

const STAR_COUNT = 42;

export class SkyLayer extends Container {
  private readonly backdrop = new Graphics();
  private readonly horizonGlow = new Graphics();
  private readonly starsContainer = new Container();
  private readonly farLayer = new Graphics();
  private readonly midLayer = new Graphics();
  private readonly nearLayer = new Graphics();
  private readonly stars: StarNode[] = [];
  private skyGradient: FillGradient | null = null;
  private horizonGradient: FillGradient | null = null;
  private lastWidth = 0;
  private lastHeight = 0;
  private elapsedSeconds = 0;

  constructor(assets: GameAssets) {
    super();
    this.addChild(
      this.backdrop,
      this.horizonGlow,
      this.starsContainer,
      this.farLayer,
      this.midLayer,
      this.nearLayer,
    );
    this.initStars(assets);
    this.buildParallaxSilhouettes();
  }

  update(width: number, height: number, cameraX: number, dtSeconds: number): void {
    this.elapsedSeconds += dtSeconds;

    if (width !== this.lastWidth || height !== this.lastHeight) {
      this.lastWidth = width;
      this.lastHeight = height;
      this.rebuildBackdrop(width, height);
      this.layoutParallaxY(height);
    }

    for (const star of this.stars) {
      const parallaxX = ((star.baseX * width - cameraX * 2.5) % (width + 40) + (width + 40)) % (width + 40) - 20;
      star.sprite.position.set(parallaxX, star.baseY * height * 0.56);
      const twinkle = 0.55 + 0.45 * Math.sin(this.elapsedSeconds * star.speed + star.phase);
      star.sprite.alpha = 0.3 + twinkle * 0.65;
      const s = star.baseScale * (0.85 + twinkle * 0.3);
      star.sprite.scale.set(s, s);
    }

    const tileSpan = 1600;
    this.farLayer.x = -(((cameraX * 5) % tileSpan) + tileSpan) % tileSpan;
    this.midLayer.x = -(((cameraX * 12) % tileSpan) + tileSpan) % tileSpan;
    this.nearLayer.x = -(((cameraX * 22) % tileSpan) + tileSpan) % tileSpan;
  }

  destroyLayer(): void {
    this.skyGradient?.destroy();
    this.horizonGradient?.destroy();
    this.skyGradient = null;
    this.horizonGradient = null;
  }

  private initStars(assets: GameAssets): void {
    // Deterministic visual-only star field (no clouds anywhere per DESIGN.md).
    for (let i = 0; i < STAR_COUNT; i += 1) {
      const sprite = assets.createScreenSprite('starSparkle');
      sprite.blendMode = 'add';
      const baseX = fract(Math.sin(i * 127.1 + 311.7) * 43758.5453);
      const baseY = 0.05 + fract(Math.sin(i * 269.5 + 183.3) * 43758.5453) * 0.92;
      const baseScale = 0.14 + fract(Math.sin(i * 419.2 + 91.1) * 43758.5453) * 0.28;
      const phase = i * 1.37;
      const speed = 1.4 + (i % 5) * 0.55;
      this.starsContainer.addChild(sprite);
      this.stars.push({ sprite, baseX, baseY, baseScale, phase, speed });
    }
  }

  private rebuildBackdrop(width: number, height: number): void {
    this.skyGradient?.destroy();
    this.horizonGradient?.destroy();

    this.skyGradient = new FillGradient({
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: DISPLAY.palette.nightNavy },
        { offset: 0.62, color: DISPLAY.palette.deepSlate },
        { offset: 1, color: DISPLAY.palette.midNavy },
      ],
    });
    this.backdrop.clear();
    this.backdrop.rect(0, 0, width, height).fill(this.skyGradient);

    this.horizonGradient = new FillGradient({
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: 'rgba(0, 174, 239, 0)' },
        { offset: 0.5, color: 'rgba(0, 174, 239, 0.14)' },
        { offset: 1, color: 'rgba(0, 174, 239, 0)' },
      ],
    });
    this.horizonGlow.clear();
    this.horizonGlow.rect(0, height * 0.42, width, height * 0.36).fill(this.horizonGradient);
  }

  private buildParallaxSilhouettes(): void {
    const tileSpan = 1600;
    const repeats = 3;

    // Far layer: bold angular mountain/arena ridges
    this.farLayer.clear();
    this.farLayer.moveTo(0, 500);
    for (let rep = 0; rep < repeats; rep += 1) {
      const ox = rep * tileSpan;
      this.farLayer
        .lineTo(ox + 0, 120)
        .lineTo(ox + 180, 40)
        .lineTo(ox + 340, 110)
        .lineTo(ox + 560, 15)
        .lineTo(ox + 780, 95)
        .lineTo(ox + 980, 30)
        .lineTo(ox + 1220, 105)
        .lineTo(ox + 1420, 55)
        .lineTo(ox + 1600, 120);
    }
    this.farLayer.lineTo(tileSpan * repeats, 500).closePath().fill(DISPLAY.palette.farRidge);

    // Mid layer: stylized night-race arena arches & floodlight pylons
    this.midLayer.clear();
    this.midLayer.moveTo(0, 500);
    for (let rep = 0; rep < repeats; rep += 1) {
      const ox = rep * tileSpan;
      this.midLayer
        .lineTo(ox + 0, 150)
        .lineTo(ox + 120, 110)
        .lineTo(ox + 260, 110)
        .lineTo(ox + 320, 155)
        .lineTo(ox + 520, 145)
        .lineTo(ox + 600, 85)
        .lineTo(ox + 760, 85)
        .lineTo(ox + 840, 150)
        .lineTo(ox + 1080, 140)
        .lineTo(ox + 1160, 95)
        .lineTo(ox + 1320, 95)
        .lineTo(ox + 1400, 150)
        .lineTo(ox + 1600, 150);
    }
    this.midLayer.lineTo(tileSpan * repeats, 500).closePath().fill(DISPLAY.palette.midNavy);

    // Floodlight towers on mid layer
    for (let rep = 0; rep < repeats; rep += 1) {
      const ox = rep * tileSpan;
      for (const tx of [190, 680, 1240]) {
        this.midLayer.rect(ox + tx - 3, 28, 6, 90).fill(DISPLAY.palette.midNavy);
        this.midLayer.rect(ox + tx - 22, 22, 44, 10).fill(DISPLAY.palette.nearRidge);
        this.midLayer.rect(ox + tx - 18, 25, 36, 4).fill({ color: DISPLAY.palette.blue, alpha: 0.55 });
      }
    }

    // Near layer: crisp geometric trusses & trackside skyline
    this.nearLayer.clear();
    this.nearLayer.moveTo(0, 500);
    for (let rep = 0; rep < repeats; rep += 1) {
      const ox = rep * tileSpan;
      this.nearLayer
        .lineTo(ox + 0, 185)
        .lineTo(ox + 220, 160)
        .lineTo(ox + 440, 195)
        .lineTo(ox + 680, 150)
        .lineTo(ox + 920, 190)
        .lineTo(ox + 1180, 155)
        .lineTo(ox + 1400, 188)
        .lineTo(ox + 1600, 185);
    }
    this.nearLayer.lineTo(tileSpan * repeats, 500).closePath().fill({ color: DISPLAY.palette.nearRidge, alpha: 0.55 });
  }

  private layoutParallaxY(height: number): void {
    this.farLayer.y = height * 0.45;
    this.midLayer.y = height * 0.50;
    this.nearLayer.y = height * 0.56;
  }
}

function fract(value: number): number {
  return value - Math.floor(value);
}
