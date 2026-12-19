import { getTrack, TRACKS, type TrackId } from '../sim/course';
import type { RideMode } from '../sim/input';
import type { SimulationSnapshot } from '../sim/sim';
import type { LeaderboardEntry, LeaderboardStore } from '../platform/leaderboard';

export type OverlayScreen = 'none' | 'tracks' | 'leaderboard' | 'results';

export interface OverlayCallbacks {
  onRestart: () => void;
  onSelectTrack: (trackId: TrackId) => void;
  onNextTrack: () => void;
  onClose: () => void;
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
  private lastResultSnapshot: SimulationSnapshot | null = null;
  private submittedEntryId: string | null = null;
  private submittedIsRecord = false;
  private submittedRank = -1;
  private lastTag = 'PLY';

  constructor(parent: HTMLElement, leaderboard: LeaderboardStore, callbacks: OverlayCallbacks) {
    this.leaderboard = leaderboard;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'redline-overlay-root';

    this.quickBar = document.createElement('div');
    this.quickBar.className = 'redline-quickbar';
    this.quickBar.innerHTML = `
      <button type="button" class="rl-pill-btn" data-action="tracks">TRACKS [T]</button>
      <button type="button" class="rl-pill-btn" data-action="leaderboard">LEADERBOARD [L]</button>
    `;
    this.quickBar.addEventListener('click', (event) => {
      const target = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-action]');
      if (!target) return;
      if (target.dataset.action === 'tracks') this.openTracks(this.activeTrackId, this.activeMode);
      if (target.dataset.action === 'leaderboard') this.openLeaderboard(this.activeTrackId, this.activeMode);
    });

    this.modalBackdrop = document.createElement('div');
    this.modalBackdrop.className = 'redline-modal-backdrop hidden';

    this.root.append(this.quickBar, this.modalBackdrop);
    parent.appendChild(this.root);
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

  syncContext(trackId: TrackId, mode: RideMode): void {
    this.activeTrackId = trackId;
    this.activeMode = mode;
  }

  close(): void {
    this.screen = 'none';
    this.modalBackdrop.classList.add('hidden');
    this.modalBackdrop.replaceChildren();
    this.callbacks.onClose();
  }

  openTracks(currentTrackId: TrackId, currentMode: RideMode): void {
    this.activeTrackId = currentTrackId;
    this.activeMode = currentMode;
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
    this.screen = 'results';
    this.renderResultsModal();
  }

