import { Application, Container, Graphics } from 'pixi.js';
import type { GameAssets } from '../assets/registry';
import { CAMERA, DISPLAY } from '../config';
import type { Simulation, SimulationEvent, SimulationSnapshot } from '../sim/sim';
import { BikeRig } from './bike-rig';
import { HudLayer } from './hud-layer';
import { RoadLayer } from './road-layer';
import { SkyLayer } from './sky-layer';

const PIXELS_PER_METER = 34;

interface DustParticle {
  graphics: Graphics;
  vx: number;
  vy: number;
  age: number;
  lifetime: number;
}

export class GameView {
  private readonly skyLayer: SkyLayer;
  private readonly worldLayer = new Container();
  private readonly roadLayer = new RoadLayer();
  private readonly effectsLayer = new Container();
  private readonly bikeRig: BikeRig;
  private readonly hudLayer = new HudLayer();
  private readonly simulation: Simulation;
  private readonly particles: DustParticle[] = [];
  private shakeTrauma = 0;
  private shakeSeed = 0;
  effectsEnabled = true;

  constructor(
    private readonly app: Application,
    simulation: Simulation,
    assets: GameAssets,
  ) {
    this.simulation = simulation;
    this.skyLayer = new SkyLayer(assets);
    this.bikeRig = new BikeRig(assets);

    this.worldLayer.addChild(
      this.roadLayer,
      this.effectsLayer,
      this.bikeRig.container,
    );
    this.app.stage.addChild(this.skyLayer, this.worldLayer, this.hudLayer);
  }

  render(
    snapshot: SimulationSnapshot,
    debugVisible: boolean,
    dtSeconds: number,
    events: readonly SimulationEvent[] = [],
  ): void {
    const width = this.app.renderer.screen.width;
    const height = this.app.renderer.screen.height;
    const clampedDt = Math.min(0.05, Math.max(0, dtSeconds));

    const rearWheelPos = this.simulation.bike.rearWheel.getPosition();
    const frontWheelPos = this.simulation.bike.frontWheel.getPosition();

    // Handle visual-only bursts from simulation events
    if (events.length > 0) {
      this.hudLayer.triggerEvents(events, width, height);
      for (const event of events) {
        if (event === 'landing') {
          this.addTrauma(0.32);
          this.spawnBurst(rearWheelPos.x, rearWheelPos.y - 0.25, 6, DISPLAY.palette.blue);
          this.spawnBurst(frontWheelPos.x, frontWheelPos.y - 0.25, 5, DISPLAY.palette.white);
        } else if (event === 'cleanLanding') {
          this.spawnBurst(snapshot.position.x, snapshot.position.y - 0.3, 10, DISPLAY.palette.amber);
        } else if (event === 'crash') {
          this.addTrauma(0.75);
          this.spawnBurst(snapshot.position.x, snapshot.position.y, 14, DISPLAY.palette.amber);
        }
      }
    }

    // Subtle rear-tire dust when accelerating on the ground
    if (snapshot.rearWheelGrounded && snapshot.speed > 6 && !snapshot.crashed && Math.random() < 0.35) {
      this.spawnBurst(rearWheelPos.x - 0.15, rearWheelPos.y - 0.28, 1, DISPLAY.palette.blue);
    }

    // Camera with speed zoom-out and decaying short-burst trauma shake
    const speedFraction = Math.min(1, snapshot.speed / CAMERA.speedForFullZoomOut);
    const scale = PIXELS_PER_METER * (CAMERA.baseZoom - CAMERA.speedZoomOut * speedFraction);
    const cameraX = snapshot.position.x + snapshot.velocity.x * CAMERA.lookAheadSeconds;
    const cameraY = snapshot.position.y + 0.7;

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTrauma > 0) {
      this.shakeSeed += clampedDt * 55;
      const intensity = this.effectsEnabled ? this.shakeTrauma * this.shakeTrauma : 0;
      shakeX = Math.sin(this.shakeSeed * 1.9) * 12 * intensity;
      shakeY = Math.cos(this.shakeSeed * 2.3) * 9 * intensity;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - clampedDt * 2.8);
    }

    this.skyLayer.update(width, height, cameraX, clampedDt);
    this.roadLayer.updateSpeedStreaks(snapshot.speed);

    this.worldLayer.scale.set(scale, -scale);
    this.worldLayer.position.set(
      width * 0.4 - cameraX * scale + shakeX,
      height * 0.68 + cameraY * scale + shakeY,
    );

    this.bikeRig.update(snapshot, rearWheelPos, frontWheelPos, clampedDt);
    this.updateParticles(clampedDt);
    this.hudLayer.update(snapshot, width, height, debugVisible, clampedDt);
  }

  private addTrauma(amount: number): void {
    if (!this.effectsEnabled) return;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + amount);
  }

  private spawnBurst(x: number, y: number, count: number, color: number): void {
    for (let i = 0; i < count; i += 1) {
      const radius = 0.04 + Math.random() * 0.07;
      const g = new Graphics().circle(0, 0, radius).fill(color);
      g.position.set(x, y);
      g.blendMode = 'add';
      this.effectsLayer.addChild(g);
      this.particles.push({
        graphics: g,
        vx: -1.5 - Math.random() * 4.5,
        vy: 0.6 + Math.random() * 3.2,
        age: 0,
        lifetime: 0.25 + Math.random() * 0.28,
      });
    }
  }

  private updateParticles(dtSeconds: number): void {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.age += dtSeconds;
      if (p.age >= p.lifetime) {
        this.effectsLayer.removeChild(p.graphics);
        p.graphics.destroy();
        this.particles.splice(i, 1);
        continue;
      }
      const progress = p.age / p.lifetime;
      p.graphics.x += p.vx * dtSeconds;
      p.graphics.y += p.vy * dtSeconds;
      p.vy -= 6 * dtSeconds;
      p.graphics.alpha = 1 - progress;
      const s = 1 + progress * 0.9;
      p.graphics.scale.set(s);
    }
  }
}