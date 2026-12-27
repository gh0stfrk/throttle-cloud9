import brandLogoUrl from '../assets/svg/brand-logo.svg';
import { reactionChip, type SummaryChip } from './run-summary';
import { DETAILED_SPONSORS, SPONSORS } from '../assets/manifest';
import { getModeLabel, SECOND_SCREEN, VOLUME } from '../config';
import { clampVolume, formatVolume, stepVolume } from '../audio/volume';
import { getTrack, TRACKS, type TrackId } from '../sim/course';
import type { RideMode } from '../sim/input';
import type { SimulationSnapshot } from '../sim/sim';
import type { GamepadAction, InputDevice } from '../platform/gamepad-actions';
import {
  isBetterRun,
  MAX_PLAYER_NAME_LENGTH,
  normalizeTagInput,
  type AddEntryStatus,
  type LeaderboardEntry,
  type LeaderboardStore,
} from '../platform/leaderboard';
import { computeModalFitScale, computeUiScale, LEADERBOARD_DISPLAY_LIMIT } from './modal-layout';
import { localSaveNoticeHtml } from './local-save-notice';
import {
  applyOskKey,
  DEFAULT_OSK_CURSOR,
  getOskKey,
  moveOskCursor,
  OSK_ROWS,
  type OskCursor,
  type OskKey,
} from './on-screen-keyboard';

export type OverlayScreen = 'none' | 'attract' | 'pause' | 'tracks' | 'leaderboard' | 'results';

/** Generic Xbox-layout gamepad (offset sticks, ABXY diamond), drawn in code with no brand logo. */
const ATTRACT_CONTROLLER_ICON = `
  <svg class="rl-attract-input-icon rl-attract-input-icon-pad" viewBox="-1 0 34 22" fill="none" aria-hidden="true">
    <path d="M9 3h14c4 0 6.5 2 7.6 6l1.2 6.5c.6 3.4-1.3 5.5-3.8 5.5-1.7 0-2.8-1-3.8-2.6l-1.4-2.2c-.6-.9-1.5-1.4-2.6-1.4h-8.4c-1.1 0-2 .5-2.6 1.4l-1.4 2.2c-1 1.6-2.1 2.6-3.8 2.6-2.5 0-4.4-2.1-3.8-5.5l1.2-6.5C2.5 5 5 3 9 3z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
    <path d="M8 1.6h4M20 1.6h4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
    <circle cx="8.6" cy="8.4" r="2.1" stroke="currentColor" stroke-width="1.3" />
    <circle cx="20" cy="12" r="1.9" stroke="currentColor" stroke-width="1.3" />
    <path d="M12.5 10.1v3.8M10.6 12h3.8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
    <circle cx="16" cy="6.6" r="1.1" fill="currentColor" />
    <circle cx="24" cy="6.3" r="1" fill="currentColor" />
    <circle cx="21.9" cy="8.4" r="1" fill="currentColor" />
    <circle cx="26.1" cy="8.4" r="1" fill="currentColor" />
    <circle cx="24" cy="10.5" r="1" fill="currentColor" />
  </svg>
`;

/** Compact keyboard with square keycaps and a space bar, drawn in code. */
const ATTRACT_KEYBOARD_ICON = `
  <svg class="rl-attract-input-icon rl-attract-input-icon-kb" viewBox="0 0 30 20" fill="none" aria-hidden="true">
    <rect x="1" y="1" width="28" height="18" rx="1.5" stroke="currentColor" stroke-width="1.6" />
    <g fill="currentColor">
      <rect x="4" y="4.4" width="2.6" height="2.6" />
      <rect x="8" y="4.4" width="2.6" height="2.6" />
      <rect x="12" y="4.4" width="2.6" height="2.6" />
      <rect x="16" y="4.4" width="2.6" height="2.6" />
      <rect x="20" y="4.4" width="2.6" height="2.6" />
      <rect x="24" y="4.4" width="2.6" height="2.6" />
      <rect x="4" y="8.6" width="2.6" height="2.6" />
      <rect x="8" y="8.6" width="2.6" height="2.6" />
      <rect x="12" y="8.6" width="2.6" height="2.6" />
      <rect x="16" y="8.6" width="2.6" height="2.6" />
      <rect x="20" y="8.6" width="2.6" height="2.6" />
      <rect x="24" y="8.6" width="2.6" height="2.6" />
      <rect x="4" y="12.8" width="2.6" height="2.6" />
      <rect x="8" y="12.8" width="14.6" height="2.6" />
      <rect x="24" y="12.8" width="2.6" height="2.6" />
    </g>
  </svg>
`;

type ResultsActionId = 'tagInput' | 'save' | 'restart' | 'next' | 'tracks';
type PauseActionId = 'resume' | 'restart' | 'mode' | 'tracks' | 'leaderboard' | 'mute' | 'ghost' | 'volume' | 'demo';

type DuplicatePromptActionId = 'confirm' | 'renameInput' | 'rename' | 'cancel';
type OskTargetId = 'results-tag' | 'dup-rename' | 'clear-all';

interface OskState {
  target: OskTargetId;
  title: string;
  placeholder: string;
  maxLength: number;
  cursor: OskCursor;
}

interface DuplicateNamePromptState {
  existingEntry: LeaderboardEntry;
  proposedTag: string;
  renameInput: string;
  error: string;
  focusedAction: DuplicatePromptActionId;
}

interface ClearAllPromptState {
  input: string;
  error: string;
}

export interface OverlayCallbacks {
  onRestart: () => void;
  onSelectTrack: (trackId: TrackId) => void;
  onNextTrack: () => void;
  onToggleMode: () => void;
  onClose: () => void;
  onWakeFromAttract?: () => void;
  onToggleMute?: () => boolean;
  /** Pause-menu GHOST RIDER toggle; returns whether the ghost is now on. */
  onToggleGhost?: () => boolean;
  /** After the leaderboard's Clear All (main clears the saved ghosts too). */
  onClearAll?: () => void;
  /** Leave the run and return to the booth attract (demo) screen. */
  onExitToDemo?: () => void;
  /** Sets the master volume (0..1); returns the applied level and whether sound is muted afterwards. */
  onChangeVolume?: (level: number) => { level: number; muted: boolean };
  onUiCue?: (cue: 'uiNav' | 'uiConfirm' | 'uiBack' | 'uiMode') => void;
}

export class OverlayUI {
  private readonly root: HTMLDivElement;
  private readonly quickBar: HTMLDivElement;
  /** Re-rendered buttons; the volume slider lives beside it so a drag survives re-renders. */
  private readonly quickBarButtons: HTMLDivElement;
  private readonly quickVolume: HTMLLabelElement;
  private readonly attractLayer: HTMLDivElement;
  private readonly idleBadge: HTMLDivElement;
  private readonly modalBackdrop: HTMLDivElement;
  private readonly leaderboard: LeaderboardStore;
  private readonly callbacks: OverlayCallbacks;

  private screen: OverlayScreen = 'none';
  private activeTrackId: TrackId = TRACKS[0].id;
  private activeMode: RideMode = 'rookie';
  private inputDevice: InputDevice = 'keyboard';
  private audioMuted = false;
  private volumeLevel: number = VOLUME.defaultLevel;
  private focusedTrackIndex = 0;
  private focusedPauseAction: PauseActionId = 'resume';
  private ghostEnabled = true;
  private focusedResultsAction: ResultsActionId = 'restart';
  private lastResultSnapshot: SimulationSnapshot | null = null;
  private submittedEntryId: string | null = null;
  private submittedIsRecord = false;
  private submittedRank = -1;
  private submittedStatus: AddEntryStatus | null = null;
  private duplicatePrompt: DuplicateNamePromptState | null = null;
  private clearAllPrompt: ClearAllPromptState | null = null;
  private osk: OskState | null = null;
  private lastTag = '';
  private tagError = '';
  private idleWarningSeconds: number | null = null;
  private fitRafId: number | null = null;
  private readonly handleViewportResize = (): void => {
    this.fitQuickBar();
    this.fitAttractLayer();
    this.fitActiveModal();
  };

  constructor(parent: HTMLElement, leaderboard: LeaderboardStore, callbacks: OverlayCallbacks) {
    this.leaderboard = leaderboard;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'throttle-overlay-root';

    this.quickBar = document.createElement('div');
    this.quickBar.className = 'throttle-quickbar';
    this.quickBarButtons = document.createElement('div');
    this.quickBarButtons.className = 'rl-quickbar-buttons';
    this.quickVolume = document.createElement('label');
    this.quickVolume.className = 'rl-mini-volume';
    this.quickVolume.title = 'Volume';
    this.quickVolume.innerHTML = `
      <span class="rl-mini-volume-label">VOL</span>
      <input type="range" min="0" max="100" step="1" tabindex="-1" aria-label="Volume" data-volume-slider />
      <span class="rl-mini-volume-value" data-volume-value></span>
    `;
    this.bindVolumeSlider(this.quickVolume);
    this.quickBar.append(this.quickBarButtons, this.quickVolume);
    this.renderQuickBar();
    this.quickBar.addEventListener('click', (event) => {
      const target = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-action]');
      if (!target) return;
      if (target.dataset.action === 'pause') {
        if (this.screen === 'pause') this.close();
        else this.openPause(this.activeTrackId, this.activeMode);
      }
      if (target.dataset.action === 'second-screen') this.openSecondScreen();
      if (target.dataset.action === 'tracks') this.openTracks(this.activeTrackId, this.activeMode);
      if (target.dataset.action === 'leaderboard') this.openLeaderboard(this.activeTrackId, this.activeMode);
      if (target.dataset.action === 'restart') {
        this.close();
        this.callbacks.onRestart();
      }
      if (target.dataset.action === 'mute' && this.callbacks.onToggleMute) {
        this.setAudioMuted(this.callbacks.onToggleMute());
      }
    });

    this.attractLayer = document.createElement('div');
    this.attractLayer.className = 'throttle-attract-layer hidden';
    this.attractLayer.addEventListener('click', () => {
      if (this.screen === 'attract') {
        this.callbacks.onWakeFromAttract?.();
      }
    });

    this.idleBadge = document.createElement('div');
    this.idleBadge.className = 'throttle-idle-badge hidden';

    this.modalBackdrop = document.createElement('div');
    this.modalBackdrop.className = 'throttle-modal-backdrop hidden';

    this.root.append(this.quickBar, this.attractLayer, this.modalBackdrop, this.idleBadge);
    this.syncVolumeDom();
    parent.appendChild(this.root);
    this.fitQuickBar();
    this.fitAttractLayer();

