import brandLogoUrl from '../assets/svg/brand-logo.svg';
import { DETAILED_SPONSORS, SPONSORS } from '../assets/manifest';
import { getModeLabel } from '../config';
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

export type OverlayScreen = 'none' | 'attract' | 'tracks' | 'leaderboard' | 'results';

type ResultsActionId = 'save' | 'restart' | 'next' | 'tracks';
type DuplicatePromptActionId = 'confirm' | 'rename' | 'cancel';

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
  onUiCue?: (cue: 'uiNav' | 'uiConfirm' | 'uiBack' | 'uiMode') => void;
}

export class OverlayUI {
  private readonly root: HTMLDivElement;
  private readonly quickBar: HTMLDivElement;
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
  private focusedTrackIndex = 0;
  private focusedResultsAction: ResultsActionId = 'restart';
  private lastResultSnapshot: SimulationSnapshot | null = null;
  private submittedEntryId: string | null = null;
  private submittedIsRecord = false;
  private submittedRank = -1;
  private submittedStatus: AddEntryStatus | null = null;
  private duplicatePrompt: DuplicateNamePromptState | null = null;
  private clearAllPrompt: ClearAllPromptState | null = null;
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
    this.renderQuickBar();
    this.quickBar.addEventListener('click', (event) => {
      const target = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-action]');
      if (!target) return;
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

  setInputDevice(device: InputDevice): void {
    if (this.inputDevice === device) return;
    this.inputDevice = device;
    this.renderQuickBar();
    if (this.isTypingInInput()) return;
    if (this.screen === 'tracks') {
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

  setAudioMuted(muted: boolean): void {
    if (this.audioMuted === muted) return;
    this.audioMuted = muted;
    this.renderQuickBar();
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

  openTracks(currentTrackId: TrackId, currentMode: RideMode): void {
    this.activeTrackId = currentTrackId;
    this.activeMode = currentMode;
    const idx = TRACKS.findIndex((t) => t.id === currentTrackId);
    this.focusedTrackIndex = idx >= 0 ? idx : 0;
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
    this.tagError = '';
    this.focusedResultsAction = 'restart';
    this.screen = 'results';
    this.attractLayer.classList.add('hidden');
    this.attractLayer.replaceChildren();
    this.quickBar.classList.remove('hidden');
    this.renderResultsModal();
  }

  handleAction(action: GamepadAction): boolean {
    let handled = false;
    if (this.screen === 'tracks') handled = this.handleTracksAction(action);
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
    const boardKey = this.keyHint('L', 'VIEW');
    const soundKey = this.keyHint('U', 'R3');
    const soundLabel = this.audioMuted ? 'MUTED' : 'SFX';
    this.quickBar.innerHTML = `
      <button type="button" class="rl-mini-trigger" data-action="tracks"><span class="rl-keycap">${tracksKey}</span><span>TRACKS</span></button>
      <button type="button" class="rl-mini-trigger" data-action="leaderboard"><span class="rl-keycap">${boardKey}</span><span>BOARD</span></button>
      <button type="button" class="rl-mini-trigger ${this.audioMuted ? 'is-muted' : ''}" data-action="mute"><span class="rl-keycap">${soundKey}</span><span>${soundLabel}</span></button>
    `;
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
      if (actions.includes('save')) {
        this.focusedResultsAction = this.focusedResultsAction === 'save' ? 'restart' : 'save';
      } else {
        const idx = actions.indexOf(this.focusedResultsAction);
        const delta = action === 'navDown' ? 1 : -1;
        this.focusedResultsAction = actions[(idx + delta + actions.length) % actions.length];
      }
      this.syncResultsFocus();
      return true;
    }
    if (action === 'confirm') {
      if (this.focusedResultsAction === 'save') {
        this.submitCurrentTag();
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
      ? ['save', 'restart', 'next', 'tracks']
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
          <span class="rl-attract-input-pill"><span class="rl-attract-input-dot"></span>CONTROLLER READY</span>
          <span class="rl-attract-input-sep">+</span>
          <span class="rl-attract-input-pill"><span class="rl-attract-input-dot"></span>KEYBOARD READY</span>
        </div>
        <div class="rl-attract-sponsors-panel" aria-label="Event sponsors">
          <div class="rl-attract-sponsors-head">
            <span class="rl-attract-sponsors-line"></span>
            <span class="rl-attract-sponsors-kicker">${escapeHtml(DETAILED_SPONSORS.title)}</span>
            <span class="rl-attract-sponsors-line"></span>
          </div>
          <div class="rl-attract-sponsors">${sponsorsHtml}</div>
        </div>
      </div>
    `;
    this.fitAttractLayer();
  }

  private handleDuplicatePromptAction(action: GamepadAction): boolean {
    const prompt = this.duplicatePrompt;
    if (!prompt) return false;

    const actions: DuplicatePromptActionId[] = ['confirm', 'rename', 'cancel'];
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
      clearInput.focus();
      clearInput.addEventListener('input', () => {
        if (!this.clearAllPrompt) return;
        this.clearAllPrompt.input = clearInput.value;
        this.clearAllPrompt.error = '';
        const matches = clearInput.value.trim() === 'DELETE';
        if (clearConfirmBtn) clearConfirmBtn.disabled = !matches;
      });
      clearInput.addEventListener('keydown', (event) => {
        if (event.code === 'Escape') {
          event.preventDefault();
          this.clearAllPrompt = null;
          this.renderLeaderboardModal();
        }
      });
    }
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
              <input id="rl-clear-confirm-input" class="rl-tag-input rl-dup-input" type="text" maxlength="12" placeholder="DELETE" value="${escapeHtml(prompt.input)}" autocomplete="off" spellcheck="false" />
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
          <div class="rl-qualify-copy">
            <span class="rl-qualify-kicker">TOP ${LEADERBOARD_DISPLAY_LIMIT} QUALIFIER</span>
            <label class="rl-qualify-sub ${this.tagError ? 'is-error' : ''}" for="rl-tag-input">${this.tagError ? escapeHtml(this.tagError) : `PLAYER NAME (MAX ${MAX_PLAYER_NAME_LENGTH})`}</label>
          </div>
          <div class="rl-qualify-controls">
            <input id="rl-tag-input" class="rl-tag-input" type="text" maxlength="${MAX_PLAYER_NAME_LENGTH}" placeholder="YOUR NAME" value="${escapeHtml(prefillTag)}" autocomplete="off" spellcheck="false" />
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
      dupInput.focus();
      dupInput.setSelectionRange(dupInput.value.length, dupInput.value.length);
      dupInput.addEventListener('input', () => {
        if (this.duplicatePrompt) {
          this.duplicatePrompt.renameInput = dupInput.value;
          this.duplicatePrompt.error = '';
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
      tagInput.focus();
      tagInput.select();
    }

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
              <input id="rl-dup-tag-input" class="rl-tag-input rl-dup-input" type="text" maxlength="${MAX_PLAYER_NAME_LENGTH}" placeholder="E.G. ALEX M" value="${escapeHtml(prompt.renameInput)}" autocomplete="off" spellcheck="false" />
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