  private renderTracksModal(): void {
    const cardsHtml = TRACKS.map((track, idx) => {
      const best = this.leaderboard.getBestEntry(track.id, this.activeMode);
      const isSelected = track.id === this.activeTrackId;
      const bestText = best
        ? `#1 ${escapeHtml(best.tag)} · ${best.score.toLocaleString()} PTS · ${best.timeSeconds.toFixed(2)}s`
        : 'NO RECORD YET';
      return `
        <button type="button" class="rl-track-card ${isSelected ? 'active' : ''}" data-track="${track.id}">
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
        <div class="rl-modal-header">
          <div>
            <div class="rl-kicker">SELECT CIRCUIT · ${this.activeMode.toUpperCase()} MODE</div>
            <h2 class="rl-title">RACE TRACKS</h2>
          </div>
          <button type="button" class="rl-close-btn" data-close>CLOSE [ESC]</button>
        </div>
        <div class="rl-track-grid">${cardsHtml}</div>
      </div>
    `;

    this.modalBackdrop.querySelector('[data-close]')?.addEventListener('click', () => this.close());
    this.modalBackdrop.querySelectorAll<HTMLButtonElement>('[data-track]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const trackId = btn.dataset.track as TrackId;
        this.close();
        this.callbacks.onSelectTrack(trackId);
      });
    });
  }

  private renderLeaderboardModal(): void {
    const entries = this.leaderboard.getEntries(this.activeTrackId, this.activeMode);
    const trackTabs = TRACKS.map((track) => `
      <button type="button" class="rl-tab ${track.id === this.activeTrackId ? 'active' : ''}" data-lb-track="${track.id}">
        ${escapeHtml(track.name)}
      </button>
    `).join('');

    const modeTabs = (['rookie', 'pro'] as const).map((mode) => `
      <button type="button" class="rl-tab rl-tab-mode ${mode === this.activeMode ? 'active' : ''}" data-lb-mode="${mode}">
        ${mode.toUpperCase()}
      </button>
    `).join('');

    this.modalBackdrop.classList.remove('hidden');
    this.modalBackdrop.innerHTML = `
      <div class="rl-modal rl-modal-wide">
        <div class="rl-modal-header">
          <div>
            <div class="rl-kicker">TOP 10 STANDINGS</div>
            <h2 class="rl-title">LEADERBOARD</h2>
          </div>
          <button type="button" class="rl-close-btn" data-close>CLOSE [ESC]</button>
        </div>
        <div class="rl-tabs-row">
          <div class="rl-tabs-group">${trackTabs}</div>
          <div class="rl-tabs-group">${modeTabs}</div>
        </div>
        ${renderLeaderboardTableHtml(entries, null)}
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
  }

  private renderResultsModal(): void {
    const snap = this.lastResultSnapshot;
    if (!snap) return;

    const track = getTrack(snap.trackId);
    const finished = snap.runStatus === 'finished';
    const b = snap.scoreBreakdown;
    const entries = this.leaderboard.getEntries(snap.trackId, snap.mode);
    const qualifies = this.leaderboard.qualifiesForTop10(snap.trackId, snap.mode, b.totalPoints, finished);

    const recordBanner = this.submittedIsRecord
      ? `<div class="rl-record-banner">NEW TRACK RECORD! #1</div>`
      : this.submittedRank > 0
        ? `<div class="rl-saved-banner">SAVED TO LEADERBOARD · RANK #${this.submittedRank}</div>`
        : '';

    const submitSection = !this.submittedEntryId && qualifies
      ? `
        <form class="rl-tag-form" data-tag-form>
          <label class="rl-tag-label" for="rl-tag-input">TOP 10 QUALIFIER · ENTER 3 INITIALS</label>
          <div class="rl-tag-row">
            <input id="rl-tag-input" class="rl-tag-input" type="text" maxlength="3" value="${escapeHtml(this.lastTag)}" autocomplete="off" spellcheck="false" />
            <button type="submit" class="rl-btn rl-btn-amber">SAVE SCORE</button>
          </div>
        </form>
      `
      : recordBanner;

    const breakdownRows: Array<[string, string, string?]> = [
      ['Distance', `+${b.distancePoints.toLocaleString()}`],
      [`Stunts (${snap.cleanLandings} clean, ${snap.wheelies} wheelies)`, `+${b.stuntPoints.toLocaleString()}`],
      [`Checkpoints (${snap.checkpointsPassed})`, `+${b.checkpointPoints.toLocaleString()}`],
    ];
    if (b.completionBonus > 0) breakdownRows.push(['Finish Bonus', `+${b.completionBonus.toLocaleString()}`]);
    if (b.timeBonus > 0) breakdownRows.push(['Speed Time Bonus', `+${b.timeBonus.toLocaleString()}`]);
    if (b.parBonus > 0) breakdownRows.push([`Beat Par (${track.parTimeSeconds}s)`, `+${b.parBonus.toLocaleString()}`, 'amber']);
    if (b.cleanRunBonus > 0) breakdownRows.push(['Zero-Crash Run', `+${b.cleanRunBonus.toLocaleString()}`, 'amber']);
    if (b.proBonus > 0) breakdownRows.push(['Pro Manual Bonus (25%)', `+${b.proBonus.toLocaleString()}`, 'amber']);
    if (b.crashPenalty > 0) breakdownRows.push([`Crashes (${snap.crashCount})`, `-${b.crashPenalty.toLocaleString()}`, 'pink']);

    const breakdownHtml = breakdownRows.map(([label, val, tone]) => `
      <div class="rl-bd-row">
        <span>${escapeHtml(label)}</span>
        <span class="${tone ? `rl-tone-${tone}` : ''}">${escapeHtml(val)}</span>
      </div>
    `).join('');

    this.modalBackdrop.classList.remove('hidden');
    this.modalBackdrop.innerHTML = `
      <div class="rl-modal rl-modal-results">
        <div class="rl-results-hero">
          <div>
            <div class="rl-kicker">${escapeHtml(track.name)} · ${snap.mode.toUpperCase()} MODE</div>
            <h2 class="rl-title ${finished ? 'rl-tone-amber' : 'rl-tone-pink'}">${finished ? 'FINISH!' : 'TIME UP!'}</h2>
          </div>
          <div class="rl-hero-stats">
            <div class="rl-stat-box">
              <div class="rl-stat-label">POINTS</div>
              <div class="rl-stat-val rl-tone-amber">${b.totalPoints.toLocaleString()}</div>
            </div>
            <div class="rl-stat-box">
              <div class="rl-stat-label">TIME</div>
              <div class="rl-stat-val">${snap.finishTimeSeconds.toFixed(2)}s</div>
            </div>
            <div class="rl-grade-badge rl-grade-${b.grade.toLowerCase()}">${b.grade}</div>
          </div>
        </div>

        <div class="rl-results-cols">
          <div class="rl-col">
            <div class="rl-section-title">SCORE BREAKDOWN</div>
            <div class="rl-bd-list">${breakdownHtml}</div>
            ${submitSection}
          </div>
          <div class="rl-col">
            <div class="rl-section-title">${escapeHtml(track.name)} · TOP 10</div>
            ${renderLeaderboardTableHtml(entries, this.submittedEntryId)}
          </div>
        </div>

        <div class="rl-actions-row">
          <button type="button" class="rl-btn rl-btn-blue" data-res-restart>RACE AGAIN [R]</button>
          <button type="button" class="rl-btn rl-btn-amber" data-res-next>NEXT TRACK [N]</button>
          <button type="button" class="rl-btn rl-btn-ghost" data-res-tracks>ALL TRACKS [T]</button>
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
      const rawTag = tagInput?.value ?? this.lastTag;
      this.lastTag = rawTag.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'PLY';
      const result = this.leaderboard.addEntry({
        tag: this.lastTag,
        trackId: snap.trackId,
        mode: snap.mode,
        score: b.totalPoints,
        timeSeconds: snap.finishTimeSeconds,
        finished,
        grade: b.grade,
      });
      this.submittedEntryId = result.entry.id;
      this.submittedIsRecord = result.isNewRecord;
      this.submittedRank = result.rank;
      this.renderResultsModal();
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
  }
}

function renderLeaderboardTableHtml(
  entries: readonly LeaderboardEntry[],
  highlightId: string | null,
): string {
  if (entries.length === 0) {
    return `<div class="rl-empty">NO ENTRIES YET — FINISH A RUN TO CLAIM #1!</div>`;
  }
  const rows = entries.map((entry, idx) => {
    const rank = idx + 1;
    const isHighlight = highlightId !== null && entry.id === highlightId;
    const rankClass = rank === 1 ? 'rl-rank-1' : rank <= 3 ? 'rl-rank-top' : '';
    return `
      <tr class="${isHighlight ? 'rl-row-highlight' : ''}">
        <td class="rl-col-rank ${rankClass}">#${rank}</td>
        <td class="rl-col-tag">${escapeHtml(entry.tag)}</td>
        <td class="rl-col-grade"><span class="rl-mini-grade rl-grade-${entry.grade.toLowerCase()}">${entry.grade}</span></td>
        <td class="rl-col-score">${entry.score.toLocaleString()}</td>
        <td class="rl-col-time">${entry.finished ? `${entry.timeSeconds.toFixed(2)}s` : 'DNF'}</td>
      </tr>
    `;
  }).join('');

  return `
    <table class="rl-table">
      <thead>
        <tr>
          <th>RNK</th>
          <th>TAG</th>
          <th>GRD</th>
          <th class="rl-num">POINTS</th>
          <th class="rl-num">TIME</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
