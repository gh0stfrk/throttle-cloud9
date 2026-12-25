import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { CELEBRATION, DISPLAY } from '../config';
import {
  confettiLaunchVelocity,
  createFireworkSchedule,
  stepParticle,
  type FireworkPlan,
  type RandomFn,
} from './celebration';

/** Theme colours plus a couple of party accents. */
const PALETTE = [
  DISPLAY.palette.blue,
  DISPLAY.palette.amber,
  DISPLAY.palette.white,
  DISPLAY.palette.pink,
  0x56d4ff,
  0xb6ff3b,
] as const;

// Shared geometry: every piece reuses one of these, only tint/transform differ.
const CONFETTI_SHAPE = new GraphicsContext().rect(-0.5, -0.3, 1, 0.6).fill(0xffffff);
// Round shapes are drawn large and scaled down by 1/SHAPE_RADIUS, so they stay smooth
// circles at any size (a radius-1 circle scaled up shows its few polygon edges).
const SHAPE_RADIUS = 32;
const SPARK_SHAPE = new GraphicsContext().circle(0, 0, SHAPE_RADIUS).fill(0xffffff);
const FLASH_SHAPE = new GraphicsContext()
  .circle(0, 0, SHAPE_RADIUS).fill({ color: 0xffffff, alpha: 0.12 })
  .circle(0, 0, SHAPE_RADIUS * 0.55).fill({ color: 0xffffff, alpha: 0.22 })
  .circle(0, 0, SHAPE_RADIUS * 0.25).fill({ color: 0xffffff, alpha: 0.45 });

interface Confetti {
  g: Graphics;
  x: number; y: number; vx: number; vy: number;
  rot: number; spin: number; flip: number; flipSpeed: number; size: number;
}

interface Rocket {
  g: Graphics;
  x: number; y: number; vx: number; vy: number;
  burstY: number; color: number; trailTimer: number;
}

interface Spark {
  g: Graphics;
  x: number; y: number; vx: number; vy: number;
  age: number; life: number; size: number; gravity: number; drag: number;
}

interface Crackle {
  g: Graphics;
  delay: number; age: number; life: number; size: number;
}

/**
 * Finish-line party drawn in screen space above the game: confetti cannons from both
 * bottom corners and fireworks with firecracker crackle. Visual only; driven by real
 * frame time and Math.random, never by or into the simulation.
 */
export class CelebrationLayer extends Container {
  /** Called when a firework bursts: pan is -1 (left) .. 1 (right), for the pop sound. */
  onBurst: ((pan: number) => void) | null = null;

  private readonly confetti: Confetti[] = [];
  private readonly rockets: Rocket[] = [];
  private readonly sparks: Spark[] = [];
  private readonly crackles: Crackle[] = [];
  private pending: FireworkPlan[] = [];
  private elapsed = 0;
  private viewW = 1280;
  private viewH = 720;
  private scaleRef = 1;
  private reduced = false;
  private readonly rand: RandomFn = Math.random;

  constructor() {
    super();
    this.eventMode = 'none';
  }

  get isActive(): boolean {
    return this.confetti.length + this.rockets.length + this.sparks.length + this.crackles.length + this.pending.length > 0;
  }

  start(width: number, height: number, reducedMotion: boolean): void {
    this.clear();
    this.resize(width, height);
    this.reduced = reducedMotion;
    this.elapsed = 0;

    const count = reducedMotion ? CELEBRATION.reducedConfettiCount : CELEBRATION.confettiCount;
    for (let i = 0; i < count; i += 1) this.spawnConfetti(i % 2 === 0, i / count);

    const rockets = reducedMotion ? CELEBRATION.reducedFireworkCount : CELEBRATION.fireworkCount;
    // First rocket goes up just after the confetti pops.
    this.pending = createFireworkSchedule(rockets, CELEBRATION.fireworkSpanSeconds, PALETTE.length, this.rand)
      .map((plan) => ({ ...plan, launchAt: plan.launchAt + 0.15 }));
  }

  clear(): void {
    for (const list of [this.confetti, this.rockets, this.sparks, this.crackles] as { g: Graphics }[][]) {
      for (const item of list) item.g.destroy();
      list.length = 0;
    }
    this.pending = [];
  }

