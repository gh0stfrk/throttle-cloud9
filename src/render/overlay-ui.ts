import brandLogoUrl from '../assets/svg/brand-logo.svg';
import { getTrack, TRACKS, type TrackId } from '../sim/course';
import type { RideMode } from '../sim/input';
import type { SimulationSnapshot } from '../sim/sim';
import type { GamepadAction } from '../platform/gamepad-actions';
import type { LeaderboardEntry, LeaderboardStore } from '../platform/leaderboard';
import { computeModalFitScale, computeUiScale, LEADERBOARD_DISPLAY_LIMIT } from './modal-layout';

export type OverlayScreen = 'none' | 'tracks' | 'leaderboard' | 'results';

type ResultsActionId = 'save' | 'restart' | 'next' | 'tracks';

export interface OverlayCallbacks {
  onRestart: () => void;
  onSelectTrack: (trackId: TrackId) => void;
  onNextTrack: () => void;
  onToggleMode: () => void;
  onClose: () => void;
  onToggleMute?: () => boolean;
  onUiCue?: (cue: 'uiNav' | 'uiConfirm' | 'uiBack' | 'uiMode') => void;
}

export class OverlayUI {
  private readonly root: HTMLDivElement;
  private readonly quickBar: HTMLDivElement;
  private readonly modalBackdrop: HTMLDivElement;
  private readonly leaderboard: LeaderboardStore;
  private readonly callbacks: OverlayCallbacks;

  private screen: OverlayScreen = 'none';
  private activeTrackId: TrackId = TRACKS[0].id;
  private activeMode: RideMode = 'rookie';
  private gamepadConnected = false;
  private audioMuted = false;
  private focusedTrackIndex = 0;
  private focusedResultsAction: ResultsActionId = 'restart';
  private lastResultSnapshot: SimulationSnapshot | null = null;
  private submittedEntryId: string | null = null;
  private submittedIsRecord = false;
  private submittedRank = -1;
  private lastTag = 'PLY';
  private fitRafId: number | null = null;
  private readonly handleViewportResize = (): void => {
    this.fitQuickBar();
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

    this.modalBackdrop = document.createElement('div');
    this.modalBackdrop.className = 'throttle-modal-backdrop hidden';

    this.root.append(this.quickBar, this.modalBackdrop);
    parent.appendChild(this.root);
    this.fitQuickBar();

    window.addEventListener('resize', this.handleViewportResize);
    window.visualViewport?.addEventListener('resize', this.handleViewportResize);
  }

  get currentScreen(): OverlayScreen {
    return this.screen;
  }

  isOpen(): boolean {
    return this.screen !== 'none';
  }

  isTypingInInput(): boolean {
    const active = document.activeElement;
    return active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
  }

  setGamepadConnected(connected: boolean): void {
    if (this.gamepadConnected === connected) return;
    this.gamepadConnected = connected;
    this.renderQuickBar();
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
    if (this.fitRafId !== null) {
      cancelAnimationFrame(this.fitRafId);
      this.fitRafId = null;
    }
    this.modalBackdrop.classList.add('hidden');
    this.modalBackdrop.replaceChildren();
    if (wasOpen) {
      this.callbacks.onClose();
    }
  }

  private fitQuickBar(): void {
    const viewportWidth = this.root.clientWidth || window.innerWidth;
    const viewportHeight = this.root.clientHeight || window.innerHeight;
    const uiScale = computeUiScale(viewportWidth, viewportHeight);
    this.quickBar.style.transform = `scale(${uiScale.toFixed(4)})`;
    this.quickBar.dataset.uiScale = uiScale.toFixed(4);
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
    this.renderTracksModal();
  }

  openLeaderboard(trackId: TrackId, mode: RideMode): void {
    this.activeTrackId = trackId;
    this.activeMode = mode;
    this.screen = 'leaderboard';
    this.renderLeaderboardModal();
  }

