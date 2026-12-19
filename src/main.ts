import './style.css';
import { Application } from 'pixi.js';
import { loadGameAssets } from './assets/registry';
import { DISPLAY, GAME_NAME, PHYSICS } from './config';
import { AudioEngine } from './platform/audio';
import { InputController } from './platform/input';
import { GameView } from './render/game-view';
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
  const view = new GameView(app, simulation, assets);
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
    if (event.code === 'F1') event.preventDefault();
    if (event.code === 'KeyR') {
      simulation.restart();
      view.reset();
    }
    if (event.code === 'KeyM') simulation.switchMode();
    if (event.code === 'KeyV') view.toggleReducedMotion();
    if (event.code === 'F1') debugVisible = !debugVisible;
    unlockAudio();
  };
  window.addEventListener('keydown', handleActionKeys);
  window.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('gamepadconnected', unlockAudio);

  const frame = (timestamp: number): void => {
    if (lastTime === 0) lastTime = timestamp;
    const frameDt = Math.max(0, (timestamp - lastTime) / 1000);
    lastTime = timestamp;

    // Feedback (hit-stop, trauma shake, UI eases) runs on unscaled real time
    const feel = view.stepFeedback(frameDt);
    accumulator += frameDt * feel.timeScale;

    const frameEvents: SimulationEvent[] = [];
    let steps = 0;
    while (accumulator >= PHYSICS.stepSeconds && steps < PHYSICS.maxStepsPerFrame) {
      lastInput = inputController.readStepInput();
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
        if (event !== 'cleanLanding') {
          audio.trigger(event);
          inputController.updateRumble(lastInput, simulation.engine.rpm, [event]);
        }
      }
      accumulator -= PHYSICS.stepSeconds;
      steps += 1;
    }

    const snapshot = simulation.getSnapshot();
    audio.update(snapshot.rpm, lastInput.throttle, snapshot.stalled);
    inputController.updateRumble(lastInput, snapshot.rpm, []);
    view.render(snapshot, debugVisible, frameDt, frameEvents);
    app.renderer.render(app.stage);
    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

void startGame();