  update(width: number, height: number, dtSeconds: number): void {
    if (!this.isActive) return;
    this.resize(width, height);
    const dt = Math.min(0.05, Math.max(0, dtSeconds));
    this.elapsed += dt;

    while (this.pending.length > 0 && this.pending[0].launchAt <= this.elapsed) {
      this.launchRocket(this.pending.shift()!);
    }
    this.updateConfetti(dt);
    this.updateRockets(dt);
    this.updateSparks(dt);
    this.updateCrackles(dt);
  }

  private resize(width: number, height: number): void {
    this.viewW = width;
    this.viewH = height;
    const hud = DISPLAY.hud;
    this.scaleRef = Math.max(hud.minScale, Math.min(hud.maxScale, Math.min(width / hud.referenceWidth, height / hud.referenceHeight)));
  }

  private pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.rand() * items.length) % items.length];
  }

  // ── Confetti ──────────────────────────────────────────

  private spawnConfetti(fromLeft: boolean, order: number): void {
    const s = this.scaleRef;
    const speed = (CELEBRATION.confettiSpeedMin + this.rand() * (CELEBRATION.confettiSpeedMax - CELEBRATION.confettiSpeedMin)) * s;
    const v = confettiLaunchVelocity(fromLeft, speed, this.rand);
    const g = new Graphics(CONFETTI_SHAPE);
    g.tint = this.pick(PALETTE);
    this.addChild(g);
    this.confetti.push({
      g,
      x: (fromLeft ? 0.03 : 0.97) * this.viewW,
      // Stagger slightly so the cannon reads as a stream, not one frame.
      y: this.viewH + 10 * s + order * 40 * s,
      vx: v.vx,
      vy: v.vy,
      rot: this.rand() * Math.PI * 2,
      spin: (this.rand() - 0.5) * 14,
      flip: this.rand() * Math.PI * 2,
      flipSpeed: 6 + this.rand() * 8,
      size: (10 + this.rand() * 9) * s,
    });
  }

  private updateConfetti(dt: number): void {
    const s = this.scaleRef;
    for (let i = this.confetti.length - 1; i >= 0; i -= 1) {
      const c = this.confetti[i];
      // Strong drag once falling gives the fluttering paper float.
      const falling = c.vy > 0;
      stepParticle(c, dt, CELEBRATION.confettiGravity * s * (falling ? 0.35 : 1), falling ? 2.6 : 0.6);
      c.x += Math.sin(c.flip * 0.7) * 30 * s * dt;
      c.rot += c.spin * dt;
      c.flip += c.flipSpeed * dt;
      c.g.position.set(c.x, c.y);
      c.g.rotation = c.rot;
      c.g.scale.set(c.size, c.size * Math.cos(c.flip));
      if (c.y > this.viewH + 40 * s && c.vy > 0) {
        c.g.destroy();
        this.confetti.splice(i, 1);
      }
    }
  }

  // ── Fireworks ─────────────────────────────────────────

  private launchRocket(plan: FireworkPlan): void {
    const s = this.scaleRef;
    const g = new Graphics(SPARK_SHAPE);
    g.blendMode = 'add';
    g.tint = 0xfff1c9;
    g.scale.set((3.2 * s) / SHAPE_RADIUS);
    this.addChild(g);
    const startY = this.viewH + 10 * s;
    const burstY = plan.burstYFraction * this.viewH;
    // Launch speed that just reaches the burst height under the rocket's gravity.
    const gravity = 520 * s;
    const rise = startY - burstY;
    this.rockets.push({
      g,
      x: plan.xFraction * this.viewW,
      y: startY,
      vx: (this.rand() - 0.5) * 60 * s,
      vy: -Math.sqrt(2 * gravity * rise) * 1.04,
      burstY,
      color: PALETTE[plan.colorIndex],
      trailTimer: 0,
    });
  }

  private updateRockets(dt: number): void {
    const s = this.scaleRef;
    for (let i = this.rockets.length - 1; i >= 0; i -= 1) {
      const r = this.rockets[i];
      stepParticle(r, dt, 520 * s, 0);
      r.g.position.set(r.x, r.y);
      r.trailTimer -= dt;
      if (r.trailTimer <= 0) {
        r.trailTimer = 0.016;
        this.addSpark(r.x, r.y, (this.rand() - 0.5) * 40 * s, 40 * s, 0xffc46b, 0.35, 1.6 * s, 120 * s, 2);
      }
      if (r.y <= r.burstY || r.vy >= 0) {
        this.burst(r.x, r.y, r.color);
        r.g.destroy();
        this.rockets.splice(i, 1);
      }
    }
  }

  private burst(x: number, y: number, color: number): void {
    const s = this.scaleRef;
    const count = this.reduced ? Math.round(CELEBRATION.sparksPerBurst * 0.6) : CELEBRATION.sparksPerBurst;
    const accent = this.pick(PALETTE);
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + this.rand() * 0.2;
      const speed = (CELEBRATION.sparkSpeedMin + this.rand() * (CELEBRATION.sparkSpeedMax - CELEBRATION.sparkSpeedMin)) * s;
      const life = CELEBRATION.sparkLifeSeconds * (0.75 + this.rand() * 0.5);
      this.addSpark(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, i % 4 === 0 ? accent : color, life, (2.6 + this.rand() * 1.6) * s, 170 * s, 1.5);
    }
    if (!this.reduced) {
      // Short soft glow at the burst point (kept dim and brief for the flash cap).
      const flash = new Graphics(FLASH_SHAPE);
      flash.blendMode = 'add';
      flash.tint = color;
      this.addChild(flash);
      this.sparks.push({ g: flash, x, y, vx: 0, vy: 0, age: 0, life: 0.28, size: 90 * s, gravity: 0, drag: 0 });
    }
    const crackles = this.reduced ? Math.round(CELEBRATION.cracklesPerBurst / 2) : CELEBRATION.cracklesPerBurst;
    const radius = CELEBRATION.sparkSpeedMax * 0.55 * s;
    for (let i = 0; i < crackles; i += 1) {
      const g = new Graphics(SPARK_SHAPE);
      g.blendMode = 'add';
      g.tint = i % 3 === 0 ? DISPLAY.palette.amber : DISPLAY.palette.white;
      g.visible = false;
      const a = this.rand() * Math.PI * 2;
      const d = radius * (0.4 + this.rand() * 0.7);
      g.position.set(x + Math.cos(a) * d, y + Math.sin(a) * d + 30 * s);
      this.addChild(g);
      this.crackles.push({ g, delay: 0.32 + this.rand() * 0.6, age: 0, life: 0.07 + this.rand() * 0.05, size: (2 + this.rand() * 2.5) * s });
    }
    this.onBurst?.(Math.max(-1, Math.min(1, (x / Math.max(1, this.viewW)) * 2 - 1)));
  }

  private addSpark(
    x: number, y: number, vx: number, vy: number, color: number,
    life: number, size: number, gravity: number, drag: number,
  ): void {
    const g = new Graphics(SPARK_SHAPE);
    g.blendMode = 'add';
    g.tint = color;
    this.addChild(g);
    this.sparks.push({ g, x, y, vx, vy, age: 0, life, size, gravity, drag });
  }

  private updateSparks(dt: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const p = this.sparks[i];
      p.age += dt;
      if (p.age >= p.life) {
        p.g.destroy();
        this.sparks.splice(i, 1);
        continue;
      }
      stepParticle(p, dt, p.gravity, p.drag);
      const t = p.age / p.life;
      p.g.position.set(p.x, p.y);
      p.g.alpha = 1 - t * t;
      p.g.scale.set((p.size * (p.gravity === 0 && p.drag === 0 ? 0.6 + t : 1 - t * 0.4)) / SHAPE_RADIUS);
    }
  }

  private updateCrackles(dt: number): void {
    for (let i = this.crackles.length - 1; i >= 0; i -= 1) {
      const c = this.crackles[i];
      if (c.delay > 0) {
        c.delay -= dt;
        continue;
      }
      c.age += dt;
      if (c.age >= c.life) {
        c.g.destroy();
        this.crackles.splice(i, 1);
        continue;
      }
      // A firecracker pop: bright pin-prick that blinks once.
      c.g.visible = true;
      c.g.scale.set((c.size * (1 + c.age / c.life)) / SHAPE_RADIUS);
      c.g.alpha = 1 - c.age / c.life;
    }
  }
}
