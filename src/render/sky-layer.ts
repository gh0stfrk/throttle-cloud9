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
  spinSpeed: number;
}

interface SearchlightNode {
  beam: Graphics;
  baseXFraction: number;
  phase: number;
  speed: number;
  amplitude: number;
}

const STAR_COUNT = 26;

export class SkyLayer extends Container {
  private readonly backdrop = new Graphics();
  private readonly horizonGlow = new Graphics();
  private readonly searchlightsContainer = new Container();
  private readonly starsContainer = new Container();
  private readonly shootingStar = new Graphics();
  private readonly farLayer = new Graphics();
  private readonly midLayer = new Graphics();
  private readonly nearLayer = new Graphics();
  private readonly stars: StarNode[] = [];
  private readonly searchlights: SearchlightNode[] = [];
  private skyGradient: FillGradient | null = null;
  private horizonGradient: FillGradient | null = null;
  private lastWidth = 0;
  private lastHeight = 0;
  private silhouetteRepeats = 0;
  private elapsedSeconds = 0;
  private shootingStarCooldown = 12;
  private shootingStarAge = -1;
  private shootingStarStartX = 0;
  private shootingStarStartY = 0;

  constructor(assets: GameAssets) {
    super();
    this.addChild(
      this.backdrop,
      this.horizonGlow,
      this.starsContainer,
      this.shootingStar,
      this.searchlightsContainer,
      this.farLayer,
      this.midLayer,
      this.nearLayer,
    );
    this.initStars(assets);
    this.initSearchlights();
    this.initShootingStar();
    this.buildParallaxSilhouettes(3);
  }

