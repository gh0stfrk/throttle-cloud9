import './style.css';
import { Application } from 'pixi.js';
import { loadGameAssets } from './assets/registry';
import { DISPLAY, GAME_NAME, PHYSICS } from './config';
import { AudioEngine } from './platform/audio';
import { InputController } from './platform/input';
import { LeaderboardStore } from './platform/leaderboard';
import { GameView } from './render/game-view';
import { OverlayUI } from './render/overlay-ui';
import { TRACKS, type TrackId } from './sim/course';
import { NEUTRAL_INPUT } from './sim/input';
import { Simulation, type SimulationEvent } from './sim/sim';

async function startGame(): Promise<void> {
  const root = document.querySelector<HTMLDivElement>('#app');
  if (!root) throw new Error('Missing #app root element');

  document.title = GAME_NAME;
  const app = new Application();
  await app.init({
    resizeTo: window,
    background: DISPLAY.background,
    antialias: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
  });
  app.ticker.stop();
  root.replaceChildren(app.canvas);

  const assets = await loadGameAssets();
  const simulation = new Simulation('rookie');
  const inputController = new InputController();
  const audio = new AudioEngine();
  const leaderboard = new LeaderboardStore();
  const view = new GameView(app, simulation, assets);

  let resultsOpenTimer = -1;
  let resultsShown = false;

  const restartRun = (): void => {
    resultsOpenTimer = -1;
    resultsShown = false;
    simulation.restart();
    view.reset();
  };

  const selectTrack = (trackId: TrackId): void => {
    resultsOpenTimer = -1;
    resultsShown = false;
    simulation.setTrack(trackId);
    view.setTrack(simulation.track);
    overlay.syncContext(simulation.track.id, simulation.mode);
  };

  const nextTrack = (): void => {
    resultsOpenTimer = -1;
    resultsShown = false;
    simulation.nextTrack();
    view.setTrack(simulation.track);
    overlay.syncContext(simulation.track.id, simulation.mode);
  };

  const toggleMode = (): void => {
    resultsOpenTimer = -1;
    resultsShown = false;
    simulation.switchMode();
    view.reset();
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
      for (const event of simulation.events) {
        frameEvents.push(event);
        if (event !== 'cleanLanding' && event !== 'wheelie') {
          audio.trigger(event);
          inputController.updateRumble(lastInput, simulation.engine.rpm, [event]);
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

    audio.update(snapshot.rpm, lastInput.throttle, snapshot.stalled);
    inputController.updateRumble(lastInput, snapshot.rpm, []);
    view.render(snapshot, debugVisible, frameDt, frameEvents);
    app.renderer.render(app.stage);
    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

void startGame();