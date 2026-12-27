import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import '@fontsource/chakra-petch/700-italic.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';
import './style.css';
import { Application } from 'pixi.js';
import { loadGameAssets } from './assets/registry';
import { BIKE, CELEBRATION, DISPLAY, GAME_NAME, PHYSICS, START_LIGHTS } from './config';
import { loadVolume, saveVolume } from './audio/volume';
import { AttractController, idleTimerMayReturnToDemo } from './platform/attract-controller';
import { AudioEngine } from './platform/audio';
import { InputController } from './platform/input';
import { LeaderboardStore } from './platform/leaderboard';
import { GhostStore, loadGhostEnabled, saveGhostEnabled } from './platform/ghost-store';
import { GhostRecorder, type GhostRun } from './sim/ghost';
import { blendRenderPose, captureRenderPose } from './render/render-pose';
import { FrameStats } from './render/frame-stats';
import { GameView } from './render/game-view';
import { OverlayUI } from './render/overlay-ui';
import { computeAttractPilotInput } from './sim/attract-pilot';
import { courseHeightAt, TRACKS, type TrackId } from './sim/course';
import { NEUTRAL_INPUT } from './sim/input';
import { Simulation, type SimulationEvent } from './sim/sim';

async function startGame(): Promise<void> {
  const root = document.querySelector<HTMLDivElement>('#app');
  if (!root) throw new Error('Missing #app root element');

  document.title = GAME_NAME;
  const app = new Application();
  const getClampedResolution = (): number =>
    Math.max(0.2, Math.min(window.devicePixelRatio || 1, 2));

  await app.init({
    resizeTo: window,
    background: DISPLAY.background,
    antialias: true,
    resolution: getClampedResolution(),
    autoDensity: true,
  });
  app.ticker.stop();
  root.replaceChildren(app.canvas);

  const syncRendererToViewport = (): void => {
    const nextRes = getClampedResolution();
    if (Math.abs(app.renderer.resolution - nextRes) > 0.01) {
      app.renderer.resize(window.innerWidth, window.innerHeight, nextRes);
    }
  };
  window.addEventListener('resize', syncRendererToViewport);
  window.visualViewport?.addEventListener('resize', syncRendererToViewport);

  if (document.fonts?.ready) {
    await document.fonts.ready;
  }
  const assets = await loadGameAssets();
  const simulation = new Simulation('rookie');
  const inputController = new InputController();
  const audio = new AudioEngine();
  // Saved master volume (localStorage can throw in locked-down browsers; fall back to the default).
  const volumeStorage = (() => {
    try { return window.localStorage; } catch { return null; }
  })();
  audio.setVolume(loadVolume(volumeStorage));
  const leaderboard = new LeaderboardStore();
  const attract = new AttractController(true);
  const view = new GameView(app, simulation, assets);

  // Start lights: a fresh random hold before green on every run (the only randomness that
  // touches a run, per AGENTS.md). The attract demo skips the lights and goes at once.
  simulation.setStartHoldProvider(() => (attract.isAttractMode
    ? 0
    : START_LIGHTS.minHoldSeconds + Math.random() * (START_LIGHTS.maxHoldSeconds - START_LIGHTS.minHoldSeconds)));

  // Ghost rider: best finished run per track and mode, saved offline; pause menu can hide it.
  const ghostStore = new GhostStore(volumeStorage);
  const ghostRecorder = new GhostRecorder();
  let currentGhost: GhostRun | null = null;
  let ghostEnabled = loadGhostEnabled(volumeStorage);
  view.setGhostEnabled(ghostEnabled);
  /** Loads the ghost for the current track and mode and starts a fresh recording. */
  const prepareGhost = (): void => {
    currentGhost = ghostStore.load(simulation.track.id, simulation.mode);
    view.setGhost(currentGhost);
    ghostRecorder.reset();
  };
  /** READY step: the rider has read the track, mode and controls; start the lights. */
  const signalReady = (): boolean => {
    if (attract.isAttractMode || overlay.isOpen() || !simulation.signalReady()) return false;
    audio.trigger('uiConfirm');
    return true;
  };
  const toggleGhost = (): boolean => {
    ghostEnabled = !ghostEnabled;
    saveGhostEnabled(volumeStorage, ghostEnabled);
    view.setGhostEnabled(ghostEnabled);
    return ghostEnabled;
  };

  let resultsOpenTimer = -1;
  let resultsShown = false;
  let prevGear = 1;
  let cleanLandingStreak = 0;

  const restartRun = (): void => {
    resultsOpenTimer = -1;
    resultsShown = false;
    prevGear = 1;
    cleanLandingStreak = 0;
    simulation.restart();
    prepareGhost();
    view.reset();
    audio.resetRun();
    inputController.stopHaptics();
  };

  const selectTrack = (trackId: TrackId): void => {
    resultsOpenTimer = -1;
    resultsShown = false;
    prevGear = 1;
    cleanLandingStreak = 0;
    simulation.setTrack(trackId);
    prepareGhost();
    view.setTrack(simulation.track);
    audio.resetRun();
    inputController.stopHaptics();
    overlay.syncContext(simulation.track.id, simulation.mode);
  };

  const nextTrack = (): void => {
    resultsOpenTimer = -1;
    resultsShown = false;
    prevGear = 1;
    cleanLandingStreak = 0;
    simulation.nextTrack();
    prepareGhost();
    view.setTrack(simulation.track);
    audio.resetRun();
    inputController.stopHaptics();
    overlay.syncContext(simulation.track.id, simulation.mode);
  };

  const toggleMode = (): void => {
    resultsOpenTimer = -1;
    resultsShown = false;
    prevGear = 1;
    cleanLandingStreak = 0;
    simulation.switchMode();
    prepareGhost();
    view.reset();
    audio.resetRun();
    inputController.stopHaptics();
    overlay.syncContext(simulation.track.id, simulation.mode);
  };

  const enterAttractMode = (): void => {
    attract.enterAttract();
    if (simulation.mode !== 'rookie') {
      simulation.switchMode();
    }
    restartRun();
    view.setHudVisible(false);
    overlay.openAttract(simulation.track.id, simulation.mode);
  };

  const wakeFromAttract = (): void => {
    if (!attract.wakeFromAttract()) return;
    unlockAudio();
    audio.trigger('uiConfirm');
    restartRun();
    view.setHudVisible(true);
    inputController.suppressRidingButtonsUntilRelease();
    overlay.openTracks(simulation.track.id, simulation.mode);
  };

  const overlay = new OverlayUI(root, leaderboard, {
    onRestart: () => {
      attract.recordActivity();
      restartRun();
    },
    onSelectTrack: (trackId) => {
      attract.recordActivity();
      selectTrack(trackId);
    },
    onNextTrack: () => {
      attract.recordActivity();
      nextTrack();
    },
    onToggleMode: () => {
      attract.recordActivity();
      toggleMode();
    },
    onClose: () => {
      attract.recordActivity();
      inputController.suppressRidingButtonsUntilRelease();
    },
    onWakeFromAttract: wakeFromAttract,
    onToggleMute: () => audio.toggleMute(),
    onToggleGhost: toggleGhost,
    onClearAll: () => {
      ghostStore.clearAll();
      prepareGhost();
    },
    onExitToDemo: () => enterAttractMode(),
    onChangeVolume: (level) => {
      const applied = audio.setVolume(level);
      // Turning the volume up while muted is a clear "I want sound": un-mute.
      if (audio.isMuted && applied > 0) audio.setMuted(false);
      saveVolume(volumeStorage, applied);
      return { level: applied, muted: audio.isMuted };
    },
    onUiCue: (cue) => audio.trigger(cue),
  });
  overlay.syncContext(simulation.track.id, simulation.mode);
  overlay.setVolume(audio.volume);
  overlay.setGhostEnabled(ghostEnabled);
  prepareGhost();
  // Finish-line fireworks: pop + crackle where each one bursts (silent in the attract demo).
  view.onFireworkBurst = (pan) => {
    if (!attract.isAttractMode) audio.trigger('firework', { pan });
  };
  view.setHudVisible(false);
  overlay.openAttract(simulation.track.id, simulation.mode);

  let debugVisible = false;
  let lastTime = 0;
  let accumulator = 0;
  // F1 panel: FPS, frame time and the estimated display refresh rate (drawing only).
  const frameStats = new FrameStats();
  // Bike pose before / after the latest physics step, and the blend that gets drawn.
  const prevPose = captureRenderPose(simulation);
  const currPose = captureRenderPose(simulation);
  const drawPose = captureRenderPose(simulation);
  let lastInput = inputController.readStepInput();
  let audioUnlocked = false;
  let audioUnlockPending = false;
  const unlockAudio = (): void => {
    if (audioUnlocked || audioUnlockPending) return;
    audioUnlockPending = true;
    void audio.resume()
      .then(() => { audioUnlocked = true; })
      .catch(() => undefined)
      .finally(() => { audioUnlockPending = false; });
  };

  const handleActionKeys = (event: KeyboardEvent): void => {
    inputController.markKeyboardUsed();
    if (event.repeat) return;
    if (attract.isAttractMode) {
      if (event.code === 'F1') {
        event.preventDefault();
        debugVisible = !debugVisible;
        return;
      }
      event.preventDefault();
      wakeFromAttract();
      return;
    }

    attract.recordActivity();
    if (event.code === 'Escape') {
      event.preventDefault();
      unlockAudio();
      if (overlay.isOpen()) {
        if (!overlay.handleAction('back')) {
          audio.trigger('uiBack');
          overlay.close();
        }
      } else {
        audio.trigger('uiBack');
        inputController.stopHaptics();
        overlay.openPause(simulation.track.id, simulation.mode);
      }
      return;
    }
    if (overlay.isTypingInInput()) return;

    if (overlay.isOpen()) {
      if (event.code === 'ArrowLeft') {
        event.preventDefault();
        overlay.handleAction('navLeft');
        unlockAudio();
        return;
      }
      if (event.code === 'ArrowRight') {
        event.preventDefault();
        overlay.handleAction('navRight');
        unlockAudio();
        return;
      }
      if (event.code === 'ArrowUp') {
        event.preventDefault();
        overlay.handleAction('navUp');
        unlockAudio();
        return;
      }
      if (event.code === 'ArrowDown') {
        event.preventDefault();
        overlay.handleAction('navDown');
        unlockAudio();
        return;
      }
      if (event.code === 'Enter') {
        event.preventDefault();
        overlay.handleAction('confirm');
        unlockAudio();
        return;
      }
      if (overlay.isOskOpen()) {
        return;
      }
    }

    if (event.code === 'F1') event.preventDefault();
    // READY step: Ctrl (either side) starts the lights once the rider has read the screen.
    if ((event.code === 'ControlLeft' || event.code === 'ControlRight') && !event.repeat && signalReady()) {
      event.preventDefault();
      return;
    }
    if (event.code === 'KeyG') {
      overlay.setGhostEnabled(toggleGhost());
    } else if (event.code === 'KeyR') {
      overlay.close();
      restartRun();
    } else if (event.code === 'KeyM') {
      if (
        overlay.currentScreen === 'pause'
        || overlay.currentScreen === 'tracks'
        || overlay.currentScreen === 'leaderboard'
      ) {
        overlay.handleAction('mode');
      } else {
        overlay.close();
        toggleMode();
      }
    } else if (event.code === 'KeyT') {
      if (overlay.currentScreen === 'tracks') overlay.close();
      else overlay.openTracks(simulation.track.id, simulation.mode);
    } else if (event.code === 'KeyL') {
      if (overlay.currentScreen === 'leaderboard') overlay.close();
      else overlay.openLeaderboard(simulation.track.id, simulation.mode);
    } else if (event.code === 'KeyN' && (simulation.runStatus !== 'racing' || overlay.currentScreen === 'results')) {
      overlay.close();
      nextTrack();
    } else if (event.code === 'Digit1' && TRACKS[0]) {
      overlay.close();
      selectTrack(TRACKS[0].id);
    } else if (event.code === 'Digit2' && TRACKS[1]) {
      overlay.close();
      selectTrack(TRACKS[1].id);
    } else if (event.code === 'Digit3' && TRACKS[2]) {
      overlay.close();
      selectTrack(TRACKS[2].id);
    } else if (event.code === 'Minus' || event.code === 'NumpadSubtract') {
      overlay.nudgeVolume(-1);
    } else if (event.code === 'Equal' || event.code === 'NumpadAdd') {
      overlay.nudgeVolume(1);
    } else if (event.code === 'KeyV') {
      view.toggleReducedMotion();
    } else if (event.code === 'KeyU') {
      overlay.setAudioMuted(audio.toggleMute());
    } else if (event.code === 'KeyK') {
      audio.toggleMusic();
    } else if (event.code === 'F1') {
      debugVisible = !debugVisible;
    }
    unlockAudio();
  };
  window.addEventListener('keydown', handleActionKeys);
  window.addEventListener('pointerdown', () => {
    inputController.markKeyboardUsed();
    unlockAudio();
    if (!attract.isAttractMode) {
      attract.recordActivity();
    }
  });
  window.addEventListener('gamepadconnected', unlockAudio);

  const frame = (timestamp: number): void => {
    if (lastTime === 0) lastTime = timestamp;
    const frameDt = Math.max(0, (timestamp - lastTime) / 1000);
    const frameIntervalMs = timestamp - lastTime;
    lastTime = timestamp;

    const padActions = inputController.readMenuActions(frameDt);
    const inputDevice = inputController.getLastInputDevice();
    overlay.setInputDevice(inputDevice);
    view.setInputDevice(inputDevice);

    if (attract.isAttractMode) {
      const padHeld = inputController.isAnyGamepadInputActive();
      // canWake waits for the button that entered the demo (e.g. A on Exit to demo) to be released.
      if (attract.canWake(padHeld) && (padActions.length > 0 || padHeld)) {
        overlay.setInputDevice(inputController.getLastInputDevice());
        view.setInputDevice(inputController.getLastInputDevice());
        wakeFromAttract();
      }
    } else {
      for (const action of padActions) {
        // An action this frame may have exited to the demo; ignore the rest of the frame's presses.
        if (attract.isAttractMode) break;
        attract.recordActivity();
        unlockAudio();
        if (action === 'mute') {
          overlay.setAudioMuted(audio.toggleMute());
        } else if (action === 'pause' && !overlay.isOpen()) {
          // Controller View button opens the pause menu (Esc on keyboard).
          audio.trigger('uiBack');
          inputController.stopHaptics();
          overlay.openPause(simulation.track.id, simulation.mode);
        } else if (overlay.isOpen()) {
          overlay.handleAction(action);
        } else if (action === 'confirm') {
          // Controller A: READY on the start line (in Manual it is also the clutch to hold).
          signalReady();
        } else if (action === 'restart') {
          restartRun();
        } else if (action === 'mode') {
          toggleMode();
        } else if (action === 'tracks') {
          overlay.openTracks(simulation.track.id, simulation.mode);
        } else if (action === 'leaderboard') {
          overlay.openLeaderboard(simulation.track.id, simulation.mode);
        }
      }
    }

    // Feedback (hit-stop, trauma shake, UI eases) runs on unscaled real time
    const feel = view.stepFeedback(frameDt);
    const modalPausesRide = overlay.currentScreen === 'pause'
      || overlay.currentScreen === 'tracks'
      || overlay.currentScreen === 'leaderboard';
    if (!modalPausesRide) {
      accumulator += frameDt * feel.timeScale;
    }

    const frameEvents: SimulationEvent[] = [];
    let steps = 0;
    while (accumulator >= PHYSICS.stepSeconds && steps < PHYSICS.maxStepsPerFrame) {
      // Pose before this step, for drawing between steps (render only).
      captureRenderPose(simulation, prevPose);
      if (attract.isAttractMode) {
        lastInput = computeAttractPilotInput(simulation.getSnapshot(), simulation.track);
      } else {
        lastInput = overlay.isOpen() ? NEUTRAL_INPUT : inputController.readStepInput();
        if (
          lastInput.throttle > 0
          || lastInput.brake > 0
          || lastInput.lean !== 0
          || lastInput.clutch > 0
          || lastInput.shiftUp
          || lastInput.shiftDown
          || lastInput.boost
        ) {
          attract.recordActivity();
          unlockAudio();
        }
      }
      simulation.step(lastInput);

      // Ghost: record this run's line on the ride clock (seconds since green).
      if (!attract.isAttractMode && simulation.runStatus === 'racing' && !simulation.isHeldOnStartLine) {
        const frame = simulation.bike.frame.getPosition();
        const rear = simulation.bike.rearWheel.getPosition();
        const front = simulation.bike.frontWheel.getPosition();
        ghostRecorder.record(simulation.rideTime, {
          x: frame.x,
          y: frame.y,
          angle: simulation.bike.frame.getAngle(),
          rearX: rear.x,
          rearY: rear.y,
          frontX: front.x,
          frontY: front.y,
        });
      }

      const curGear = simulation.gearbox.gear;
      const shiftDirection: 'up' | 'down' = curGear >= prevGear ? 'up' : 'down';
      prevGear = curGear;

      const stepVelocity = simulation.bike.frame.getLinearVelocity();
      const impactIntensity = Math.max(0.55, Math.min(1.35, Math.hypot(stepVelocity.x, stepVelocity.y) / 14));
      const hapticImpact = Math.max(
        0.15,
        Math.min(1, (Math.abs(stepVelocity.y) * 1.3 + Math.hypot(stepVelocity.x, stepVelocity.y) * 0.35) / 14),
      );
      const hapticBase = {
        mode: simulation.mode,
        reducedMotion: view.isReducedMotion,
      };

      for (const event of simulation.events) {
        frameEvents.push(event);
        if (attract.isAttractMode) {
          continue;
        }
        if (event === 'cleanLanding') {
          cleanLandingStreak += 1;
          audio.trigger('cleanLanding', {
            intensity: impactIntensity,
            combo: cleanLandingStreak,
            pan: lastInput.lean * 0.15,
          });
          inputController.triggerHapticEvent('cleanLanding', { ...hapticBase, intensity: hapticImpact });
        } else if (event === 'landing') {
          cleanLandingStreak = 0;
          audio.trigger('landing', { intensity: impactIntensity, pan: lastInput.lean * 0.15 });
          inputController.triggerHapticEvent('landing', { ...hapticBase, intensity: hapticImpact });
        } else if (event === 'crash') {
          cleanLandingStreak = 0;
          audio.trigger('crash', { intensity: Math.max(0.85, impactIntensity) });
          inputController.triggerHapticEvent('crash', { ...hapticBase, intensity: hapticImpact });
        } else if (event === 'shift') {
          audio.trigger('shift', {
            shiftDirection,
            bikeStyle: simulation.mode,
            pan: lastInput.lean * 0.1,
          });
          inputController.triggerHapticEvent('shift', hapticBase);
        } else if (event === 'shiftBlocked') {
          audio.trigger('uiBack', { intensity: 0.75 });
          inputController.triggerHapticEvent('shiftBlocked', hapticBase);
        } else if (event === 'wheelie' || event === 'nosie') {
          audio.trigger('wheelie', { pan: lastInput.lean * 0.12 });
          inputController.triggerHapticEvent(event, hapticBase);
        } else if (event === 'boostCharging') {
          audio.trigger('uiBack', { intensity: 0.6 });
          inputController.triggerHapticEvent(event, hapticBase);
        } else if (event === 'boost') {
          audio.trigger('boost', { pan: lastInput.lean * 0.2 });
          inputController.triggerHapticEvent('boost', hapticBase);
        } else if (event === 'lightRed' || event === 'lightGreen' || event === 'falseStart' || event === 'boostReady') {
          audio.trigger(event);
          inputController.triggerHapticEvent(event, hapticBase);
        } else if (event === 'backflip' || event === 'frontflip') {
          audio.trigger('cleanLanding', {
            intensity: 1.15,
            combo: 2,
            pan: lastInput.lean * 0.15,
          });
          inputController.triggerHapticEvent(event, hapticBase);
        } else {
          audio.trigger(event);
          inputController.triggerHapticEvent(event, hapticBase);
        }
        if (event === 'finish') {
          // Keep this run as the ghost if it scored higher than the stored one.
          const run = ghostRecorder.finish(
            simulation.track.id,
            simulation.mode,
            simulation.finishTimeSeconds,
            simulation.getSnapshot().scoreBreakdown.totalPoints,
          );
          if (run) ghostStore.saveIfBetter(run);
        }
        if ((event === 'finish' || event === 'timeout') && !resultsShown && resultsOpenTimer < 0) {
          // Leave time for the finish-line confetti and fireworks before results cover them.
          resultsOpenTimer = event === 'finish'
            ? CELEBRATION.resultsDelaySeconds
            : CELEBRATION.timeoutResultsDelaySeconds;
        }
      }
      accumulator -= PHYSICS.stepSeconds;
      steps += 1;
    }

    const snapshot = simulation.getSnapshot();
    // How far into the next physics step the screen is: blend the drawn bike that far.
    // (blendRenderPose clamps it to 0..1, e.g. after a capped catch-up frame).
    captureRenderPose(simulation, currPose);
    blendRenderPose(prevPose, currPose, accumulator / PHYSICS.stepSeconds, drawPose);
    if (attract.isAttractMode) {
      const demo = attract.updateDemoRun(frameDt, snapshot.runStatus, snapshot.speed);
      if (demo.shouldCycleTrack) {
        nextTrack();
        overlay.updateAttractTrack(simulation.track.id, simulation.mode);
      }
    } else {
      if (resultsOpenTimer >= 0 && !modalPausesRide) {
        resultsOpenTimer -= frameDt;
        if (resultsOpenTimer <= 0 && !resultsShown) {
          resultsShown = true;
          resultsOpenTimer = -1;
          overlay.openResults(snapshot);
        }
      }

      const isActiveRide = !overlay.isOpen()
        && snapshot.runStatus === 'racing'
        && (snapshot.speed >= 0.5 || lastInput.throttle > 0 || lastInput.brake > 0 || lastInput.lean !== 0);
      // Never time out to the demo from results (name entry) or pause: that would lose the run.
      const idle = attract.updateIdle(
        frameDt,
        !isActiveRide && idleTimerMayReturnToDemo(overlay.currentScreen, snapshot.runStatus),
      );
      overlay.setIdleWarning(idle.warningSecondsLeft);
      if (idle.shouldEnterAttract) {
        enterAttractMode();
      }
    }

    const groundY = courseHeightAt(snapshot.position.x, simulation.track.points);
    const restingChassisHeight = BIKE.wheelRadius - BIKE.rearWheelOffset.y;
    const airClearanceMeters = Math.max(0, snapshot.position.y - (groundY + restingChassisHeight));

    audio.update(
      {
        mode: snapshot.mode,
        rpm: snapshot.rpm,
        throttle: lastInput.throttle,
        brake: lastInput.brake,
        clutch: snapshot.clutch,
        gear: snapshot.gear,
        speed: snapshot.speed,
        lean: snapshot.lean,
        rearWheelGrounded: snapshot.rearWheelGrounded,
        frontWheelGrounded: snapshot.frontWheelGrounded,
        airClearanceMeters,
        wheelie: snapshot.wheelie,
        crashed: snapshot.crashed,
        stalled: snapshot.stalled,
        boost: snapshot.boostActive,
        runStatus: snapshot.runStatus,
        modalOpen: modalPausesRide || attract.isAttractMode,
        cleanLandingStreak,
      },
      frameDt,
    );
    inputController.updateHaptics({
      mode: snapshot.mode,
      rpm: snapshot.rpm,
      throttle: lastInput.throttle,
      brake: lastInput.brake,
      speed: snapshot.speed,
      boost: snapshot.boostActive,
      rearWheelGrounded: snapshot.rearWheelGrounded,
      frontWheelGrounded: snapshot.frontWheelGrounded,
      stalled: snapshot.stalled,
      crashed: snapshot.crashed,
      runStatus: snapshot.runStatus,
      paused: overlay.isOpen() || attract.isAttractMode,
      reducedMotion: view.isReducedMotion,
    });
    frameStats.record(frameIntervalMs, steps);
    view.render(snapshot, debugVisible, frameDt, frameEvents, drawPose, {
      stats: frameStats,
      blendAlpha: Math.max(0, Math.min(1, accumulator / PHYSICS.stepSeconds)),
      throttle: lastInput.throttle,
      brake: lastInput.brake,
    });
    app.renderer.render(app.stage);
    requestAnimationFrame(frame);
  };

  // B-roll recording hook (scripts/broll/record.mjs), only with ?broll in the URL. Read-only:
  // the recorder drives the game through a virtual controller, like a player would.
  if (new URLSearchParams(window.location.search).has('broll')) {
    (window as unknown as { __broll: unknown }).__broll = {
      snapshot: () => simulation.getSnapshot(),
      pilot: () => computeAttractPilotInput(simulation.getSnapshot(), simulation.track),
      isAttract: () => attract.isAttractMode,
      screen: () => overlay.currentScreen,
      waitingForReady: () => simulation.isWaitingForReady,
    };
  }

  requestAnimationFrame(frame);
}

void startGame();