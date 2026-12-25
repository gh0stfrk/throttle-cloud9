import { Application, Container, Graphics } from 'pixi.js';
import type { GameAssets } from '../assets/registry';
import { DISPLAY, SKILLS } from '../config';
import type { TrackDefinition } from '../sim/course';
import type { Simulation, SimulationEvent, SimulationSnapshot } from '../sim/sim';
import type { InputDevice } from '../platform/gamepad-actions';
import { BikeRig } from './bike-rig';
import { ControlsHintLayer } from './controls-hint-layer';
import { CameraController, type PredictedLanding } from './camera-controller';
import { CelebrationLayer } from './celebration-layer';
import { FeedbackController, type FeedbackFrameState } from './feedback';
import { HudLayer } from './hud-layer';
import { RoadLayer } from './road-layer';
import { SkyLayer } from './sky-layer';
import { TrackTitleLayer } from './track-title-layer';

interface DustParticle {
  graphics: Graphics;
  vx: number;
  vy: number;
  age: number;
  lifetime: number;
}

export class GameView {
  private readonly skyLayer: SkyLayer;
  private readonly trackTitleLayer: TrackTitleLayer;
  private readonly controlsHintLayer = new ControlsHintLayer();
  private readonly celebrationLayer = new CelebrationLayer();
  private readonly worldLayer = new Container();
  private readonly roadLayer: RoadLayer;
  private readonly effectsLayer = new Container();
  private readonly bikeRig: BikeRig;
  private readonly hudLayer: HudLayer;
  private readonly simulation: Simulation;
  private readonly particles: DustParticle[] = [];
  private readonly landingGuide = new Graphics();
  readonly feedback = new FeedbackController();
  readonly camera = new CameraController();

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
    this.hudLayer = new HudLayer(simulation.track, assets);
    this.trackTitleLayer = new TrackTitleLayer(simulation.track.name);

    this.buildLandingGuide();
    this.effectsLayer.addChild(this.landingGuide);

