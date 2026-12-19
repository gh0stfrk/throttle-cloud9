import { Application, Container, Graphics } from 'pixi.js';
import type { GameAssets } from '../assets/registry';
import { CAMERA, DISPLAY } from '../config';
import type { TrackDefinition } from '../sim/course';
import type { Simulation, SimulationEvent, SimulationSnapshot } from '../sim/sim';
import { BikeRig } from './bike-rig';
import { FeedbackController, type FeedbackFrameState } from './feedback';
import { HudLayer } from './hud-layer';
import { RoadLayer } from './road-layer';
import { SkyLayer } from './sky-layer';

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
  private readonly roadLayer: RoadLayer;
  private readonly effectsLayer = new Container();
  private readonly bikeRig: BikeRig;
  private readonly hudLayer: HudLayer;
  private readonly simulation: Simulation;
  private readonly particles: DustParticle[] = [];
  readonly feedback = new FeedbackController();

  private cameraInitialized = false;
  private smoothCameraX = 0;
  private smoothCameraY = 0;
  private smoothZoom: number = CAMERA.baseZoom;
  private lastFeedbackState: FeedbackFrameState = this.feedback.update(0);

  constructor(
    private readonly app: Application,
    simulation: Simulation,
    assets: GameAssets,
  ) {
    this.simulation = simulation;
    this.skyLayer = new SkyLayer(assets);
    this.roadLayer = new RoadLayer(assets, simulation.track);
    this.bikeRig = new BikeRig(assets);
    this.hudLayer = new HudLayer(simulation.track);

    this.worldLayer.addChild(
      this.roadLayer,
      this.effectsLayer,
      this.bikeRig.container,
    );
    this.app.stage.addChild(this.skyLayer, this.worldLayer, this.hudLayer);
  }

  reset(): void {
    this.feedback.reset();
    this.roadLayer.resetCheckpoints();
    this.cameraInitialized = false;
    this.smoothZoom = CAMERA.baseZoom;
    this.lastFeedbackState = this.feedback.update(0);
  }

  setTrack(track: TrackDefinition): void {
    this.roadLayer.setTrack(track);
    this.hudLayer.setTrack(track);
    this.reset();
  }

  toggleReducedMotion(): boolean {
    const next = !this.feedback.isReducedMotion;
    this.feedback.setReducedMotion(next);
    return next;
  }

  stepFeedback(unscaledDtSeconds: number): FeedbackFrameState {
    this.lastFeedbackState = this.feedback.update(unscaledDtSeconds);
    return this.lastFeedbackState;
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

    // Handle tiered game-feel feedback & visual particle bursts from simulation events
    if (events.length > 0) {
      this.hudLayer.triggerEvents(events, width, height);
      for (const event of events) {
        this.feedback.triggerEvent(event);
        if (event === 'shift') {
          this.bikeRig.triggerBackfire();
          this.spawnBurst(rearWheelPos.x - 0.25, rearWheelPos.y - 0.15, 3, DISPLAY.palette.amber);
        } else if (event === 'landing') {
          this.spawnBurst(rearWheelPos.x, rearWheelPos.y - 0.25, 7, DISPLAY.palette.blue);
          this.spawnBurst(frontWheelPos.x, frontWheelPos.y - 0.25, 6, DISPLAY.palette.white);
        } else if (event === 'cleanLanding') {
          this.spawnBurst(snapshot.position.x, snapshot.position.y - 0.3, 12, DISPLAY.palette.amber);
        } else if (event === 'checkpoint') {
          this.spawnBurst(snapshot.position.x, snapshot.position.y + 0.6, 10, DISPLAY.palette.blue);
        } else if (event === 'finish') {
          this.spawnBurst(snapshot.position.x, snapshot.position.y + 0.8, 24, DISPLAY.palette.amber);
          this.spawnBurst(snapshot.position.x, snapshot.position.y + 0.4, 16, DISPLAY.palette.blue);
        } else if (event === 'crash') {
          this.spawnBurst(snapshot.position.x, snapshot.position.y, 18, DISPLAY.palette.amber);
        }
      }
    }

    // Subtle rear-tire dust when accelerating on the ground
    if (snapshot.rearWheelGrounded && snapshot.speed > 5 && !snapshot.crashed && Math.random() < 0.38) {
      this.spawnBurst(rearWheelPos.x - 0.15, rearWheelPos.y - 0.28, 1, DISPLAY.palette.blue);
    }

    // Responsive close-up camera framing: hero-sized bike with dynamic speed/airborne sightlines
    const basePixelsPerMeter = Math.max(
      CAMERA.minPixelsPerMeter,
      Math.min(CAMERA.maxPixelsPerMeter, height / CAMERA.visibleMetersHeight),
    );
    const speedFraction = Math.min(1, snapshot.speed / CAMERA.speedForFullZoomOut);
    const airborne = !snapshot.rearWheelGrounded && !snapshot.frontWheelGrounded;
    const targetZoom = CAMERA.baseZoom
      - CAMERA.speedZoomOut * speedFraction
      - (airborne ? CAMERA.airZoomOut : 0);

    const lookAhead = Math.max(
      -2,
      Math.min(CAMERA.maxLookAheadMeters, snapshot.velocity.x * CAMERA.lookAheadSeconds),
    );
    const targetCameraX = snapshot.position.x + lookAhead;
    const targetCameraY = snapshot.position.y + 0.55;

    if (!this.cameraInitialized) {
      this.smoothCameraX = targetCameraX;
      this.smoothCameraY = targetCameraY;
      this.smoothZoom = targetZoom;
      this.cameraInitialized = true;
    } else {
      const posAlpha = 1 - Math.exp(-CAMERA.smoothLambda * clampedDt);
      const zoomAlpha = 1 - Math.exp(-CAMERA.zoomSmoothLambda * clampedDt);
      this.smoothCameraX += (targetCameraX - this.smoothCameraX) * posAlpha;
      this.smoothCameraY += (targetCameraY - this.smoothCameraY) * posAlpha;
      this.smoothZoom += (targetZoom - this.smoothZoom) * zoomAlpha;
    }

    const scale = basePixelsPerMeter * this.smoothZoom;
    const feel = this.lastFeedbackState;

    this.skyLayer.update(width, height, this.smoothCameraX, clampedDt);
    this.roadLayer.update(snapshot.speed, snapshot.position.x, clampedDt);

    // Apply camera transform with decaying trauma offset & subtle roll
    this.worldLayer.pivot.set(this.smoothCameraX, this.smoothCameraY);
    this.worldLayer.scale.set(scale, -scale);
    this.worldLayer.rotation = feel.shakeRollRad;
    this.worldLayer.position.set(
      width * CAMERA.anchorScreenX + feel.shakeX,
      height * CAMERA.anchorScreenY + feel.shakeY,
    );

    this.bikeRig.update(
      snapshot,
      rearWheelPos,
      frontWheelPos,
      clampedDt,
      feel.squashX,
      feel.squashY,
    );
    this.updateParticles(clampedDt);
    this.hudLayer.update(
      snapshot,
      width,
      height,
      debugVisible,
      clampedDt,
      feel,
      this.feedback.isReducedMotion,
    );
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