  update(width: number, height: number, cameraX: number, dtSeconds: number): void {
    this.elapsedSeconds += dtSeconds;
    const skyScale = Math.max(0.2, height / DISPLAY.hud.referenceHeight);
    const tileSpan = 1600;
    const scaledTileSpan = tileSpan * skyScale;

    if (width !== this.lastWidth || height !== this.lastHeight) {
      this.lastWidth = width;
      this.lastHeight = height;
      this.rebuildBackdrop(width, height);
      const neededRepeats = Math.max(3, Math.ceil(width / Math.max(1, scaledTileSpan)) + 2);
      if (neededRepeats !== this.silhouetteRepeats) {
        this.buildParallaxSilhouettes(neededRepeats);
      }
      this.farLayer.scale.set(skyScale, skyScale);
      this.midLayer.scale.set(skyScale, skyScale);
      this.nearLayer.scale.set(skyScale, skyScale);
      this.layoutParallaxY(height);
    }

    // Calm, steady atmospheric horizon glow
    this.horizonGlow.alpha = 0.85;

    // Whisper-soft distant atmospheric shafts
    for (const light of this.searchlights) {
      light.beam.position.set(width * light.baseXFraction, height * 0.64);
      light.beam.scale.set(skyScale, skyScale);
      light.beam.rotation = Math.sin(this.elapsedSeconds * light.speed + light.phase) * light.amplitude;
      light.beam.alpha = 0.65;
    }

    // Calm, pinpoint night stars (minimal gentle shimmer, no spinning)
    const wrapMargin = 40 * skyScale;
    const wrapSpan = width + wrapMargin;
    for (const star of this.stars) {
      const parallaxX = ((star.baseX * width - cameraX * 2.0 * skyScale) % wrapSpan + wrapSpan) % wrapSpan - wrapMargin * 0.5;
      star.sprite.position.set(parallaxX, star.baseY * height * 0.52);
      const twinkle = 0.5 + 0.5 * Math.sin(this.elapsedSeconds * star.speed + star.phase);
      star.sprite.alpha = 0.16 + twinkle * 0.34;
      const s = star.baseScale * skyScale;
      star.sprite.scale.set(s, s);
    }

    // Rare, understated shooting star streak
    this.updateShootingStar(width, height, skyScale, dtSeconds);

    this.farLayer.x = -(((cameraX * 4 * skyScale) % scaledTileSpan) + scaledTileSpan) % scaledTileSpan;
    this.midLayer.x = -(((cameraX * 10 * skyScale) % scaledTileSpan) + scaledTileSpan) % scaledTileSpan;
    this.nearLayer.x = -(((cameraX * 18 * skyScale) % scaledTileSpan) + scaledTileSpan) % scaledTileSpan;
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
      const baseX = fract(Math.sin(i * 127.1 + 311.7) * 43758.5453);
      const baseY = 0.06 + fract(Math.sin(i * 269.5 + 183.3) * 43758.5453) * 0.88;
      const baseScale = 0.09 + fract(Math.sin(i * 419.2 + 91.1) * 43758.5453) * 0.14;
      const phase = i * 1.37;
      const speed = 0.7 + (i % 5) * 0.25;
      const spinSpeed = 0;
      this.starsContainer.addChild(sprite);
      this.stars.push({ sprite, baseX, baseY, baseScale, phase, speed, spinSpeed });
    }
  }

  private initSearchlights(): void {
    const configs = [
      { baseXFraction: 0.22, phase: 0.4, speed: 0.16, amplitude: 0.22 },
      { baseXFraction: 0.78, phase: 3.1, speed: 0.14, amplitude: 0.2 },
    ];
    for (const cfg of configs) {
      const beam = new Graphics()
        .moveTo(-14, 0)
        .lineTo(-96, -740)
        .lineTo(96, -740)
        .lineTo(14, 0)
        .closePath()
        .fill({ color: DISPLAY.palette.blue, alpha: 0.025 });
      beam.blendMode = 'add';
      this.searchlightsContainer.addChild(beam);
      this.searchlights.push({ beam, ...cfg });
    }
  }

  private initShootingStar(): void {
    this.shootingStar
      .moveTo(0, 0)
      .lineTo(-82, -22)
      .stroke({ color: 0xd9f2ff, width: 1.4, alpha: 0.55, cap: 'round' })
      .circle(0, 0, 1.6)
      .fill(0x56d4ff);
    this.shootingStar.blendMode = 'add';
    this.shootingStar.visible = false;
  }

  private updateShootingStar(width: number, height: number, skyScale: number, dtSeconds: number): void {
    if (this.shootingStarAge < 0) {
      this.shootingStarCooldown -= dtSeconds;
      if (this.shootingStarCooldown <= 0) {
        this.shootingStarAge = 0;
        this.shootingStarStartX = width * (0.25 + Math.random() * 0.55);
        this.shootingStarStartY = height * (0.06 + Math.random() * 0.2);
        this.shootingStar.visible = true;
      }
      return;
    }

    this.shootingStarAge += dtSeconds;
    const duration = 0.7;
    if (this.shootingStarAge >= duration) {
      this.shootingStarAge = -1;
      this.shootingStar.visible = false;
      this.shootingStarCooldown = 14 + Math.random() * 10;
      return;
    }

    const t = this.shootingStarAge / duration;
    this.shootingStar.scale.set(skyScale, skyScale);
    this.shootingStar.position.set(
      this.shootingStarStartX + t * 240 * skyScale,
      this.shootingStarStartY + t * 64 * skyScale,
    );
    this.shootingStar.alpha = Math.sin(t * Math.PI) * 0.7;
  }

  private rebuildBackdrop(width: number, height: number): void {
    this.skyGradient?.destroy();
    this.horizonGradient?.destroy();

    this.skyGradient = new FillGradient({
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: 0x050d1a },
        { offset: 0.65, color: 0x08172b },
        { offset: 1, color: 0x0b203a },
      ],
    });
    this.backdrop.clear();
    this.backdrop.rect(0, 0, width, height).fill(this.skyGradient);

    this.horizonGradient = new FillGradient({
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      colorStops: [
        { offset: 0, color: 'rgba(0, 174, 239, 0)' },
        { offset: 0.55, color: 'rgba(0, 174, 239, 0.065)' },
        { offset: 1, color: 'rgba(0, 174, 239, 0)' },
      ],
    });
    this.horizonGlow.clear();
    this.horizonGlow.rect(0, height * 0.44, width, height * 0.34).fill(this.horizonGradient);
  }

  private buildParallaxSilhouettes(repeats: number): void {
    this.silhouetteRepeats = repeats;
    const tileSpan = 1600;

    // Far layer: calm, minimalist distant mountain horizon
    this.farLayer.clear();
    this.farLayer.moveTo(0, 500);
    for (let rep = 0; rep < repeats; rep += 1) {
      const ox = rep * tileSpan;
      this.farLayer
        .lineTo(ox + 0, 130)
        .lineTo(ox + 260, 72)
        .lineTo(ox + 540, 118)
        .lineTo(ox + 840, 58)
        .lineTo(ox + 1140, 112)
        .lineTo(ox + 1380, 82)
        .lineTo(ox + 1600, 130);
    }
    this.farLayer.lineTo(tileSpan * repeats, 500).closePath().fill({ color: 0x081a30, alpha: 0.9 });

    // Mid layer: clean low-contrast architectural ridge silhouette
    this.midLayer.clear();
    this.midLayer.moveTo(0, 500);
    for (let rep = 0; rep < repeats; rep += 1) {
      const ox = rep * tileSpan;
      this.midLayer
        .lineTo(ox + 0, 160)
        .lineTo(ox + 220, 132)
        .lineTo(ox + 440, 158)
        .lineTo(ox + 720, 118)
        .lineTo(ox + 980, 156)
        .lineTo(ox + 1280, 128)
        .lineTo(ox + 1600, 160);
    }
    this.midLayer.lineTo(tileSpan * repeats, 500).closePath().fill({ color: 0x0a1e38, alpha: 0.85 });

    // Near layer: subtle dark foreground skyline grounding the horizon
    this.nearLayer.clear();
    this.nearLayer.moveTo(0, 500);
    for (let rep = 0; rep < repeats; rep += 1) {
      const ox = rep * tileSpan;
      this.nearLayer
        .lineTo(ox + 0, 195)
        .lineTo(ox + 340, 178)
        .lineTo(ox + 700, 200)
        .lineTo(ox + 1080, 174)
        .lineTo(ox + 1420, 196)
        .lineTo(ox + 1600, 195);
    }
    this.nearLayer.lineTo(tileSpan * repeats, 500).closePath().fill({ color: 0x0c2240, alpha: 0.45 });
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