    window.addEventListener('resize', this.handleViewportResize);
    window.visualViewport?.addEventListener('resize', this.handleViewportResize);
  }

  get currentScreen(): OverlayScreen {
    return this.screen;
  }

  isOpen(): boolean {
    return this.screen !== 'none';
  }

  isAttractOpen(): boolean {
    return this.screen === 'attract';
  }

  isTypingInInput(): boolean {
    const active = document.activeElement;
    return active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
  }

  isOskOpen(): boolean {
    return this.osk !== null;
  }

  setInputDevice(device: InputDevice): void {
    if (this.inputDevice === device) return;
    this.inputDevice = device;
    this.renderQuickBar();
    if (this.isTypingInInput() || this.osk) return;
    if (this.screen === 'pause') {
      this.renderPauseModal();
    } else if (this.screen === 'tracks') {
      this.renderTracksModal();
    } else if (this.screen === 'leaderboard') {
      this.renderLeaderboardModal();
    } else if (this.screen === 'results') {
      this.renderResultsModal();
    }
  }

  private keyHint(keyboardKey: string, gamepadButton: string): string {
    return this.inputDevice === 'gamepad' ? gamepadButton : keyboardKey;
  }

  setIdleWarning(secondsLeft: number | null): void {
    if (this.idleWarningSeconds === secondsLeft) return;
    this.idleWarningSeconds = secondsLeft;
    if (secondsLeft === null || this.screen === 'attract') {
      this.idleBadge.classList.add('hidden');
      this.idleBadge.textContent = '';
    } else {
      this.idleBadge.classList.remove('hidden');
      this.idleBadge.textContent = `DEMO IN ${secondsLeft}S`;
    }
  }

  /** Syncs the pause menu's GHOST RIDER row (startup, toggles). */
  setGhostEnabled(enabled: boolean): void {
    this.ghostEnabled = enabled;
    if (this.screen === 'pause') {
      const label = this.modalBackdrop.querySelector('[data-pause-action="ghost"] .rl-pause-item-label');
      if (label) label.textContent = `GHOST RIDER · ${enabled ? 'ON' : 'OFF'}`;
    }
  }

  setAudioMuted(muted: boolean): void {
    if (this.audioMuted === muted) return;
    this.audioMuted = muted;
    this.renderQuickBar();
    if (this.screen === 'pause') {
      const label = this.modalBackdrop.querySelector('[data-pause-action="mute"] .rl-pause-item-label');
      if (label) label.textContent = `SOUND · ${muted ? 'MUTED' : 'ON'}`;
    }
    this.syncVolumeDom();
  }

  /** Syncs the sliders to a level set elsewhere (startup, keyboard shortcut). */
  setVolume(level: number): void {
    this.volumeLevel = clampVolume(level);
    this.syncVolumeDom();
  }

  /** Steps the volume by whole steps (+1 louder, -1 quieter), as the -/= keys do. */
  nudgeVolume(steps: number): void {
    this.changeVolume(stepVolume(this.volumeLevel, steps));
  }

  /** Opens (or focuses) the live leaderboard window for a second monitor or booth TV. */
  private openSecondScreen(): void {
    const url = `${import.meta.env.BASE_URL}leaderboard.html`;
    const win = window.open(url, SECOND_SCREEN.windowName, SECOND_SCREEN.windowFeatures);
    win?.focus();
  }

  private changeVolume(level: number): void {
    if (!this.callbacks.onChangeVolume) return;
    const result = this.callbacks.onChangeVolume(clampVolume(level));
    this.volumeLevel = result.level;
    this.setAudioMuted(result.muted);
    this.syncVolumeDom();
  }

  private bindVolumeSlider(scope: ParentNode): void {
    const slider = scope.querySelector<HTMLInputElement>('[data-volume-slider]');
    if (!slider) return;
    slider.addEventListener('input', () => this.changeVolume(Number(slider.value) / 100));
    // Never keep focus: the game already handles arrow keys, a focused slider would double-step.
    slider.addEventListener('change', () => slider.blur());
    slider.addEventListener('pointerup', () => slider.blur());
    slider.addEventListener('click', (event) => event.stopPropagation());
  }

  private syncVolumeDom(): void {
    const percent = String(Math.round(this.volumeLevel * 100));
    const text = this.audioMuted ? 'MUTED' : formatVolume(this.volumeLevel);
    const scopes: ParentNode[] = [this.quickVolume];
    if (this.screen === 'pause') scopes.push(this.modalBackdrop);
    for (const scope of scopes) {
      scope.querySelectorAll<HTMLInputElement>('[data-volume-slider]').forEach((slider) => {
        if (slider.value !== percent) slider.value = percent;
        slider.style.setProperty('--rl-volume-fill', `${percent}%`);
      });
      scope.querySelectorAll<HTMLElement>('[data-volume-value]').forEach((el) => {
        el.textContent = text;
      });
    }
    this.quickVolume.classList.toggle('is-muted', this.audioMuted);
    this.modalBackdrop.querySelector('.rl-pause-volume')?.classList.toggle('is-muted', this.audioMuted);
  }

  syncContext(trackId: TrackId, mode: RideMode): void {
    this.activeTrackId = trackId;
    this.activeMode = mode;
  }

  close(): void {
    const wasOpen = this.screen !== 'none';
    this.screen = 'none';
    this.duplicatePrompt = null;
    this.clearAllPrompt = null;
    this.osk = null;
    if (this.fitRafId !== null) {
      cancelAnimationFrame(this.fitRafId);
      this.fitRafId = null;
    }
    this.attractLayer.classList.add('hidden');
    this.attractLayer.replaceChildren();
    this.quickBar.classList.remove('hidden');
    this.modalBackdrop.classList.add('hidden');
    this.modalBackdrop.replaceChildren();
    if (wasOpen) {
      this.callbacks.onClose();
    }
  }

  openAttract(trackId: TrackId, mode: RideMode): void {
    this.activeTrackId = trackId;
    this.activeMode = mode;
    this.screen = 'attract';
    this.setIdleWarning(null);
    this.modalBackdrop.classList.add('hidden');
    this.modalBackdrop.replaceChildren();
    this.quickBar.classList.add('hidden');
    this.attractLayer.classList.remove('hidden');
    this.renderAttractLayer();
  }

  updateAttractTrack(trackId: TrackId, mode: RideMode): void {
    this.activeTrackId = trackId;
    this.activeMode = mode;
    if (this.screen === 'attract') {
      this.renderAttractLayer();
    }
  }

  private fitQuickBar(): void {
    const viewportWidth = this.root.clientWidth || window.innerWidth;
    const viewportHeight = this.root.clientHeight || window.innerHeight;
    const uiScale = computeUiScale(viewportWidth, viewportHeight);
    this.quickBar.style.transform = `scale(${uiScale.toFixed(4)})`;
    this.quickBar.dataset.uiScale = uiScale.toFixed(4);
    this.idleBadge.style.transform = `scale(${uiScale.toFixed(4)})`;
  }

  private fitAttractLayer(): void {
    const viewportWidth = this.root.clientWidth || window.innerWidth;
    const viewportHeight = this.root.clientHeight || window.innerHeight;
    const uiScale = computeUiScale(viewportWidth, viewportHeight);
    this.attractLayer.style.setProperty('--rl-attract-scale', uiScale.toFixed(4));
  }

  private scheduleFitActiveModal(): void {
    this.fitActiveModal();
    if (this.fitRafId !== null) {
      cancelAnimationFrame(this.fitRafId);
    }
    this.fitRafId = requestAnimationFrame(() => {
      this.fitRafId = null;
      this.fitActiveModal();
    });
  }

  private fitActiveModal(): void {
    if (this.screen === 'none') return;
    const modal = this.modalBackdrop.querySelector<HTMLElement>('.rl-modal');
    if (!modal) return;

    const contentWidth = modal.offsetWidth;
    const contentHeight = modal.offsetHeight;
    if (contentWidth <= 0 || contentHeight <= 0) return;

    const viewportWidth = this.modalBackdrop.clientWidth || window.innerWidth;
    const viewportHeight = this.modalBackdrop.clientHeight || window.innerHeight;

    const fit = computeModalFitScale({
      viewportWidth,
      viewportHeight,
      contentWidth,
      contentHeight,
    });

    modal.style.transform = `scale(${fit.scale.toFixed(4)})`;
    modal.dataset.modalScale = fit.scale.toFixed(4);
  }

  openPause(currentTrackId: TrackId, currentMode: RideMode): void {
    this.activeTrackId = currentTrackId;
    this.activeMode = currentMode;
    this.focusedPauseAction = 'resume';
    this.osk = null;
    this.screen = 'pause';
    this.attractLayer.classList.add('hidden');
    this.attractLayer.replaceChildren();
    this.quickBar.classList.remove('hidden');
    this.renderPauseModal();
  }

  openTracks(currentTrackId: TrackId, currentMode: RideMode): void {
    this.activeTrackId = currentTrackId;
    this.activeMode = currentMode;
    const idx = TRACKS.findIndex((t) => t.id === currentTrackId);
    this.focusedTrackIndex = idx >= 0 ? idx : 0;
    this.osk = null;
    this.screen = 'tracks';
    this.attractLayer.classList.add('hidden');
    this.attractLayer.replaceChildren();
    this.quickBar.classList.remove('hidden');
    this.renderTracksModal();
  }

  openLeaderboard(trackId: TrackId, mode: RideMode): void {
    this.activeTrackId = trackId;
    this.activeMode = mode;
    this.clearAllPrompt = null;
    this.osk = null;
    this.screen = 'leaderboard';
    this.attractLayer.classList.add('hidden');
    this.attractLayer.replaceChildren();
    this.quickBar.classList.remove('hidden');
    this.renderLeaderboardModal();
  }

  openResults(snapshot: SimulationSnapshot): void {
    this.activeTrackId = snapshot.trackId;
    this.activeMode = snapshot.mode;
    this.lastResultSnapshot = snapshot;
    this.submittedEntryId = null;
    this.submittedIsRecord = false;
    this.submittedRank = -1;
    this.submittedStatus = null;
    this.duplicatePrompt = null;
    this.osk = null;
    this.tagError = '';
    const qualifies = this.leaderboard.qualifiesForTopN(
      snapshot.trackId,
      snapshot.mode,
      snapshot.scoreBreakdown.totalPoints,
      snapshot.runStatus === 'finished',
      LEADERBOARD_DISPLAY_LIMIT,
    );
    this.focusedResultsAction = qualifies && this.inputDevice === 'gamepad' ? 'tagInput' : 'restart';
    this.screen = 'results';
    this.attractLayer.classList.add('hidden');
    this.attractLayer.replaceChildren();
    this.quickBar.classList.remove('hidden');
    this.renderResultsModal();
  }

  handleAction(action: GamepadAction): boolean {
    if (this.osk) {
      return this.handleOskAction(action);
    }
    let handled = false;
    if (action === 'pause') {
      // Controller View button: resume from pause, or step back to pause from Tracks / Top 5.
      if (this.screen === 'pause') {
        this.close();
        this.callbacks.onUiCue?.('uiBack');
        return true;
      }
      if (this.screen === 'tracks' || this.screen === 'leaderboard') {
        this.openPause(this.activeTrackId, this.activeMode);
        this.callbacks.onUiCue?.('uiNav');
        return true;
      }
      return false;
    }
    if (this.screen === 'pause') handled = this.handlePauseAction(action);
    else if (this.screen === 'tracks') handled = this.handleTracksAction(action);
    else if (this.screen === 'leaderboard') handled = this.handleLeaderboardAction(action);
    else if (this.screen === 'results') handled = this.handleResultsAction(action);

    if (handled && this.callbacks.onUiCue) {
      if (action === 'confirm' || action === 'restart') this.callbacks.onUiCue('uiConfirm');
      else if (action === 'back') this.callbacks.onUiCue('uiBack');
      else if (action === 'mode') this.callbacks.onUiCue('uiMode');
      else this.callbacks.onUiCue('uiNav');
    }
    return handled;
  }

  private renderQuickBar(): void {
    const tracksKey = this.keyHint('T', 'START');
    // Controller players reach Top 5 from the pause menu (View is pause now).
    const boardKey = this.keyHint('L', '');
    const soundKey = this.keyHint('U', 'R3');
    const soundLabel = this.audioMuted ? 'MUTED' : 'SFX';
    const pauseKey = this.keyHint('ESC', 'VIEW');
    const boardCap = boardKey ? `<span class="rl-keycap">${boardKey}</span>` : '';
    this.quickBarButtons.innerHTML = `
      <button type="button" class="rl-mini-trigger" data-action="pause"><span class="rl-keycap">${pauseKey}</span><span>PAUSE</span></button>
      <button type="button" class="rl-mini-trigger" data-action="tracks"><span class="rl-keycap">${tracksKey}</span><span>TRACKS</span></button>
      <button type="button" class="rl-mini-trigger" data-action="leaderboard">${boardCap}<span>BOARD</span></button>
      <button type="button" class="rl-mini-trigger rl-mini-trigger-screen" data-action="second-screen" title="Open the live leaderboard on a second screen">
        <svg class="rl-mini-icon" viewBox="0 0 20 16" fill="none" aria-hidden="true">
          <rect x="1" y="1" width="13" height="9" rx="1.5" stroke="currentColor" stroke-width="1.5" />
          <rect x="6" y="5" width="13" height="9" rx="1.5" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.5" />
        </svg>
        <span>2ND SCREEN</span>
      </button>
      <button type="button" class="rl-mini-trigger ${this.audioMuted ? 'is-muted' : ''}" data-action="mute"><span class="rl-keycap">${soundKey}</span><span>${soundLabel}</span></button>
    `;
  }

  private handlePauseAction(action: GamepadAction): boolean {
    const actions: PauseActionId[] = ['resume', 'restart', 'mode', 'tracks', 'leaderboard', 'mute', 'ghost', 'volume', 'demo'];
    if (this.focusedPauseAction === 'volume' && (action === 'navLeft' || action === 'navRight')) {
      this.changeVolume(stepVolume(this.volumeLevel, action === 'navRight' ? 1 : -1));
      return true;
    }
    if (action === 'navUp' || action === 'navLeft' || action === 'prevTab') {
      const idx = actions.indexOf(this.focusedPauseAction);
      this.focusedPauseAction = actions[(idx - 1 + actions.length) % actions.length];
      this.syncPauseFocus();
      return true;
    }
    if (action === 'navDown' || action === 'navRight' || action === 'nextTab') {
      const idx = actions.indexOf(this.focusedPauseAction);
      this.focusedPauseAction = actions[(idx + 1) % actions.length];
      this.syncPauseFocus();
      return true;
    }
    if (action === 'confirm') {
      this.executePauseAction(this.focusedPauseAction);
      return true;
    }
    if (action === 'restart') {
      this.executePauseAction('restart');
      return true;
    }
    if (action === 'mode') {
      this.executePauseAction('mode');
      return true;
    }
    if (action === 'tracks') {
      this.executePauseAction('tracks');
      return true;
    }
    if (action === 'leaderboard') {
      this.executePauseAction('leaderboard');
      return true;
    }
    if (action === 'back') {
      this.close();
      return true;
    }
    return false;
  }

  private executePauseAction(actionId: PauseActionId): void {
    if (actionId === 'resume') {
      this.close();
    } else if (actionId === 'restart') {
      this.close();
      this.callbacks.onRestart();
    } else if (actionId === 'mode') {
      this.callbacks.onToggleMode();
      this.renderPauseModal();
    } else if (actionId === 'tracks') {
      this.openTracks(this.activeTrackId, this.activeMode);
    } else if (actionId === 'leaderboard') {
      this.openLeaderboard(this.activeTrackId, this.activeMode);
    } else if (actionId === 'mute' && this.callbacks.onToggleMute) {
      this.setAudioMuted(this.callbacks.onToggleMute());
    } else if (actionId === 'ghost' && this.callbacks.onToggleGhost) {
      this.setGhostEnabled(this.callbacks.onToggleGhost());
    } else if (actionId === 'demo') {
      this.close();
      this.callbacks.onExitToDemo?.();
    }
  }

  private syncPauseFocus(): void {
    this.modalBackdrop.querySelectorAll<HTMLButtonElement>('[data-pause-action]').forEach((btn) => {
      btn.classList.toggle('rl-focused', btn.dataset.pauseAction === this.focusedPauseAction);
    });
  }

  private renderPauseModal(): void {
    const activeTrack = getTrack(this.activeTrackId);
    const modeLabel = getModeLabel(this.activeMode);
    const soundState = this.audioMuted ? 'MUTED' : 'ON';
    const items: Array<{ id: PauseActionId; label: string; hint: string; primary?: boolean }> = [
      { id: 'resume', label: 'RESUME RACE', hint: this.keyHint('ESC', 'B / VIEW'), primary: true },
      { id: 'restart', label: 'RESTART RUN', hint: this.keyHint('R', 'X') },
      { id: 'mode', label: `RIDE MODE · ${modeLabel}`, hint: this.keyHint('M', 'Y') },
      { id: 'tracks', label: 'RACE TRACKS', hint: this.keyHint('T', 'START') },
      { id: 'leaderboard', label: `TOP ${LEADERBOARD_DISPLAY_LIMIT} STANDINGS`, hint: this.keyHint('L', '') },
      { id: 'mute', label: `SOUND · ${soundState}`, hint: this.keyHint('U', 'R3') },
      // Some players find the see-through ghost bike distracting: let them switch it off.
      { id: 'ghost', label: `GHOST RIDER · ${this.ghostEnabled ? 'ON' : 'OFF'}`, hint: this.keyHint('G', '') },
    ];

    const volumeHtml = `
      <div
        class="rl-pause-item rl-pause-volume ${this.audioMuted ? 'is-muted' : ''} ${this.focusedPauseAction === 'volume' ? 'rl-focused' : ''}"
        data-pause-action="volume"
        role="group"
        aria-label="Volume"
      >
        <span class="rl-pause-item-label">VOLUME</span>
        <input type="range" min="0" max="100" step="1" tabindex="-1" aria-label="Volume" data-volume-slider />
        <span class="rl-pause-volume-value" data-volume-value></span>
        <span class="rl-btn-key">${this.keyHint('← / →', 'D-PAD ◀ ▶')}</span>
      </div>
    `;

    const buttonsHtml = items.map((item) => `
      <button
        type="button"
        class="rl-pause-item ${item.primary ? 'is-primary' : ''} ${this.focusedPauseAction === item.id ? 'rl-focused' : ''}"
        data-pause-action="${item.id}"
      >
        <span class="rl-pause-item-label">${item.label}</span>
        ${item.hint ? `<span class="rl-btn-key">${item.hint}</span>` : ''}
      </button>
    `).join('');

    const demoHtml = `
      <button
        type="button"
        class="rl-pause-item rl-pause-demo ${this.focusedPauseAction === 'demo' ? 'rl-focused' : ''}"
        data-pause-action="demo"
      >
        <span class="rl-pause-item-label">EXIT TO DEMO SCREEN</span>
      </button>
    `;

    this.modalBackdrop.classList.remove('hidden');
    this.modalBackdrop.innerHTML = `
      <div class="rl-modal rl-modal-pause">
        <div class="rl-brand-bar">
          <div class="rl-brand-left">
            <img class="rl-brand-logo" src="${brandLogoUrl}" alt="THROTTLE" />
            <span class="rl-brand-sep"></span>
            <div>
              <div class="rl-kicker">${escapeHtml(activeTrack.name)} · ${modeLabel}</div>
              <h2 class="rl-title">PAUSED</h2>
            </div>
          </div>
          <div class="rl-header-actions">
            <button type="button" class="rl-close-btn" data-close>RESUME <span class="rl-btn-key">${this.keyHint('ESC', 'B')}</span></button>
          </div>
        </div>
        <div class="rl-pause-menu">${buttonsHtml}${volumeHtml}${demoHtml}</div>
        <div class="rl-modal-hints">
          <span><kbd>${this.keyHint('↑ / ↓', 'D-PAD')}</kbd> MOVE</span>
          <span><kbd>${this.keyHint('ENTER', 'A')}</kbd> SELECT</span>
          <span><kbd>${this.keyHint('ESC', 'B')}</kbd> RESUME</span>
        </div>
      </div>
    `;

    this.modalBackdrop.querySelector('[data-close]')?.addEventListener('click', () => {
      this.callbacks.onUiCue?.('uiBack');
      this.close();
    });
    this.modalBackdrop.querySelectorAll<HTMLButtonElement>('[data-pause-action]').forEach((btn) => {
      const actionId = btn.dataset.pauseAction as PauseActionId;
      btn.addEventListener('mouseenter', () => {
        this.focusedPauseAction = actionId;
        this.syncPauseFocus();
      });
      if (actionId === 'volume') return;
      btn.addEventListener('click', () => {
        this.callbacks.onUiCue?.(actionId === 'resume' ? 'uiBack' : actionId === 'mode' ? 'uiMode' : 'uiConfirm');
        this.executePauseAction(actionId);
      });
    });
    this.bindVolumeSlider(this.modalBackdrop);
    this.syncVolumeDom();
    this.scheduleFitActiveModal();
  }

  private handleTracksAction(action: GamepadAction): boolean {
    if (action === 'navLeft' || action === 'navUp' || action === 'prevTab') {
      this.focusedTrackIndex = (this.focusedTrackIndex - 1 + TRACKS.length) % TRACKS.length;
      this.syncTracksFocus();
      return true;
    }
    if (action === 'navRight' || action === 'navDown' || action === 'nextTab') {
      this.focusedTrackIndex = (this.focusedTrackIndex + 1) % TRACKS.length;
      this.syncTracksFocus();
      return true;
    }
    if (action === 'confirm') {
      const selected = TRACKS[this.focusedTrackIndex];
      if (selected) {
        this.close();
        this.callbacks.onSelectTrack(selected.id);
      }
      return true;
    }
    if (action === 'mode') {
      this.callbacks.onToggleMode();
      this.renderTracksModal();
      return true;
    }
    if (action === 'restart') {
      this.close();
      this.callbacks.onRestart();
      return true;
    }
    if (action === 'leaderboard') {
      this.openLeaderboard(this.activeTrackId, this.activeMode);
      return true;
    }
    if (action === 'back' || action === 'tracks') {
      this.close();
      return true;
    }
    return false;
  }

  private handleLeaderboardAction(action: GamepadAction): boolean {
    if (this.clearAllPrompt) {
      if (action === 'confirm') {
        if (this.clearAllPrompt.input.trim() === 'DELETE') {
          this.submitClearAll();
        } else {
          this.openOsk('clear-all');
        }
        return true;
      }
      if (action === 'back') {
        this.clearAllPrompt = null;
        this.renderLeaderboardModal();
      }
      return true;
    }
    if (action === 'navLeft' || action === 'prevTab') {
      const idx = TRACKS.findIndex((t) => t.id === this.activeTrackId);
      const nextIdx = ((idx >= 0 ? idx : 0) - 1 + TRACKS.length) % TRACKS.length;
      this.activeTrackId = TRACKS[nextIdx].id;
      this.renderLeaderboardModal();
      return true;
    }
    if (action === 'navRight' || action === 'nextTab') {
      const idx = TRACKS.findIndex((t) => t.id === this.activeTrackId);
      const nextIdx = ((idx >= 0 ? idx : 0) + 1) % TRACKS.length;
      this.activeTrackId = TRACKS[nextIdx].id;
      this.renderLeaderboardModal();
      return true;
    }
    if (action === 'navUp' || action === 'navDown' || action === 'mode') {
      this.activeMode = this.activeMode === 'rookie' ? 'pro' : 'rookie';
      this.renderLeaderboardModal();
      return true;
    }
    if (action === 'restart') {
      this.close();
      this.callbacks.onRestart();
      return true;
    }
    if (action === 'tracks') {
      this.openTracks(this.activeTrackId, this.activeMode);
      return true;
    }
    if (action === 'back' || action === 'leaderboard') {
      this.close();
      return true;
    }
    return false;
  }

  private handleResultsAction(action: GamepadAction): boolean {
    const snap = this.lastResultSnapshot;
    if (!snap) return false;

    if (this.duplicatePrompt) {
      return this.handleDuplicatePromptAction(action);
    }

    const actions = this.getResultsActionList();
    if (!actions.includes(this.focusedResultsAction)) {
      this.focusedResultsAction = 'restart';
    }

    if (action === 'navLeft' || action === 'prevTab') {
      const idx = actions.indexOf(this.focusedResultsAction);
      this.focusedResultsAction = actions[(idx - 1 + actions.length) % actions.length];
      this.syncResultsFocus();
      return true;
    }
    if (action === 'navRight' || action === 'nextTab') {
      const idx = actions.indexOf(this.focusedResultsAction);
      this.focusedResultsAction = actions[(idx + 1) % actions.length];
      this.syncResultsFocus();
      return true;
    }
    if (action === 'navUp' || action === 'navDown') {
      if (actions.includes('tagInput')) {
        const inQualifyRow = this.focusedResultsAction === 'tagInput' || this.focusedResultsAction === 'save';
        this.focusedResultsAction = inQualifyRow ? 'restart' : 'tagInput';
      } else {
        const idx = actions.indexOf(this.focusedResultsAction);
        const delta = action === 'navDown' ? 1 : -1;
        this.focusedResultsAction = actions[(idx + delta + actions.length) % actions.length];
      }
      this.syncResultsFocus();
      return true;
    }
    if (action === 'confirm') {
      if (this.focusedResultsAction === 'tagInput') {
        this.openOsk('results-tag');
      } else if (this.focusedResultsAction === 'save') {
        const tagInput = this.modalBackdrop.querySelector<HTMLInputElement>('#rl-tag-input');
        const currentVal = normalizeTagInput(tagInput?.value ?? this.lastTag);
        if (!currentVal && this.inputDevice === 'gamepad') {
          this.openOsk('results-tag');
        } else {
          this.submitCurrentTag();
        }
      } else if (this.focusedResultsAction === 'restart') {
        this.close();
        this.callbacks.onRestart();
      } else if (this.focusedResultsAction === 'next') {
        this.close();
        this.callbacks.onNextTrack();
      } else if (this.focusedResultsAction === 'tracks') {
        this.openTracks(snap.trackId, snap.mode);
      }
      return true;
    }
    if (action === 'restart') {
      this.close();
      this.callbacks.onRestart();
      return true;
    }
    if (action === 'mode') {
      this.close();
      this.callbacks.onNextTrack();
      return true;
    }
    if (action === 'tracks') {
      this.openTracks(snap.trackId, snap.mode);
      return true;
    }
    if (action === 'leaderboard') {
      this.openLeaderboard(snap.trackId, snap.mode);
      return true;
    }
    if (action === 'back') {
      this.close();
      return true;
    }
    return false;
  }

  private getResultsActionList(): ResultsActionId[] {
    const snap = this.lastResultSnapshot;
    if (!snap) return ['restart', 'next', 'tracks'];
    const finished = snap.runStatus === 'finished';
    const qualifies = this.leaderboard.qualifiesForTopN(
      snap.trackId,
      snap.mode,
      snap.scoreBreakdown.totalPoints,
      finished,
      LEADERBOARD_DISPLAY_LIMIT,
    );
    return !this.submittedEntryId && qualifies
      ? ['tagInput', 'save', 'restart', 'next', 'tracks']
      : ['restart', 'next', 'tracks'];
  }

  private syncTracksFocus(): void {
    const cards = this.modalBackdrop.querySelectorAll<HTMLButtonElement>('[data-track]');
    cards.forEach((card, idx) => {
      card.classList.toggle('rl-focused', idx === this.focusedTrackIndex);
    });
  }

  private syncResultsFocus(): void {
    const actionMap: Array<[ResultsActionId, string]> = [
      ['tagInput', '[data-res-tag-wrap]'],
      ['save', '[data-res-save]'],
      ['restart', '[data-res-restart]'],
      ['next', '[data-res-next]'],
      ['tracks', '[data-res-tracks]'],
    ];
    for (const [id, selector] of actionMap) {
      const el = this.modalBackdrop.querySelector<HTMLElement>(selector);
      el?.classList.toggle('rl-focused', id === this.focusedResultsAction);
    }
  }

  private renderAttractLayer(): void {
    const track = getTrack(this.activeTrackId);
    const best = this.leaderboard.getBestEntry(track.id, this.activeMode);
    const recordHtml = best
      ? `
        <div class="rl-attract-record-label">TIME TO BEAT · ${escapeHtml(track.name)}</div>
        <div class="rl-attract-record-main">
          <span class="rl-attract-record-time">${best.timeSeconds.toFixed(2)}s</span>
          <span class="rl-attract-record-sep">·</span>
          <span class="rl-attract-record-score">${best.score.toLocaleString()} PTS</span>
        </div>
        <div class="rl-attract-record-holder">#1 ${escapeHtml(best.tag)}</div>
      `
      : `
        <div class="rl-attract-record-label">TIME TO BEAT · ${escapeHtml(track.name)}</div>
        <div class="rl-attract-record-main">
          <span class="rl-attract-record-time">PAR ${track.parTimeSeconds.toFixed(1)}s</span>
        </div>
        <div class="rl-attract-record-holder">BE THE FIRST ON THE BOARD</div>
      `;

    const sponsorsHtml = SPONSORS.slice(0, 4).map((sponsor) => `
      <div class="rl-attract-sponsor" style="--sponsor-accent:${escapeHtml(sponsor.accent)}">
        <span class="rl-attract-sponsor-dot"></span>
        <span class="rl-attract-sponsor-name">${escapeHtml(sponsor.name)}</span>
        <span class="rl-attract-sponsor-tag">${escapeHtml(sponsor.tagline)}</span>
      </div>
    `).join('');

    this.attractLayer.innerHTML = `
      <div class="rl-attract-top">
        <div class="rl-attract-brand">
          <img class="rl-attract-logo" src="${brandLogoUrl}" alt="THROTTLE" />
          <div class="rl-attract-live-pill">
            <span class="rl-attract-live-dot"></span>
            <span>LIVE DEMO · ${escapeHtml(track.name)}</span>
          </div>
        </div>
        <div class="rl-attract-record">${recordHtml}</div>
      </div>
      <div class="rl-attract-bottom">
        <button type="button" class="rl-attract-cta" data-attract-start>
          <span class="rl-attract-cta-main">PRESS ANY BUTTON OR KEY</span>
          <span class="rl-attract-cta-sub">START YOUR RUN</span>
        </button>
        <div class="rl-attract-inputs" aria-label="Supported input devices">
          <span class="rl-attract-input-pill">${ATTRACT_CONTROLLER_ICON}<span>CONTROLLER READY</span></span>
          <span class="rl-attract-input-sep">+</span>
          <span class="rl-attract-input-pill">${ATTRACT_KEYBOARD_ICON}<span>KEYBOARD READY</span></span>
        </div>
        <div class="rl-attract-sponsors-panel" aria-label="Event sponsors">
          <div class="rl-attract-sponsors-head">
            <span class="rl-attract-sponsors-line"></span>
            <span class="rl-attract-sponsors-kicker">${escapeHtml(DETAILED_SPONSORS.title)}</span>
            <span class="rl-attract-sponsors-line"></span>
          </div>
          <div class="rl-attract-sponsors">${sponsorsHtml}</div>
        </div>
        ${localSaveNoticeHtml('attract')}
      </div>
    `;
    this.fitAttractLayer();
  }

  private handleDuplicatePromptAction(action: GamepadAction): boolean {
    const prompt = this.duplicatePrompt;
    if (!prompt) return false;

    const actions: DuplicatePromptActionId[] = ['confirm', 'renameInput', 'rename', 'cancel'];
    if (action === 'navLeft' || action === 'navUp' || action === 'prevTab') {
      const idx = actions.indexOf(prompt.focusedAction);
      prompt.focusedAction = actions[(idx - 1 + actions.length) % actions.length];
      this.syncDuplicatePromptFocus();
      return true;
    }
    if (action === 'navRight' || action === 'navDown' || action === 'nextTab') {
      const idx = actions.indexOf(prompt.focusedAction);
      prompt.focusedAction = actions[(idx + 1) % actions.length];
      this.syncDuplicatePromptFocus();
      return true;
    }
    if (action === 'confirm') {
      if (prompt.focusedAction === 'confirm') {
        this.commitTagScore(prompt.proposedTag);
      } else if (prompt.focusedAction === 'renameInput') {
        this.openOsk('dup-rename');
      } else if (prompt.focusedAction === 'rename') {
        this.submitDuplicateRename();
      } else {
        this.duplicatePrompt = null;
        this.renderResultsModal();
      }
      return true;
    }
    if (action === 'back') {
      this.duplicatePrompt = null;
      this.renderResultsModal();
      return true;
    }
    return true;
  }

  private syncDuplicatePromptFocus(): void {
    const prompt = this.duplicatePrompt;
    if (!prompt) return;
    const selectors: Record<DuplicatePromptActionId, string> = {
      confirm: '[data-dup-confirm]',
      renameInput: '[data-dup-tag-wrap]',
      rename: '[data-dup-rename]',
      cancel: '[data-dup-cancel]',
    };
    (Object.keys(selectors) as DuplicatePromptActionId[]).forEach((id) => {
      const el = this.modalBackdrop.querySelector<HTMLElement>(selectors[id]);
      el?.classList.toggle('rl-focused', id === prompt.focusedAction);
    });
  }

  private submitCurrentTag(): void {
    const snap = this.lastResultSnapshot;
    if (!snap || this.submittedEntryId) return;
    const tagInput = this.modalBackdrop.querySelector<HTMLInputElement>('#rl-tag-input');
    const cleaned = normalizeTagInput(tagInput?.value ?? this.lastTag);

    if (!cleaned) {
      this.tagError = 'ENTER YOUR NAME';
      this.renderResultsModal();
      return;
    }

    const existing = this.leaderboard.findEntryByTag(snap.trackId, snap.mode, cleaned);
    if (existing) {
      this.tagError = '';
      this.lastTag = cleaned;
      this.duplicatePrompt = {
        existingEntry: existing,
        proposedTag: cleaned,
        renameInput: cleaned,
        error: '',
        focusedAction: 'confirm',
      };
      this.renderResultsModal();
      return;
    }

    this.commitTagScore(cleaned);
  }

  private submitDuplicateRename(): void {
    const snap = this.lastResultSnapshot;
    const prompt = this.duplicatePrompt;
    if (!snap || !prompt || this.submittedEntryId) return;

    const renameInput = this.modalBackdrop.querySelector<HTMLInputElement>('#rl-dup-tag-input');
    const cleaned = normalizeTagInput(renameInput?.value ?? prompt.renameInput);

    if (!cleaned) {
      prompt.renameInput = '';
      prompt.error = 'ENTER A NAME OR ADD LAST NAME';
      this.renderResultsModal();
      return;
    }

    if (cleaned === prompt.proposedTag) {
      prompt.renameInput = cleaned;
      prompt.error = 'ADD A LAST NAME / INITIAL, OR CLICK CONFIRM ABOVE';
      this.renderResultsModal();
      return;
    }

    const otherExisting = this.leaderboard.findEntryByTag(snap.trackId, snap.mode, cleaned);
    if (otherExisting) {
      this.lastTag = cleaned;
      this.duplicatePrompt = {
        existingEntry: otherExisting,
        proposedTag: cleaned,
        renameInput: cleaned,
        error: `"${cleaned}" ALSO EXISTS — CONFIRM ABOVE OR TRY ANOTHER NAME`,
        focusedAction: 'confirm',
      };
      this.renderResultsModal();
      return;
    }

    this.commitTagScore(cleaned);
  }

  private commitTagScore(cleanedTag: string): void {
    const snap = this.lastResultSnapshot;
    if (!snap || this.submittedEntryId) return;

    this.tagError = '';
    this.lastTag = cleanedTag;
    this.duplicatePrompt = null;
    const result = this.leaderboard.addEntry({
      tag: cleanedTag,
      trackId: snap.trackId,
      mode: snap.mode,
      score: snap.scoreBreakdown.totalPoints,
      timeSeconds: snap.finishTimeSeconds,
      finished: snap.runStatus === 'finished',
      grade: snap.scoreBreakdown.grade,
    });
    this.submittedEntryId = result.entry.id;
    this.submittedIsRecord = result.isNewRecord;
    this.submittedRank = result.rank;
    this.submittedStatus = result.status;
    this.focusedResultsAction = 'restart';
    this.renderResultsModal();
  }

  private renderTracksModal(): void {
    const cardsHtml = TRACKS.map((track, idx) => {
      const best = this.leaderboard.getBestEntry(track.id, this.activeMode);
      const isSelected = track.id === this.activeTrackId;
      const isFocused = idx === this.focusedTrackIndex;
      const bestText = best
        ? `#1 ${escapeHtml(best.tag)} · ${best.score.toLocaleString()} PTS · ${best.timeSeconds.toFixed(2)}s`
        : 'NO RECORD YET';
      return `
        <button type="button" class="rl-track-card ${isSelected ? 'active' : ''} ${isFocused ? 'rl-focused' : ''}" data-track="${track.id}">
          <div class="rl-track-top">
            <span class="rl-track-num">[${idx + 1}]</span>
            <span class="rl-diff-badge rl-diff-${track.difficulty.toLowerCase()}">${track.difficulty}</span>
          </div>
          <div class="rl-track-name">${escapeHtml(track.name)}</div>
          <div class="rl-track-sub">${escapeHtml(track.subtitle)}</div>
          <div class="rl-track-meta">
            <span>${track.finishX - track.startX}M</span>
            <span>PAR ${track.parTimeSeconds}S</span>
          </div>
          <div class="rl-track-record">${bestText}</div>
        </button>
      `;
    }).join('');

    this.modalBackdrop.classList.remove('hidden');
    this.modalBackdrop.innerHTML = `
      <div class="rl-modal rl-modal-wide">
        <div class="rl-brand-bar">
          <div class="rl-brand-left">
            <img class="rl-brand-logo" src="${brandLogoUrl}" alt="THROTTLE" />
            <span class="rl-brand-sep"></span>
            <div>
              <div class="rl-kicker">SELECT CIRCUIT · ${getModeLabel(this.activeMode)}</div>
              <h2 class="rl-title">RACE TRACKS</h2>
            </div>
          </div>
          <div class="rl-header-actions">
            <button type="button" class="rl-close-btn rl-mode-btn" data-toggle-mode>${getModeLabel(this.activeMode)} <span class="rl-btn-key">${this.keyHint('M', 'Y')}</span></button>
            <button type="button" class="rl-close-btn" data-close>CLOSE <span class="rl-btn-key">${this.keyHint('ESC', 'B')}</span></button>
          </div>
        </div>
        <div class="rl-track-grid">${cardsHtml}</div>
        <div class="rl-modal-hints">
          <span><kbd>${this.keyHint('← / →', 'D-PAD')}</kbd> MOVE</span>
          <span><kbd>${this.keyHint('ENTER', 'A')}</kbd> SELECT</span>
          <span><kbd>${this.keyHint('M', 'Y')}</kbd> MODE</span>
          <span><kbd>${this.keyHint('R', 'X')}</kbd> RESTART</span>
          <span><kbd>${this.keyHint('ESC', 'B')}</kbd> CLOSE</span>
        </div>
      </div>
    `;

    this.modalBackdrop.querySelector('[data-close]')?.addEventListener('click', () => this.close());
    this.modalBackdrop.querySelector('[data-toggle-mode]')?.addEventListener('click', () => {
      this.callbacks.onToggleMode();
      this.renderTracksModal();
    });
    this.modalBackdrop.querySelectorAll<HTMLButtonElement>('[data-track]').forEach((btn, idx) => {
      btn.addEventListener('mouseenter', () => {
        this.focusedTrackIndex = idx;
        this.syncTracksFocus();
      });
      btn.addEventListener('click', () => {
        const trackId = btn.dataset.track as TrackId;
        this.close();
        this.callbacks.onSelectTrack(trackId);
      });
    });
    this.scheduleFitActiveModal();
  }

  private renderLeaderboardModal(): void {
    const entries = this.leaderboard.getEntries(this.activeTrackId, this.activeMode);
    const totalEntries = this.leaderboard.getTotalEntryCount();
    const activeTrack = getTrack(this.activeTrackId);
    const trackTabs = TRACKS.map((track) => `
      <button type="button" class="rl-tab ${track.id === this.activeTrackId ? 'active rl-focused' : ''}" data-lb-track="${track.id}">
        <span>${escapeHtml(track.name)}</span>
      </button>
    `).join('');

    const modeTabs = (['rookie', 'pro'] as const).map((mode) => `
      <button type="button" class="rl-tab rl-tab-mode ${mode === this.activeMode ? 'active' : ''}" data-lb-mode="${mode}">
        <span>${getModeLabel(mode)}</span>
      </button>
    `).join('');

    const clearAllPopupHtml = this.clearAllPrompt
      ? this.renderClearAllPopupHtml(this.clearAllPrompt, totalEntries)
      : '';

    this.modalBackdrop.classList.remove('hidden');
    this.modalBackdrop.innerHTML = `
      <div class="rl-modal rl-modal-leaderboard">
        <div class="rl-brand-bar">
          <div class="rl-brand-left">
            <img class="rl-brand-logo" src="${brandLogoUrl}" alt="THROTTLE" />
            <span class="rl-brand-sep"></span>
            <div>
              <div class="rl-kicker">${escapeHtml(activeTrack.name)} · ${getModeLabel(this.activeMode)}</div>
              <h2 class="rl-title">TOP ${LEADERBOARD_DISPLAY_LIMIT} STANDINGS</h2>
            </div>
          </div>
          <div class="rl-header-actions">
            <button type="button" class="rl-close-btn rl-clear-btn" data-lb-clear-all ${totalEntries === 0 ? 'disabled' : ''}>CLEAR ALL</button>
            <button type="button" class="rl-close-btn" data-close>CLOSE <span class="rl-btn-key">${this.keyHint('ESC', 'B')}</span></button>
          </div>
        </div>
        <div class="rl-filter-bar">
          <div class="rl-tabs-group">${trackTabs}</div>
          <div class="rl-tabs-group rl-mode-switch">${modeTabs}</div>
        </div>
        ${renderLeaderboardTowerHtml(entries, null, 'full')}
        ${localSaveNoticeHtml('leaderboard')}
        <div class="rl-modal-hints">
          <span><kbd>${this.keyHint('← / →', 'LB / RB')}</kbd> TRACK</span>
          <span><kbd>${this.keyHint('M', 'Y')}</kbd> MODE</span>
          <span><kbd>${this.keyHint('R', 'X')}</kbd> RESTART</span>
          <span><kbd>${this.keyHint('T', 'START')}</kbd> TRACKS</span>
          <span><kbd>${this.keyHint('ESC', 'B')}</kbd> CLOSE</span>
        </div>
        ${clearAllPopupHtml}
      </div>
    `;

    this.modalBackdrop.querySelector('[data-close]')?.addEventListener('click', () => this.close());
    this.modalBackdrop.querySelector('[data-lb-clear-all]')?.addEventListener('click', () => {
      if (this.leaderboard.getTotalEntryCount() === 0) return;
      this.clearAllPrompt = { input: '', error: '' };
      this.renderLeaderboardModal();
    });
    this.modalBackdrop.querySelectorAll<HTMLButtonElement>('[data-lb-track]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTrackId = btn.dataset.lbTrack as TrackId;
        this.renderLeaderboardModal();
      });
    });
    this.modalBackdrop.querySelectorAll<HTMLButtonElement>('[data-lb-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeMode = btn.dataset.lbMode as RideMode;
        this.renderLeaderboardModal();
      });
    });

    const clearInput = this.modalBackdrop.querySelector<HTMLInputElement>('#rl-clear-confirm-input');
    const clearConfirmBtn = this.modalBackdrop.querySelector<HTMLButtonElement>('[data-clear-confirm]');
    if (clearInput) {
      if (this.inputDevice === 'keyboard') {
        clearInput.focus();
      }
      clearInput.addEventListener('input', () => {
        if (!this.clearAllPrompt) return;
        this.clearAllPrompt.input = clearInput.value;
        this.clearAllPrompt.error = '';
        const matches = clearInput.value.trim() === 'DELETE';
        if (clearConfirmBtn) clearConfirmBtn.disabled = !matches;
      });
      clearInput.addEventListener('click', () => {
        if (this.inputDevice === 'gamepad') {
          this.openOsk('clear-all');
        }
      });
      clearInput.addEventListener('keydown', (event) => {
        if (event.code === 'Escape') {
          event.preventDefault();
          this.clearAllPrompt = null;
          this.renderLeaderboardModal();
        }
      });
    }
    this.modalBackdrop.querySelector('[data-osk-trigger="clear-all"]')?.addEventListener('click', () => {
      this.openOsk('clear-all');
    });
    this.modalBackdrop.querySelector<HTMLFormElement>('[data-clear-form]')?.addEventListener('submit', (event) => {
      event.preventDefault();
      this.submitClearAll();
    });
    this.modalBackdrop.querySelector('[data-clear-cancel]')?.addEventListener('click', () => {
      this.clearAllPrompt = null;
      this.renderLeaderboardModal();
    });
    this.scheduleFitActiveModal();
  }

  private submitClearAll(): void {
    const prompt = this.clearAllPrompt;
    if (!prompt) return;
    const inputEl = this.modalBackdrop.querySelector<HTMLInputElement>('#rl-clear-confirm-input');
    const raw = (inputEl?.value ?? prompt.input).trim();
    if (raw !== 'DELETE') {
      prompt.input = inputEl?.value ?? prompt.input;
      prompt.error = 'TYPE "DELETE" EXACTLY TO CONFIRM';
      this.renderLeaderboardModal();
      return;
    }
    this.leaderboard.clearAll();
    this.callbacks.onClearAll?.();
    this.clearAllPrompt = null;
    this.renderLeaderboardModal();
  }

  private renderClearAllPopupHtml(prompt: ClearAllPromptState, totalEntries: number): string {
    const matches = prompt.input.trim() === 'DELETE';
    return `
      <div class="rl-dup-overlay" role="dialog" aria-modal="true" aria-label="Confirm clear all leaderboard records">
        <div class="rl-dup-dialog rl-clear-dialog">
          <div class="rl-dup-head">
            <div>
              <div class="rl-kicker rl-kicker-danger">CONFIRMATION REQUIRED</div>
              <h3 class="rl-dup-title">CLEAR ALL LEADERBOARD RECORDS?</h3>
            </div>
            <span class="rl-dup-pill is-danger">${totalEntries} ${totalEntries === 1 ? 'RECORD' : 'RECORDS'}</span>
          </div>

          <p class="rl-dup-copy">
            This will permanently delete <strong>all saved records</strong> across every track and mode on this board.
            Type <strong>DELETE</strong> below to confirm.
          </p>

          <form class="rl-dup-rename-form rl-clear-form ${prompt.error ? 'has-error' : ''}" data-clear-form>
            <label class="rl-dup-rename-label ${prompt.error ? 'is-error' : ''}" for="rl-clear-confirm-input">
              ${prompt.error ? escapeHtml(prompt.error) : 'TYPE "DELETE" IN ALL CAPS TO UNLOCK'}
            </label>
            <div class="rl-dup-rename-controls">
              <div class="rl-tag-input-wrap rl-dup-input-wrap" data-clear-tag-wrap>
                <input id="rl-clear-confirm-input" class="rl-tag-input rl-dup-input" type="text" maxlength="12" placeholder="DELETE" value="${escapeHtml(prompt.input)}" autocomplete="off" spellcheck="false" />
                ${this.renderOskTriggerButton('clear-all')}
              </div>
              <button type="submit" class="rl-btn rl-btn-danger" data-clear-confirm ${matches ? '' : 'disabled'}>
                <span>DELETE ALL</span>
              </button>
            </div>
          </form>

          <div class="rl-dup-footer">
            <span class="rl-dup-hint">THIS ACTION CANNOT BE UNDONE</span>
            <button type="button" class="rl-btn rl-btn-ghost" data-clear-cancel>
              <span>CANCEL</span><span class="rl-btn-key">${this.keyHint('ESC', 'B')}</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private renderResultsModal(): void {
    const snap = this.lastResultSnapshot;
    if (!snap) return;

    const track = getTrack(snap.trackId);
    const finished = snap.runStatus === 'finished';
    const b = snap.scoreBreakdown;
    const entries = this.leaderboard.getEntries(snap.trackId, snap.mode);
    const qualifies = this.leaderboard.qualifiesForTopN(
      snap.trackId,
      snap.mode,
      b.totalPoints,
      finished,
      LEADERBOARD_DISPLAY_LIMIT,
    );

    const parDelta = snap.finishTimeSeconds - track.parTimeSeconds;
    const parBadgeHtml = finished
      ? `<span class="rl-par-delta ${parDelta <= 0 ? 'is-fast' : 'is-slow'}">${parDelta <= 0 ? '' : '+'}${parDelta.toFixed(2)}s PAR</span>`
      : `<span class="rl-par-delta is-dnf">DNF</span>`;

    const savedLabel = this.submittedStatus === 'updated'
      ? 'SCORE UPDATED'
      : this.submittedStatus === 'kept'
        ? 'EXISTING BEST KEPT'
        : 'SCORE SAVED';

    const recordBanner = this.submittedIsRecord
      ? `<div class="rl-saved-strip is-record"><span class="rl-saved-tag">NEW TRACK RECORD</span><span class="rl-saved-rank">#1</span></div>`
      : this.submittedRank > 0
        ? `<div class="rl-saved-strip"><span class="rl-saved-tag">${savedLabel}</span><span class="rl-saved-rank">RANK #${this.submittedRank}</span></div>`
        : '';

    const prefillTag = this.lastTag;

    const submitSection = !this.submittedEntryId && qualifies
      ? `
        <form class="rl-qualify-bar ${this.tagError ? 'has-error' : ''}" data-tag-form>
          <div class="rl-qualify-head">
            <span class="rl-qualify-kicker">TOP ${LEADERBOARD_DISPLAY_LIMIT} QUALIFIER</span>
            <label class="rl-qualify-sub ${this.tagError ? 'is-error' : ''}" for="rl-tag-input">${this.tagError ? escapeHtml(this.tagError) : `PLAYER NAME · MAX ${MAX_PLAYER_NAME_LENGTH}`}</label>
          </div>
          <div class="rl-qualify-controls">
            <div class="rl-tag-input-wrap ${this.focusedResultsAction === 'tagInput' ? 'rl-focused' : ''}" data-res-tag-wrap>
              <input id="rl-tag-input" class="rl-tag-input" type="text" maxlength="${MAX_PLAYER_NAME_LENGTH}" placeholder="${this.inputDevice === 'gamepad' ? 'PRESS A TO TYPE' : 'YOUR NAME'}" value="${escapeHtml(prefillTag)}" autocomplete="off" spellcheck="false" />
              ${this.renderOskTriggerButton('results-tag')}
            </div>
            <button type="submit" class="rl-btn rl-btn-amber ${this.focusedResultsAction === 'save' ? 'rl-focused' : ''}" data-res-save><span>SAVE</span></button>
          </div>
        </form>
      `
      : recordBanner;

    const breakdownRows: Array<[string, string, string?]> = [
      ['DISTANCE', `+${b.distancePoints.toLocaleString()}`],
      ['STUNTS', `+${b.stuntPoints.toLocaleString()}`],
      ['CHECKPOINTS', `+${b.checkpointPoints.toLocaleString()}`],
    ];
    if (b.completionBonus > 0) breakdownRows.push(['FINISH BONUS', `+${b.completionBonus.toLocaleString()}`]);
    if (b.timeBonus > 0) breakdownRows.push(['SPEED BONUS', `+${b.timeBonus.toLocaleString()}`]);
    if (b.parBonus > 0) breakdownRows.push(['BEAT PAR', `+${b.parBonus.toLocaleString()}`, 'amber']);
    if (b.cleanRunBonus > 0) breakdownRows.push(['ZERO CRASH', `+${b.cleanRunBonus.toLocaleString()}`, 'amber']);
    if (b.proBonus > 0) breakdownRows.push(['MANUAL +25%', `+${b.proBonus.toLocaleString()}`, 'amber']);
    if (b.crashPenalty > 0) breakdownRows.push(['CRASH PENALTY', `-${b.crashPenalty.toLocaleString()}`, 'pink']);

    const breakdownHtml = breakdownRows.map(([label, val, tone]) => `
      <div class="rl-ledger-row">
        <span class="rl-ledger-label">${escapeHtml(label)}</span>
        <span class="rl-ledger-dots"></span>
        <span class="rl-ledger-val ${tone ? `rl-tone-${tone}` : ''}">${escapeHtml(val)}</span>
      </div>
    `).join('');

    const duplicatePopupHtml = this.duplicatePrompt
      ? this.renderDuplicatePopupHtml(this.duplicatePrompt, snap)
      : '';

    this.modalBackdrop.classList.remove('hidden');
    this.modalBackdrop.innerHTML = `
      <div class="rl-modal rl-modal-results">
        <div class="rl-brand-bar">
          <div class="rl-brand-left">
            <img class="rl-brand-logo" src="${brandLogoUrl}" alt="THROTTLE" />
            <span class="rl-brand-sep"></span>
            <div class="rl-track-pill">
              <span class="rl-track-pill-name">${escapeHtml(track.name)}</span>
              <span class="rl-track-pill-mode ${snap.mode === 'pro' ? 'is-pro' : ''}">${getModeLabel(snap.mode)}</span>
            </div>
          </div>
          <div class="rl-status-stamp ${finished ? 'is-finish' : 'is-timeout'}">
            <span class="rl-status-dot"></span>
            <span>${finished ? 'FINISH' : 'TIME UP'}</span>
          </div>
        </div>

        <div class="rl-hero-strip">
          <div class="rl-hero-grade">
            <div class="rl-grade-ring rl-grade-${b.grade.toLowerCase()}" aria-label="Grade ${b.grade}">
              <span class="rl-grade-letter">${b.grade}</span>
            </div>
          </div>
          <div class="rl-hero-metric rl-hero-score">
            <div class="rl-hero-label">TOTAL SCORE</div>
            <div class="rl-hero-value rl-tone-amber">${b.totalPoints.toLocaleString()} <span class="rl-hero-unit">PTS</span></div>
          </div>
          <div class="rl-hero-divider"></div>
          <div class="rl-hero-metric rl-hero-time">
            <div class="rl-hero-label">RUN TIME</div>
            <div class="rl-hero-time-row">
              <span class="rl-hero-value">${snap.finishTimeSeconds.toFixed(2)}s</span>
              ${parBadgeHtml}
            </div>
          </div>
        </div>

        <div class="rl-results-grid">
          <div class="rl-results-left">
            <div class="rl-section-head">
              <span class="rl-section-title">RUN TELEMETRY</span>
            </div>
            <div class="rl-run-chips">
              <div class="rl-chip">
                <span class="rl-chip-val">${snap.cleanLandings + snap.wheelies + snap.nosies + snap.backflips + snap.frontflips}</span>
                <span class="rl-chip-label">STUNTS</span>
              </div>
              <div class="rl-chip">
                <span class="rl-chip-val">${snap.checkpointsPassed}</span>
                <span class="rl-chip-label">GATES</span>
              </div>
              <div class="rl-chip ${snap.crashCount > 0 ? 'is-warn' : ''}">
                <span class="rl-chip-val">${snap.crashCount}</span>
                <span class="rl-chip-label">CRASHES</span>
              </div>
              ${renderChip(reactionChip(snap.reactionTimeSeconds, snap.falseStart))}
            </div>
            <div class="rl-ledger">${breakdownHtml}</div>
            ${submitSection}
          </div>

          <div class="rl-results-right">
            <div class="rl-section-head">
              <span class="rl-section-title">TOP ${LEADERBOARD_DISPLAY_LIMIT} · ${escapeHtml(track.name)}</span>
              <span class="rl-section-meta">${getModeLabel(snap.mode)}</span>
            </div>
            ${renderLeaderboardTowerHtml(entries, this.submittedEntryId, 'compact')}
            ${localSaveNoticeHtml('results')}
          </div>
        </div>

        <div class="rl-results-footer">
          <div class="rl-footer-hints">
            <span><kbd>${this.keyHint('← / →', 'D-PAD')}</kbd> + <kbd>${this.keyHint('ENTER', 'A')}</kbd> SELECT</span>
            <span><kbd>${this.keyHint('ESC', 'B')}</kbd> CLOSE</span>
          </div>
          <div class="rl-actions-row">
            <button type="button" class="rl-btn rl-btn-blue ${this.focusedResultsAction === 'restart' ? 'rl-focused' : ''}" data-res-restart>
              <span>RACE AGAIN</span><span class="rl-btn-key">${this.keyHint('R', 'X')}</span>
            </button>
            <button type="button" class="rl-btn rl-btn-amber ${this.focusedResultsAction === 'next' ? 'rl-focused' : ''}" data-res-next>
              <span>NEXT TRACK</span><span class="rl-btn-key">${this.keyHint('N', 'Y')}</span>
            </button>
            <button type="button" class="rl-btn rl-btn-ghost ${this.focusedResultsAction === 'tracks' ? 'rl-focused' : ''}" data-res-tracks>
              <span>TRACKS</span><span class="rl-btn-key">${this.keyHint('T', 'START')}</span>
            </button>
          </div>
        </div>
        ${duplicatePopupHtml}
      </div>
    `;

    const dupInput = this.modalBackdrop.querySelector<HTMLInputElement>('#rl-dup-tag-input');
    const tagInput = this.modalBackdrop.querySelector<HTMLInputElement>('#rl-tag-input');
    if (dupInput) {
      if (this.inputDevice === 'keyboard') {
        dupInput.focus();
        dupInput.setSelectionRange(dupInput.value.length, dupInput.value.length);
      }
      dupInput.addEventListener('input', () => {
        if (this.duplicatePrompt) {
          this.duplicatePrompt.renameInput = dupInput.value;
          this.duplicatePrompt.error = '';
        }
      });
      dupInput.addEventListener('click', () => {
        if (this.inputDevice === 'gamepad') {
          this.openOsk('dup-rename');
        }
      });
      dupInput.addEventListener('keydown', (event) => {
        if (event.code === 'Escape') {
          event.preventDefault();
          this.duplicatePrompt = null;
          this.renderResultsModal();
        }
      });
    } else if (tagInput) {
      if (this.inputDevice === 'keyboard') {
        tagInput.focus();
        tagInput.select();
      }
      tagInput.addEventListener('input', () => {
        this.lastTag = tagInput.value;
        this.tagError = '';
      });
      tagInput.addEventListener('click', () => {
        if (this.inputDevice === 'gamepad') {
          this.openOsk('results-tag');
        }
      });
    }

    this.modalBackdrop.querySelector('[data-osk-trigger="results-tag"]')?.addEventListener('click', () => {
      this.openOsk('results-tag');
    });
    this.modalBackdrop.querySelector('[data-osk-trigger="dup-rename"]')?.addEventListener('click', () => {
      this.openOsk('dup-rename');
    });

    this.modalBackdrop.querySelector('[data-dup-confirm]')?.addEventListener('click', () => {
      if (this.duplicatePrompt) {
        this.commitTagScore(this.duplicatePrompt.proposedTag);
      }
    });
    this.modalBackdrop.querySelector<HTMLFormElement>('[data-dup-rename-form]')?.addEventListener('submit', (event) => {
      event.preventDefault();
      this.submitDuplicateRename();
    });
    this.modalBackdrop.querySelector('[data-dup-cancel]')?.addEventListener('click', () => {
      this.duplicatePrompt = null;
      this.renderResultsModal();
    });

    this.modalBackdrop.querySelector<HTMLFormElement>('[data-tag-form]')?.addEventListener('submit', (event) => {
      event.preventDefault();
      this.submitCurrentTag();
    });

    this.modalBackdrop.querySelector('[data-res-restart]')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onRestart();
    });
    this.modalBackdrop.querySelector('[data-res-next]')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onNextTrack();
    });
    this.modalBackdrop.querySelector('[data-res-tracks]')?.addEventListener('click', () => {
      this.openTracks(snap.trackId, snap.mode);
    });
    this.scheduleFitActiveModal();
  }

  private renderDuplicatePopupHtml(
    prompt: DuplicateNamePromptState,
    snap: SimulationSnapshot,
  ): string {
    const newScore = Math.max(0, Math.round(snap.scoreBreakdown.totalPoints));
    const newTime = Math.max(0, Number(snap.finishTimeSeconds.toFixed(2)));
    const newFinished = snap.runStatus === 'finished';
    const existing = prompt.existingEntry;
    const willUpdate = isBetterRun(
      { score: newScore, timeSeconds: newTime, finished: newFinished },
      existing,
    );

    const delta = newScore - existing.score;
    const outcomePill = willUpdate
      ? `<span class="rl-dup-pill is-higher">${delta > 0 ? `+${delta.toLocaleString()} PTS · WILL UPDATE` : 'FASTER TIME · WILL UPDATE'}</span>`
      : `<span class="rl-dup-pill is-lower">LOWER SCORE · WILL KEEP BEST</span>`;

    const explanation = willUpdate
      ? `Is this you? Confirm to update <strong>${escapeHtml(prompt.proposedTag)}</strong>'s scoreboard entry to <strong>${newScore.toLocaleString()} PTS</strong>. Different player? Change your name or add a last name below so neither score is overwritten.`
      : `Is this you? <strong>${escapeHtml(prompt.proposedTag)}</strong> already has a higher score (<strong>${existing.score.toLocaleString()} PTS</strong>), so confirming will keep it unchanged. Different player? Change your name or add a last name below to save your own score.`;

    const confirmBtnText = willUpdate
      ? `YES, UPDATE TO ${newScore.toLocaleString()} PTS`
      : `YES, KEEP ${existing.score.toLocaleString()} PTS`;

    return `
      <div class="rl-dup-overlay" role="dialog" aria-modal="true" aria-label="Confirm duplicate player name">
        <div class="rl-dup-dialog">
          <div class="rl-dup-head">
            <div>
              <div class="rl-kicker">DUPLICATE PLAYER NAME</div>
              <h3 class="rl-dup-title">"${escapeHtml(prompt.proposedTag)}" IS ALREADY ON THE BOARD</h3>
            </div>
            ${outcomePill}
          </div>

          <div class="rl-dup-compare">
            <div class="rl-dup-card">
              <span class="rl-dup-card-label">EXISTING SCORE</span>
              <span class="rl-dup-card-score">${existing.score.toLocaleString()} <small>PTS</small></span>
              <span class="rl-dup-card-time">${existing.finished ? `${existing.timeSeconds.toFixed(2)}s` : 'DNF'}</span>
            </div>
            <div class="rl-dup-arrow">→</div>
            <div class="rl-dup-card ${willUpdate ? 'is-better' : 'is-lower'}">
              <span class="rl-dup-card-label">YOUR NEW RUN</span>
              <span class="rl-dup-card-score">${newScore.toLocaleString()} <small>PTS</small></span>
              <span class="rl-dup-card-time">${newFinished ? `${newTime.toFixed(2)}s` : 'DNF'}</span>
            </div>
          </div>

          <p class="rl-dup-copy">${explanation}</p>

          <div class="rl-dup-confirm-row">
            <button type="button" class="rl-btn ${willUpdate ? 'rl-btn-amber' : 'rl-btn-blue'} ${prompt.focusedAction === 'confirm' ? 'rl-focused' : ''}" data-dup-confirm>
              <span>${confirmBtnText}</span>
            </button>
          </div>

          <div class="rl-dup-divider"><span>OR USE A DIFFERENT NAME</span></div>

          <form class="rl-dup-rename-form ${prompt.error ? 'has-error' : ''}" data-dup-rename-form>
            <label class="rl-dup-rename-label ${prompt.error ? 'is-error' : ''}" for="rl-dup-tag-input">
              ${prompt.error ? escapeHtml(prompt.error) : `CHANGE NAME OR ADD LAST NAME / INITIAL (MAX ${MAX_PLAYER_NAME_LENGTH})`}
            </label>
            <div class="rl-dup-rename-controls">
              <div class="rl-tag-input-wrap rl-dup-input-wrap ${prompt.focusedAction === 'renameInput' ? 'rl-focused' : ''}" data-dup-tag-wrap>
                <input id="rl-dup-tag-input" class="rl-tag-input rl-dup-input" type="text" maxlength="${MAX_PLAYER_NAME_LENGTH}" placeholder="E.G. ALEX M" value="${escapeHtml(prompt.renameInput)}" autocomplete="off" spellcheck="false" />
                ${this.renderOskTriggerButton('dup-rename')}
              </div>
              <button type="submit" class="rl-btn rl-btn-blue ${prompt.focusedAction === 'rename' ? 'rl-focused' : ''}" data-dup-rename>
                <span>SAVE NEW NAME</span>
              </button>
            </div>
          </form>

          <div class="rl-dup-footer">
            <span class="rl-dup-hint"><kbd>${this.keyHint('← / →', 'D-PAD')}</kbd> + <kbd>${this.keyHint('ENTER', 'A')}</kbd> SELECT · <kbd>${this.keyHint('ESC', 'B')}</kbd> BACK</span>
            <button type="button" class="rl-btn rl-btn-ghost ${prompt.focusedAction === 'cancel' ? 'rl-focused' : ''}" data-dup-cancel>
              <span>CANCEL</span><span class="rl-btn-key">${this.keyHint('ESC', 'B')}</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private renderOskTriggerButton(target: OskTargetId): string {
    const title = 'Open on-screen keyboard';
    const badge = this.inputDevice === 'gamepad' ? '<span class="rl-kb-btn-key">A</span>' : '';
    return `
      <button type="button" class="rl-kb-btn" data-osk-trigger="${target}" title="${title}" aria-label="${title}">
        <svg class="rl-kb-icon" viewBox="0 0 20 14" fill="none" aria-hidden="true">
          <rect x="1" y="1" width="18" height="12" rx="2.5" stroke="currentColor" stroke-width="1.5" />
          <rect x="3.5" y="3.5" width="2" height="2" rx="0.4" fill="currentColor" />
          <rect x="6.5" y="3.5" width="2" height="2" rx="0.4" fill="currentColor" />
          <rect x="9.5" y="3.5" width="2" height="2" rx="0.4" fill="currentColor" />
          <rect x="12.5" y="3.5" width="2" height="2" rx="0.4" fill="currentColor" />
          <rect x="15.5" y="3.5" width="1.5" height="2" rx="0.4" fill="currentColor" />
          <rect x="3.5" y="6.5" width="2" height="2" rx="0.4" fill="currentColor" />
          <rect x="6.5" y="6.5" width="2" height="2" rx="0.4" fill="currentColor" />
          <rect x="9.5" y="6.5" width="2" height="2" rx="0.4" fill="currentColor" />
          <rect x="12.5" y="6.5" width="4.5" height="2" rx="0.4" fill="currentColor" />
          <rect x="5.5" y="9.5" width="9" height="1.8" rx="0.6" fill="currentColor" />
        </svg>
        ${badge}
      </button>
    `;
  }

  private openOsk(target: OskTargetId): void {
    const config: Record<OskTargetId, { title: string; placeholder: string; maxLength: number }> = {
      'results-tag': {
        title: 'PLAYER NAME',
        placeholder: 'ENTER YOUR NAME',
        maxLength: MAX_PLAYER_NAME_LENGTH,
      },
      'dup-rename': {
        title: 'DIFFERENT PLAYER NAME',
        placeholder: 'E.G. ALEX M',
        maxLength: MAX_PLAYER_NAME_LENGTH,
      },
      'clear-all': {
        title: 'TYPE "DELETE" TO CONFIRM',
        placeholder: 'DELETE',
        maxLength: 12,
      },
    };
    const cfg = config[target];
    this.osk = {
      target,
      title: cfg.title,
      placeholder: cfg.placeholder,
      maxLength: cfg.maxLength,
      cursor: { ...DEFAULT_OSK_CURSOR },
    };
    // Blur native input so controller/arrow keys drive the OSK cleanly
    const active = document.activeElement;
    if (active instanceof HTMLElement) {
      active.blur();
    }
    this.mountOskOverlay();
  }

  private closeOsk(moveFocusToAction: boolean): void {
    const prev = this.osk;
    this.osk = null;
    this.modalBackdrop.querySelector('.rl-osk-overlay')?.remove();
    if (!prev) return;

    if (moveFocusToAction) {
      if (prev.target === 'results-tag') {
        this.focusedResultsAction = this.getOskValue(prev.target).trim() ? 'save' : 'tagInput';
        this.syncResultsFocus();
      } else if (prev.target === 'dup-rename' && this.duplicatePrompt) {
        this.duplicatePrompt.focusedAction = 'rename';
        this.syncDuplicatePromptFocus();
      } else if (prev.target === 'clear-all' && this.clearAllPrompt) {
        if (this.clearAllPrompt.input.trim() === 'DELETE') {
          this.submitClearAll();
        }
      }
    }
  }

  private getOskInputElement(target: OskTargetId): HTMLInputElement | null {
    const idMap: Record<OskTargetId, string> = {
      'results-tag': '#rl-tag-input',
      'dup-rename': '#rl-dup-tag-input',
      'clear-all': '#rl-clear-confirm-input',
    };
    return this.modalBackdrop.querySelector<HTMLInputElement>(idMap[target]);
  }

  private getOskValue(target: OskTargetId): string {
    const input = this.getOskInputElement(target);
    if (input) return input.value;
    if (target === 'results-tag') return this.lastTag;
    if (target === 'dup-rename') return this.duplicatePrompt?.renameInput ?? '';
    return this.clearAllPrompt?.input ?? '';
  }

  private setOskValue(target: OskTargetId, nextValue: string): void {
    const input = this.getOskInputElement(target);
    if (input) {
      input.value = nextValue;
    }
    if (target === 'results-tag') {
      this.lastTag = nextValue;
      this.tagError = '';
      const bar = this.modalBackdrop.querySelector('.rl-qualify-bar');
      bar?.classList.remove('has-error');
      const sub = this.modalBackdrop.querySelector('.rl-qualify-sub');
      if (sub) {
        sub.classList.remove('is-error');
        sub.textContent = `PLAYER NAME · MAX ${MAX_PLAYER_NAME_LENGTH}`;
      }
    } else if (target === 'dup-rename' && this.duplicatePrompt) {
      this.duplicatePrompt.renameInput = nextValue;
      this.duplicatePrompt.error = '';
    } else if (target === 'clear-all' && this.clearAllPrompt) {
      this.clearAllPrompt.input = nextValue;
      this.clearAllPrompt.error = '';
      const btn = this.modalBackdrop.querySelector<HTMLButtonElement>('[data-clear-confirm]');
      if (btn) btn.disabled = nextValue.trim() !== 'DELETE';
    }
  }

  private handleOskAction(action: GamepadAction): boolean {
    const osk = this.osk;
    if (!osk) return false;

    if (action === 'navLeft' || action === 'prevTab') {
      osk.cursor = moveOskCursor(osk.cursor, 'left');
      this.syncOskFocus();
      this.callbacks.onUiCue?.('uiNav');
      return true;
    }
    if (action === 'navRight' || action === 'nextTab') {
      osk.cursor = moveOskCursor(osk.cursor, 'right');
      this.syncOskFocus();
      this.callbacks.onUiCue?.('uiNav');
      return true;
    }
    if (action === 'navUp') {
      osk.cursor = moveOskCursor(osk.cursor, 'up');
      this.syncOskFocus();
      this.callbacks.onUiCue?.('uiNav');
      return true;
    }
    if (action === 'navDown') {
      osk.cursor = moveOskCursor(osk.cursor, 'down');
      this.syncOskFocus();
      this.callbacks.onUiCue?.('uiNav');
      return true;
    }
    if (action === 'confirm') {
      this.pressOskKey(getOskKey(osk.cursor));
      return true;
    }
    if (action === 'restart') {
      // X button shortcut: Backspace
      this.pressOskKey({ id: 'backspace', label: '⌫ DEL', action: 'backspace', span: 2, tone: 'action' });
      return true;
    }
    if (action === 'mode') {
      // Y button shortcut: Space
      this.pressOskKey({ id: 'space', label: 'SPACE', action: 'space', span: 4, tone: 'action' });
      return true;
    }
    if (action === 'tracks') {
      // Start button shortcut: Done
      this.callbacks.onUiCue?.('uiConfirm');
      this.closeOsk(true);
      return true;
    }
    if (action === 'back') {
      this.callbacks.onUiCue?.('uiBack');
      this.closeOsk(false);
      return true;
    }
    return true;
  }

  private pressOskKey(key: OskKey): void {
    const osk = this.osk;
    if (!osk) return;
    const current = this.getOskValue(osk.target);
    const result = applyOskKey(current, key, osk.maxLength);
    if (result.done) {
      this.callbacks.onUiCue?.('uiConfirm');
      this.closeOsk(true);
      return;
    }
    if (result.changed) {
      this.setOskValue(osk.target, result.value);
      this.syncOskDom();
      this.callbacks.onUiCue?.(key.action === 'clear' || key.action === 'backspace' ? 'uiBack' : 'uiNav');
    } else {
      this.callbacks.onUiCue?.('uiBack');
    }
  }

  private mountOskOverlay(): void {
    const osk = this.osk;
    const modal = this.modalBackdrop.querySelector<HTMLElement>('.rl-modal');
    if (!osk || !modal) return;

    modal.querySelector('.rl-osk-overlay')?.remove();

    const rowsHtml = OSK_ROWS.map((row, rowIdx) => row.map((key, colIdx) => {
      const isFocused = osk.cursor.row === rowIdx && osk.cursor.col === colIdx;
      const toneClass = key.tone && key.tone !== 'default' ? `is-${key.tone}` : '';
      return `
        <button
          type="button"
          class="rl-osk-key ${toneClass} ${isFocused ? 'rl-focused' : ''}"
          style="grid-column: span ${key.span};"
          data-osk-row="${rowIdx}"
          data-osk-col="${colIdx}"
        >${escapeHtml(key.label)}</button>
      `;
    }).join('')).join('');

    const hintsHtml = this.inputDevice === 'gamepad'
      ? `
        <span><kbd>D-PAD</kbd> MOVE</span>
        <span><kbd>A</kbd> TYPE</span>
        <span><kbd>X</kbd> DEL</span>
        <span><kbd>Y</kbd> SPACE</span>
        <span><kbd>START</kbd> DONE</span>
        <span><kbd>B</kbd> CLOSE</span>
      `
      : `
        <span><kbd>HOVER / CLICK</kbd> KEYS</span>
        <span><kbd>↑↓←→</kbd> MOVE</span>
        <span><kbd>ENTER</kbd> TYPE</span>
        <span><kbd>ESC</kbd> CLOSE</span>
      `;

    const overlayEl = document.createElement('div');
    overlayEl.className = 'rl-osk-overlay';
    overlayEl.setAttribute('role', 'dialog');
    overlayEl.setAttribute('aria-modal', 'true');
    overlayEl.setAttribute('aria-label', `On-screen keyboard for ${osk.title}`);
    overlayEl.innerHTML = `
      <div class="rl-osk-panel">
        <div class="rl-osk-head">
          <div class="rl-osk-head-left">
            <span class="rl-osk-kicker">${escapeHtml(osk.title)}</span>
            <span class="rl-osk-count" data-osk-count></span>
          </div>
          <button type="button" class="rl-osk-close" data-osk-close aria-label="Close on-screen keyboard">
            <span>CLOSE</span><span class="rl-btn-key">${this.keyHint('ESC', 'B')}</span>
          </button>
        </div>
        <div class="rl-osk-preview" data-osk-preview></div>
        <div class="rl-osk-grid">${rowsHtml}</div>
        <div class="rl-osk-hints">${hintsHtml}</div>
      </div>
    `;

    overlayEl.addEventListener('click', (event) => {
      if (event.target === overlayEl) {
        this.callbacks.onUiCue?.('uiBack');
        this.closeOsk(false);
      }
    });
    overlayEl.querySelector('[data-osk-close]')?.addEventListener('click', () => {
      this.callbacks.onUiCue?.('uiBack');
      this.closeOsk(false);
    });
    overlayEl.querySelectorAll<HTMLButtonElement>('.rl-osk-key').forEach((btn) => {
      const row = Number(btn.dataset.oskRow);
      const col = Number(btn.dataset.oskCol);
      btn.addEventListener('mouseenter', () => {
        if (!this.osk) return;
        this.osk.cursor = { row, col };
        this.syncOskFocus();
      });
      btn.addEventListener('click', () => {
        if (!this.osk) return;
        this.osk.cursor = { row, col };
        this.syncOskFocus();
        this.pressOskKey(getOskKey(this.osk.cursor));
      });
    });

    modal.appendChild(overlayEl);
    this.syncOskDom();
  }

  private syncOskDom(): void {
    const osk = this.osk;
    if (!osk) return;
    const value = this.getOskValue(osk.target);
    const countEl = this.modalBackdrop.querySelector<HTMLElement>('[data-osk-count]');
    if (countEl) {
      countEl.textContent = `${value.length} / ${osk.maxLength}`;
    }
    const previewEl = this.modalBackdrop.querySelector<HTMLElement>('[data-osk-preview]');
    if (previewEl) {
      if (value.length > 0) {
        previewEl.innerHTML = `<span class="rl-osk-value">${escapeHtml(value)}</span><span class="rl-osk-caret"></span>`;
      } else {
        previewEl.innerHTML = `<span class="rl-osk-caret"></span><span class="rl-osk-placeholder">${escapeHtml(osk.placeholder)}</span>`;
      }
    }
  }

  private syncOskFocus(): void {
    const osk = this.osk;
    if (!osk) return;
    this.modalBackdrop.querySelectorAll<HTMLButtonElement>('.rl-osk-key').forEach((btn) => {
      const row = Number(btn.dataset.oskRow);
      const col = Number(btn.dataset.oskCol);
      btn.classList.toggle('rl-focused', row === osk.cursor.row && col === osk.cursor.col);
    });
  }
}

function renderLeaderboardTowerHtml(
  entries: readonly LeaderboardEntry[],
  highlightId: string | null,
  variant: 'full' | 'compact',
): string {
  if (entries.length === 0) {
    return `<div class="rl-empty">NO STANDINGS YET — COMPLETE A RUN TO CLAIM P1</div>`;
  }

  const visibleEntries = entries.slice(0, LEADERBOARD_DISPLAY_LIMIT);
  const topScore = Math.max(1, visibleEntries[0]?.score ?? 1);

  if (variant === 'full') {
    const podium = visibleEntries.slice(0, 3);
    const rest = visibleEntries.slice(3, LEADERBOARD_DISPLAY_LIMIT);

    const podiumHtml = podium.map((entry, idx) => {
      const rank = idx + 1;
      const isHighlight = highlightId !== null && entry.id === highlightId;
      const posStr = String(rank).padStart(2, '0');
      return `
        <div class="rl-podium-card rl-podium-${rank} ${isHighlight ? 'is-highlight' : ''}">
          <div class="rl-podium-head">
            <span class="rl-podium-pos">P${posStr}</span>
            <span class="rl-podium-time ${entry.finished ? '' : 'is-dnf'}">${entry.finished ? `${entry.timeSeconds.toFixed(2)}s` : 'DNF'}</span>
          </div>
          <div class="rl-podium-tag">${escapeHtml(entry.tag)}</div>
          <div class="rl-podium-score">${entry.score.toLocaleString()}<span>PTS</span></div>
        </div>
      `;
    }).join('');

    const restRowsHtml = rest.map((entry, idx) => {
      const rank = idx + 4;
      const isHighlight = highlightId !== null && entry.id === highlightId;
      const barPct = Math.max(8, Math.round((entry.score / topScore) * 100));
      return renderTowerRowHtml(entry, rank, barPct, isHighlight);
    }).join('');

    return `
      <div class="rl-lb-full">
        <div class="rl-podium-grid">${podiumHtml}</div>
        ${rest.length > 0 ? `<div class="rl-tower-list">${restRowsHtml}</div>` : ''}
      </div>
    `;
  }

  const compactRowsHtml = visibleEntries.map((entry, idx) => {
    const rank = idx + 1;
    const isHighlight = highlightId !== null && entry.id === highlightId;
    const barPct = Math.max(10, Math.round((entry.score / topScore) * 100));
    return renderTowerRowHtml(entry, rank, barPct, isHighlight);
  }).join('');

  return `<div class="rl-tower-list is-compact">${compactRowsHtml}</div>`;
}

function renderTowerRowHtml(
  entry: LeaderboardEntry,
  rank: number,
  barPct: number,
  isHighlight: boolean,
): string {
  const posStr = String(rank).padStart(2, '0');
  const posClass = rank === 1 ? 'is-p1' : rank === 2 ? 'is-p2' : rank === 3 ? 'is-p3' : '';
  return `
    <div class="rl-tower-row ${posClass} ${isHighlight ? 'is-highlight' : ''}">
      <div class="rl-tower-bar" style="width:${barPct}%"></div>
      <span class="rl-tower-pos">${posStr}</span>
      <span class="rl-tower-tag">${escapeHtml(entry.tag)}</span>
      <span class="rl-tower-score">${entry.score.toLocaleString()}</span>
      <span class="rl-tower-time ${entry.finished ? '' : 'is-dnf'}">${entry.finished ? `${entry.timeSeconds.toFixed(2)}s` : 'DNF'}</span>
    </div>
  `;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderChip(chip: SummaryChip): string {
  const tone = chip.tone === 'good' ? 'is-good' : chip.tone === 'warn' ? 'is-warn' : '';
  return `<div class="rl-chip ${tone}"><span class="rl-chip-val">${escapeHtml(chip.value)}</span><span class="rl-chip-label">${escapeHtml(chip.label)}</span></div>`;
}