    this.worldLayer.addChild(
      this.roadLayer,
      this.effectsLayer,
      this.bikeRig.container,
    );
    // Track title sits between sky and world so the road and bike pass in front of it.
    // Control hints sit above the world so the bike never hides them.
    this.app.stage.addChild(
      this.skyLayer,
      this.trackTitleLayer,
      this.worldLayer,
      this.controlsHintLayer,
      this.hudLayer,
      // Finish-line confetti and fireworks fall over everything.
      this.celebrationLayer,
    );
  }

  /** Called when a firework bursts (pan -1..1), so the game can play the pop sound. */
  set onFireworkBurst(handler: ((pan: number) => void) | null) {
    this.celebrationLayer.onBurst = handler;
  }

  reset(): void {
    this.celebrationLayer.clear();
    this.feedback.reset();
    this.camera.reset();
    this.roadLayer.resetCheckpoints();
    this.landingGuide.visible = false;
    this.lastFeedbackState = this.feedback.update(0);
  }

  setTrack(track: TrackDefinition): void {
    this.roadLayer.setTrack(track);
    this.hudLayer.setTrack(track);
    this.trackTitleLayer.setTrackName(track.name);
    this.reset();
  }

  setInputDevice(device: InputDevice): void {
    this.hudLayer.setInputDevice(device);
    this.controlsHintLayer.setInputDevice(device);
  }

  setHudVisible(visible: boolean): void {
    this.hudLayer.visible = visible;
    this.trackTitleLayer.setEnabled(visible);
    this.controlsHintLayer.setEnabled(visible);
  }

  get isReducedMotion(): boolean {
    return this.feedback.isReducedMotion;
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
      if (this.hudLayer.visible) {
        this.hudLayer.triggerEvents(events, width, height);
      }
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
        } else if (event === 'backflip' || event === 'frontflip') {
          this.spawnBurst(snapshot.position.x, snapshot.position.y, 14, DISPLAY.palette.amber);
          this.spawnBurst(snapshot.position.x, snapshot.position.y, 8, DISPLAY.palette.blue);
        } else if (event === 'checkpoint') {
          this.spawnBurst(snapshot.position.x, snapshot.position.y + 0.6, 10, DISPLAY.palette.blue);
        } else if (event === 'finish') {
          this.celebrationLayer.start(width, height, this.feedback.isReducedMotion);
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

    // Dynamic action-mode & airborne landing-aware camera framing
    const cam = this.camera.update(
      snapshot,
      this.simulation.track.points,
      width,
      height,
      clampedDt,
      this.feedback.isReducedMotion,
    );
    const feel = this.lastFeedbackState;

    this.skyLayer.update(width, height, cam.x, clampedDt);
    this.trackTitleLayer.update(snapshot, width, height, clampedDt, this.app.renderer.resolution);
    this.controlsHintLayer.update(snapshot, width, height, clampedDt, this.app.renderer.resolution);
    this.celebrationLayer.update(width, height, dtSeconds);
    this.roadLayer.update(snapshot.speed, snapshot.position.x, clampedDt);
    this.updateLandingGuide(snapshot, cam.predictedLanding, cam.airClearanceMeters);

    // Apply camera transform with decaying trauma offset & subtle roll
    const shakeScale = height / DISPLAY.hud.referenceHeight;
    this.worldLayer.pivot.set(cam.x, cam.y);
    this.worldLayer.scale.set(cam.scale, -cam.scale);
    this.worldLayer.rotation = feel.shakeRollRad;
    this.worldLayer.position.set(
      width * cam.anchorScreenX + feel.shakeX * shakeScale,
      height * cam.anchorScreenY + feel.shakeY * shakeScale,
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

  private buildLandingGuide(): void {
    // Cached white vector bracket aligned with landing slope; tinted cyan (aligned) or amber (adjust pitch)
    this.landingGuide
      .moveTo(-1.35, 0.08)
      .lineTo(1.35, 0.08)
      .stroke({ color: 0xffffff, width: 0.16, cap: 'round' })
      .moveTo(-1.35, 0.08)
      .lineTo(-1.0, 0.42)
      .moveTo(1.35, 0.08)
      .lineTo(1.0, 0.42)
      .stroke({ color: 0xffffff, width: 0.1, cap: 'round' })
      .moveTo(-0.32, 0.58)
      .lineTo(0, 0.24)
      .lineTo(0.32, 0.58)
      .stroke({ color: 0xffffff, width: 0.09, cap: 'round', join: 'round' });
    this.landingGuide.blendMode = 'add';
    this.landingGuide.visible = false;
  }

  private updateLandingGuide(
    snapshot: SimulationSnapshot,
    landing: PredictedLanding | null,
    airClearanceMeters: number,
  ): void {
    const grounded = snapshot.rearWheelGrounded || snapshot.frontWheelGrounded;
    if (!landing || grounded || snapshot.crashed || airClearanceMeters < 1.15) {
      this.landingGuide.visible = false;
      return;
    }

    const angleDiff = Math.abs(normalizeAngleRad(snapshot.angle - landing.slopeRad));
    const aligned = angleDiff <= SKILLS.cleanLandingAngleRad;

    this.landingGuide.visible = true;
    this.landingGuide.position.set(landing.x, landing.y);
    this.landingGuide.rotation = landing.slopeRad;
    this.landingGuide.tint = aligned ? DISPLAY.palette.blue : DISPLAY.palette.amber;
    this.landingGuide.alpha = Math.min(0.85, (airClearanceMeters - 1.0) / 1.4);
  }
}

function normalizeAngleRad(angle: number): number {
  let wrapped = angle % (Math.PI * 2);
  if (wrapped > Math.PI) wrapped -= Math.PI * 2;
  if (wrapped < -Math.PI) wrapped += Math.PI * 2;
  return wrapped;
}