  openResults(snapshot: SimulationSnapshot): void {
    this.activeTrackId = snapshot.trackId;
    this.activeMode = snapshot.mode;
    this.lastResultSnapshot = snapshot;
    this.submittedEntryId = null;
    this.submittedIsRecord = false;
    this.submittedRank = -1;
    this.focusedResultsAction = 'restart';
    this.screen = 'results';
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
    const tracksKey = this.gamepadConnected ? 'START' : 'T';
    const boardKey = this.gamepadConnected ? 'VIEW' : 'L';
    const soundLabel = this.audioMuted ? 'MUTED' : 'SFX';
    this.quickBar.innerHTML = `
      <button type="button" class="rl-mini-trigger" data-action="tracks"><span class="rl-keycap">${tracksKey}</span><span>TRACKS</span></button>
      <button type="button" class="rl-mini-trigger" data-action="leaderboard"><span class="rl-keycap">${boardKey}</span><span>BOARD</span></button>
      <button type="button" class="rl-mini-trigger ${this.audioMuted ? 'is-muted' : ''}" data-action="mute"><span class="rl-keycap">U</span><span>${soundLabel}</span></button>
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

  private submitCurrentTag(): void {
    const snap = this.lastResultSnapshot;
    if (!snap || this.submittedEntryId) return;
    const tagInput = this.modalBackdrop.querySelector<HTMLInputElement>('#rl-tag-input');
    const rawTag = tagInput?.value ?? this.lastTag;
    this.lastTag = rawTag.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'PLY';
    const result = this.leaderboard.addEntry({
      tag: this.lastTag,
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
              <div class="rl-kicker">SELECT CIRCUIT · ${this.activeMode.toUpperCase()}</div>
              <h2 class="rl-title">RACE TRACKS</h2>
            </div>
          </div>
          <div class="rl-header-actions">
            <button type="button" class="rl-close-btn rl-mode-btn" data-toggle-mode>${this.activeMode.toUpperCase()} <span class="rl-btn-key">Y / M</span></button>
            <button type="button" class="rl-close-btn" data-close>CLOSE <span class="rl-btn-key">B / ESC</span></button>
          </div>
        </div>
        <div class="rl-track-grid">${cardsHtml}</div>
        <div class="rl-modal-hints">
          <span><kbd>D-PAD</kbd> MOVE</span>
          <span><kbd>A</kbd> SELECT</span>
          <span><kbd>Y</kbd> MODE</span>
          <span><kbd>X</kbd> RESTART</span>
          <span><kbd>B</kbd> CLOSE</span>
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
    const activeTrack = getTrack(this.activeTrackId);
    const trackTabs = TRACKS.map((track) => `
      <button type="button" class="rl-tab ${track.id === this.activeTrackId ? 'active rl-focused' : ''}" data-lb-track="${track.id}">
        <span>${escapeHtml(track.name)}</span>
      </button>
    `).join('');

    const modeTabs = (['rookie', 'pro'] as const).map((mode) => `
      <button type="button" class="rl-tab rl-tab-mode ${mode === this.activeMode ? 'active' : ''}" data-lb-mode="${mode}">
        <span>${mode.toUpperCase()}</span>
      </button>
    `).join('');

    this.modalBackdrop.classList.remove('hidden');
    this.modalBackdrop.innerHTML = `
      <div class="rl-modal rl-modal-leaderboard">
        <div class="rl-brand-bar">
          <div class="rl-brand-left">
            <img class="rl-brand-logo" src="${brandLogoUrl}" alt="THROTTLE" />
            <span class="rl-brand-sep"></span>
            <div>
              <div class="rl-kicker">${escapeHtml(activeTrack.name)} · ${this.activeMode.toUpperCase()}</div>
              <h2 class="rl-title">TOP ${LEADERBOARD_DISPLAY_LIMIT} STANDINGS</h2>
            </div>
          </div>
          <button type="button" class="rl-close-btn" data-close>CLOSE <span class="rl-btn-key">B / ESC</span></button>
        </div>
        <div class="rl-filter-bar">
          <div class="rl-tabs-group">${trackTabs}</div>
          <div class="rl-tabs-group rl-mode-switch">${modeTabs}</div>
        </div>
        ${renderLeaderboardTowerHtml(entries, null, 'full')}
        <div class="rl-modal-hints">
          <span><kbd>LB / RB</kbd> TRACK</span>
          <span><kbd>Y</kbd> MODE</span>
          <span><kbd>X / R</kbd> RESTART</span>
          <span><kbd>START / T</kbd> TRACKS</span>
          <span><kbd>B / ESC</kbd> CLOSE</span>
        </div>
      </div>
    `;

    this.modalBackdrop.querySelector('[data-close]')?.addEventListener('click', () => this.close());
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
    this.scheduleFitActiveModal();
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

    const recordBanner = this.submittedIsRecord
      ? `<div class="rl-saved-strip is-record"><span class="rl-saved-tag">NEW TRACK RECORD</span><span class="rl-saved-rank">#1</span></div>`
      : this.submittedRank > 0
        ? `<div class="rl-saved-strip"><span class="rl-saved-tag">SCORE SAVED</span><span class="rl-saved-rank">RANK #${this.submittedRank}</span></div>`
        : '';

    const submitSection = !this.submittedEntryId && qualifies
      ? `
        <form class="rl-qualify-bar" data-tag-form>
          <div class="rl-qualify-copy">
            <span class="rl-qualify-kicker">TOP ${LEADERBOARD_DISPLAY_LIMIT} QUALIFIER</span>
            <label class="rl-qualify-sub" for="rl-tag-input">TYPE 3 INITIALS</label>
          </div>
          <div class="rl-qualify-controls">
            <input id="rl-tag-input" class="rl-tag-input" type="text" maxlength="3" value="${escapeHtml(this.lastTag)}" autocomplete="off" spellcheck="false" />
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
    if (b.proBonus > 0) breakdownRows.push(['PRO +25%', `+${b.proBonus.toLocaleString()}`, 'amber']);
    if (b.crashPenalty > 0) breakdownRows.push(['CRASH PENALTY', `-${b.crashPenalty.toLocaleString()}`, 'pink']);

    const breakdownHtml = breakdownRows.map(([label, val, tone]) => `
      <div class="rl-ledger-row">
        <span class="rl-ledger-label">${escapeHtml(label)}</span>
        <span class="rl-ledger-dots"></span>
        <span class="rl-ledger-val ${tone ? `rl-tone-${tone}` : ''}">${escapeHtml(val)}</span>
      </div>
    `).join('');

    this.modalBackdrop.classList.remove('hidden');
    this.modalBackdrop.innerHTML = `
      <div class="rl-modal rl-modal-results">
        <div class="rl-brand-bar">
          <div class="rl-brand-left">
            <img class="rl-brand-logo" src="${brandLogoUrl}" alt="THROTTLE" />
            <span class="rl-brand-sep"></span>
            <div class="rl-track-pill">
              <span class="rl-track-pill-name">${escapeHtml(track.name)}</span>
              <span class="rl-track-pill-mode ${snap.mode === 'pro' ? 'is-pro' : ''}">${snap.mode.toUpperCase()}</span>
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
              <span class="rl-section-meta">${snap.mode.toUpperCase()}</span>
            </div>
            ${renderLeaderboardTowerHtml(entries, this.submittedEntryId, 'compact')}
          </div>
        </div>

        <div class="rl-results-footer">
          <div class="rl-footer-hints">
            <span><kbd>D-PAD</kbd> + <kbd>A</kbd> SELECT</span>
            <span><kbd>B / ESC</kbd> CLOSE</span>
          </div>
          <div class="rl-actions-row">
            <button type="button" class="rl-btn rl-btn-blue ${this.focusedResultsAction === 'restart' ? 'rl-focused' : ''}" data-res-restart>
              <span>RACE AGAIN</span><span class="rl-btn-key">X / R</span>
            </button>
            <button type="button" class="rl-btn rl-btn-amber ${this.focusedResultsAction === 'next' ? 'rl-focused' : ''}" data-res-next>
              <span>NEXT TRACK</span><span class="rl-btn-key">Y / N</span>
            </button>
            <button type="button" class="rl-btn rl-btn-ghost ${this.focusedResultsAction === 'tracks' ? 'rl-focused' : ''}" data-res-tracks>
              <span>TRACKS</span><span class="rl-btn-key">START / T</span>
            </button>
          </div>
        </div>
      </div>
    `;

    const tagInput = this.modalBackdrop.querySelector<HTMLInputElement>('#rl-tag-input');
    if (tagInput) {
      tagInput.focus();
      tagInput.select();
    }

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
