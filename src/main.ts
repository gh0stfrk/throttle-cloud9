import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import '@fontsource/chakra-petch/700-italic.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';
import './style.css';
import { Application } from 'pixi.js';
import { loadGameAssets } from './assets/registry';
import { BIKE, DISPLAY, GAME_NAME, PHYSICS } from './config';
import { AudioEngine } from './platform/audio';
import { InputController } from './platform/input';
import { LeaderboardStore } from './platform/leaderboard';
import { GameView } from './render/game-view';
import { OverlayUI } from './render/overlay-ui';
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
  const leaderboard = new LeaderboardStore();
  const view = new GameView(app, simulation, assets);

  let resultsOpenTimer = -1;
  let resultsShown = false;
  let prevGear = 1;
  let prevBoost = false;
  let cleanLandingStreak = 0;

  const restartRun = (): void => {
    resultsOpenTimer = -1;
    resultsShown = false;
    prevGear = 1;
    prevBoost = false;
    cleanLandingStreak = 0;
    simulation.restart();
    view.reset();
    audio.resetRun();
    inputController.stopHaptics();
  };

  const selectTrack = (trackId: TrackId): void => {
    resultsOpenTimer = -1;
    resultsShown = false;
    prevGear = 1;
    prevBoost = false;
    cleanLandingStreak = 0;
    simulation.setTrack(trackId);
    view.setTrack(simulation.track);
    audio.resetRun();
    inputController.stopHaptics();
    overlay.syncContext(simulation.track.id, simulation.mode);
  };

  const nextTrack = (): void => {
    resultsOpenTimer = -1;
    resultsShown = false;
    prevGear = 1;
    prevBoost = false;
    cleanLandingStreak = 0;
    simulation.nextTrack();
    view.setTrack(simulation.track);
    audio.resetRun();
    inputController.stopHaptics();
    overlay.syncContext(simulation.track.id, simulation.mode);
  };

  const toggleMode = (): void => {
    resultsOpenTimer = -1;
    resultsShown = false;
    prevGear = 1;
    prevBoost = false;
    cleanLandingStreak = 0;
    simulation.switchMode();
    view.reset();
    audio.resetRun();
    inputController.stopHaptics();
    overlay.syncContext(simulation.track.id, simulation.mode);
  };

  const overlay = new OverlayUI(root, leaderboard, {
    onRestart: restartRun,
    onSelectTrack: selectTrack,
    onNextTrack: nextTrack,
    onToggleMode: toggleMode,
    onClose: () => {
      inputController.suppressRidingButtonsUntilRelease();
    },
    onToggleMute: () => audio.toggleMute(),
    onUiCue: (cue) => audio.trigger(cue),
  });
  overlay.syncContext(simulation.track.id, simulation.mode);

  let debugVisible = false;
  let lastTime = 0;
  let accumulator = 0;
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
    if (event.repeat) return;
    if (event.code === 'Escape' && overlay.isOpen()) {
      overlay.close();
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
    }

    if (event.code === 'F1') event.preventDefault();
    if (event.code === 'KeyR') {
      overlay.close();
      restartRun();
    } else if (event.code === 'KeyM') {
      if (overlay.currentScreen === 'tracks' || overlay.currentScreen === 'leaderboard') {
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
  window.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('gamepadconnected', unlockAudio);

  const frame = (timestamp: number): void => {
    if (lastTime === 0) lastTime = timestamp;
    const frameDt = Math.max(0, (timestamp - lastTime) / 1000);
    lastTime = timestamp;

    const gamepadConnected = inputController.isGamepadConnected();
    overlay.setGamepadConnected(gamepadConnected);
    view.setGamepadConnected(gamepadConnected);

    const padActions = inputController.readMenuActions(frameDt);
    for (const action of padActions) {
      unlockAudio();
      if (overlay.isOpen()) {
        overlay.handleAction(action);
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

    // Feedback (hit-stop, trauma shake, UI eases) runs on unscaled real time
    const feel = view.stepFeedback(frameDt);
    const modalPausesRide = overlay.currentScreen === 'tracks' || overlay.currentScreen === 'leaderboard';
    if (!modalPausesRide) {
      accumulator += frameDt * feel.timeScale;
    }

    const frameEvents: SimulationEvent[] = [];
    let steps = 0;
    while (accumulator >= PHYSICS.stepSeconds && steps < PHYSICS.maxStepsPerFrame) {
      lastInput = overlay.isOpen() ? NEUTRAL_INPUT : inputController.readStepInput();
      if (
        lastInput.throttle > 0
        || lastInput.brake > 0
        || lastInput.lean !== 0
        || lastInput.clutch > 0
        || lastInput.shiftUp
        || lastInput.shiftDown
        || lastInput.boost
      ) unlockAudio();
      simulation.step(lastInput);

      // Edge-triggered boost ignition sound & haptic kick
      const boostNow = lastInput.boost && !simulation.crashed && simulation.runStatus === 'racing';
      if (boostNow && !prevBoost) {
        audio.trigger('boost', { pan: lastInput.lean * 0.2 });
        inputController.triggerHapticEvent('boost', {
          mode: simulation.mode,
          reducedMotion: view.isReducedMotion,
        });
      }
      prevBoost = boostNow;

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
        if ((event === 'finish' || event === 'timeout') && !resultsShown && resultsOpenTimer < 0) {
          resultsOpenTimer = 0.75;
        }
      }
      accumulator -= PHYSICS.stepSeconds;
      steps += 1;
    }

    const snapshot = simulation.getSnapshot();
    if (resultsOpenTimer >= 0) {
      resultsOpenTimer -= frameDt;
      if (resultsOpenTimer <= 0 && !resultsShown) {
        resultsShown = true;
        resultsOpenTimer = -1;
        overlay.openResults(snapshot);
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
        boost: lastInput.boost,
        runStatus: snapshot.runStatus,
        modalOpen: modalPausesRide,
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
      boost: lastInput.boost,
      rearWheelGrounded: snapshot.rearWheelGrounded,
      frontWheelGrounded: snapshot.frontWheelGrounded,
      stalled: snapshot.stalled,
      crashed: snapshot.crashed,
      runStatus: snapshot.runStatus,
      paused: overlay.isOpen(),
      reducedMotion: view.isReducedMotion,
    });
    view.render(snapshot, debugVisible, frameDt, frameEvents);
    app.renderer.render(app.stage);
    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

void startGame();