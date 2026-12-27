import { Application, Container, Graphics } from 'pixi.js';
import type { GameAssets } from '../assets/registry';
import { BIKE, DISPLAY, GHOST, SKILLS } from '../config';
import type { TrackDefinition } from '../sim/course';
import type { Simulation, SimulationEvent, SimulationSnapshot } from '../sim/sim';
import type { InputDevice } from '../platform/gamepad-actions';
import { BikeRig } from './bike-rig';
import { sampleGhost, type GhostRun } from '../sim/ghost';
import type { RenderPose } from './render-pose';
import { DebugPanel, type DebugLoopInfo } from './debug-panel';
import { computeHudLayout } from './hud-layout';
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
  /** See-through replay of the best run on this track and mode. */
  private readonly ghostRig: BikeRig;
  private ghostRun: GhostRun | null = null;
  private ghostEnabled = true;
  private hudVisible = true;
  private lastGhostX = 0;
  private readonly debugPanel = new DebugPanel();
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
    this.ghostRig = new BikeRig(assets, { ghost: true });
    this.ghostRig.container.alpha = GHOST.alpha;
    this.ghostRig.container.tint = GHOST.tint;
    this.ghostRig.container.visible = false;
    this.hudLayer = new HudLayer(simulation.track, assets);
    this.trackTitleLayer = new TrackTitleLayer(simulation.track.name);

    this.buildLandingGuide();
    this.effectsLayer.addChild(this.landingGuide);

    this.worldLayer.addChild(
      this.roadLayer,
      this.effectsLayer,
      // Ghost rides behind the player's bike.
      this.ghostRig.container,
      this.bikeRig.container,
    );
    // Track title and control hints sit above the world: the trackside START gate sign
    // used to cut through the big track name. Both fade out soon after green.
    this.app.stage.addChild(
      this.skyLayer,
      this.worldLayer,
      this.trackTitleLayer,
      this.controlsHintLayer,
      this.hudLayer,
      // Finish-line confetti and fireworks fall over everything.
      this.celebrationLayer,
      // F1 telemetry sits on top of it all.
      this.debugPanel,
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

  /** The ghost to race on this run (null: none yet). */
  setGhost(run: GhostRun | null): void {
    this.ghostRun = run;
  }

  /** Pause-menu toggle: some players find the ghost distracting. */
  setGhostEnabled(enabled: boolean): void {
    this.ghostEnabled = enabled;
  }

  setHudVisible(visible: boolean): void {
    this.hudVisible = visible;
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
    rawSnapshot: SimulationSnapshot,
    debugVisible: boolean,
    dtSeconds: number,
    events: readonly SimulationEvent[] = [],
    pose?: RenderPose,
    debugInfo?: DebugLoopInfo,
  ): void {
    const width = this.app.renderer.screen.width;
    const height = this.app.renderer.screen.height;
    const clampedDt = Math.min(0.05, Math.max(0, dtSeconds));

    // Draw the bike (and aim the camera) at the pose blended between physics steps, so a
    // 144 Hz screen doesn't repeat frames. Without a pose, draw the latest step as-is.
    const snapshot: SimulationSnapshot = pose
      ? {
          ...rawSnapshot,
          position: { x: pose.x, y: pose.y },
          angle: pose.angle,
          rearWheelAngle: pose.rearWheelAngle,
          frontWheelAngle: pose.frontWheelAngle,
        }
      : rawSnapshot;
    const rearWheelPos = pose ? { x: pose.rearX, y: pose.rearY } : this.simulation.bike.rearWheel.getPosition();
    const frontWheelPos = pose ? { x: pose.frontX, y: pose.frontY } : this.simulation.bike.frontWheel.getPosition();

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
    // The START gantry sits right where the big title is: fade it while the title shows.
    this.roadLayer.setStartGantryAlpha(1 - this.trackTitleLayer.shownAmount);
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
    this.updateGhost(snapshot, clampedDt);
    this.updateParticles(clampedDt);
    this.hudLayer.update(
      snapshot,
      width,
      height,
      clampedDt,
      feel,
      this.feedback.isReducedMotion,
    );

    // F1 telemetry: on the left under the score, also over the attract demo.
    if (debugVisible || this.debugPanel.visible) {
      const m = computeHudLayout(width, height);
      // The demo's logo and LIVE DEMO caption sit a little lower than the score block.
      const demoOffset = this.hudVisible ? 0 : 44 * m.scale;
      this.debugPanel.layout(m.scoreBlock.x, m.scoreBlock.y + m.scoreBlock.height + 28 * m.scale + demoOffset, m.scale);
    }
    if (debugInfo) {
      this.debugPanel.update(
        rawSnapshot,
        {
          ...debugInfo,
          rendererName: this.app.renderer.name,
          canvasWidth: Math.round(width),
          canvasHeight: Math.round(height),
          resolution: this.app.renderer.resolution,
        },
        debugVisible,
        clampedDt,
      );
    } else {
      this.debugPanel.visible = false;
    }
  }

  private updateGhost(snapshot: SimulationSnapshot, dtSeconds: number): void {
    // Hidden in the attract demo (HUD hidden), when switched off, or with no ghost yet.
    const show = this.ghostRun !== null && this.ghostEnabled && this.hudVisible;
    this.ghostRig.container.visible = show;
    if (!show || !this.ghostRun) return;
    const pose = sampleGhost(this.ghostRun, snapshot.rideTimeSeconds);
    const speed = dtSeconds > 0 ? Math.abs(pose.x - this.lastGhostX) / dtSeconds : 0;
    this.lastGhostX = pose.x;
    this.ghostRig.update(
      {
        ...snapshot,
        position: { x: pose.x, y: pose.y },
        angle: pose.angle,
        speed: Math.min(60, speed),
        rpm: 0,
        lean: 0,
        crashed: false,
        stalled: true,
        // Wheels roll with distance travelled.
        rearWheelAngle: -pose.rearX / BIKE.wheelRadius,
        frontWheelAngle: -pose.frontX / BIKE.wheelRadius,
      },
      { x: pose.rearX, y: pose.rearY },
      { x: pose.frontX, y: pose.frontY },
      dtSeconds,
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