import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import '@fontsource/chakra-petch/700-italic.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';
import './board.css';
import brandLogoUrl from '../assets/svg/brand-logo.svg';
import { LeaderboardStore } from '../platform/leaderboard';
import { getLocalSaveNotice } from '../render/local-save-notice';
import { buildBoardTabs, nextTabIndex, rotationProgress, type BoardColumn, type BoardTab } from './board-model';

/**
 * Second-screen live leaderboard. Opened from the game's "2ND SCREEN" button in the same
 * browser, so it reads the same offline localStorage leaderboard and updates live when a
 * score is saved. Track tabs rotate automatically; each shows Auto and Manual side by side.
 */

const POLL_SECONDS = 5;

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const root = document.getElementById('board');
if (!root) throw new Error('Missing #board root');

root.innerHTML = `
  <div class="sb-backdrop" aria-hidden="true">
    <span class="sb-orb sb-orb-blue"></span>
    <span class="sb-orb sb-orb-amber"></span>
    <span class="sb-grid"></span>
  </div>
  <header class="sb-header">
    <img class="sb-logo" src="${brandLogoUrl}" alt="THROTTLE" />
    <div class="sb-heading">
      <span class="sb-kicker"><span class="sb-live-dot"></span>LIVE STANDINGS</span>
      <h1 class="sb-title">TOP RIDERS</h1>
    </div>
    <div class="sb-par" data-par></div>
  </header>
  <nav class="sb-tabs" role="tablist" data-tabs></nav>
  <main class="sb-stage" data-stage></main>
  <footer class="sb-footer">
    <span>UPDATES LIVE</span>
    <span class="sb-footer-sep"></span>
    <span>${escapeHtml(getLocalSaveNotice('board') ?? 'RACE AT THE BOOTH TO GET ON THE BOARD')}</span>
  </footer>
`;

const tabsEl = root.querySelector<HTMLElement>('[data-tabs]')!;
const stageEl = root.querySelector<HTMLElement>('[data-stage]')!;
const parEl = root.querySelector<HTMLElement>('[data-par]')!;

let tabs: BoardTab[] = buildBoardTabs(new LeaderboardStore());
let activeIndex = 0;
let tabStartedAt = performance.now();
let lastPoll = performance.now();

function columnHtml(column: BoardColumn): string {
  const rows = column.rows.map((row) => {
    const empty = row.tag === null;
    return `
      <li class="sb-row ${row.rank === 1 && !empty ? 'is-leader' : ''} ${empty ? 'is-empty' : ''}">
        <span class="sb-rank">${row.rank}</span>
        <span class="sb-name">${empty ? 'OPEN SLOT' : escapeHtml(row.tag ?? '')}</span>
        <span class="sb-time">${row.time}</span>
        <span class="sb-score">${row.score}</span>
        <span class="sb-grade ${row.grade ? `grade-${row.grade.toLowerCase()}` : ''}">${row.grade}</span>
      </li>
    `;
  }).join('');
  return `
    <section class="sb-card sb-card-${column.mode}">
      <div class="sb-card-head">
        <span class="sb-mode">${column.label}</span>
        <span class="sb-mode-sub">${column.mode === 'pro' ? 'MANUAL GEARS · CLUTCH' : 'AUTOMATIC GEARS'}</span>
      </div>
      <div class="sb-row sb-row-head">
        <span class="sb-rank">#</span>
        <span class="sb-name">RIDER</span>
        <span class="sb-time">TIME</span>
        <span class="sb-score">SCORE</span>
        <span class="sb-grade">GRADE</span>
      </div>
      <ol class="sb-rows">${rows}</ol>
    </section>
  `;
}

function renderTabs(): void {
  tabsEl.innerHTML = tabs.map((tab, i) => `
    <button type="button" class="sb-tab ${i === activeIndex ? 'is-active' : ''}" role="tab"
      aria-selected="${i === activeIndex}" data-tab="${i}">
      <span class="sb-tab-label">${escapeHtml(tab.trackName)}</span>
      <span class="sb-tab-progress"><span class="sb-tab-progress-fill"></span></span>
    </button>
  `).join('');
}

function renderStage(animate: boolean): void {
  const tab = tabs[activeIndex];
  if (!tab) return;
  parEl.textContent = tab.parTime;
  stageEl.innerHTML = `<div class="sb-columns ${animate ? 'is-entering' : ''}">${tab.columns.map(columnHtml).join('')}</div>`;
}

function showTab(index: number, animate = true): void {
  activeIndex = nextTabIndex(index, tabs.length, 0);
  tabStartedAt = performance.now();
  renderTabs();
  renderStage(animate);
}

function refreshData(): void {
  // A fresh store re-reads localStorage, which the game window writes to.
  tabs = buildBoardTabs(new LeaderboardStore());
  renderTabs();
  renderStage(false);
}

tabsEl.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-tab]');
  if (button) showTab(Number(button.dataset.tab));
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'ArrowRight') showTab(nextTabIndex(activeIndex, tabs.length, 1));
  if (event.code === 'ArrowLeft') showTab(nextTabIndex(activeIndex, tabs.length, -1));
});

// Fires in this window whenever the game window saves a score or clears the board.
window.addEventListener('storage', refreshData);

function tick(now: number): void {
  const elapsed = (now - tabStartedAt) / 1000;
  const progress = rotationProgress(elapsed);
  const fill = tabsEl.querySelector<HTMLElement>('.sb-tab.is-active .sb-tab-progress-fill');
  if (fill) fill.style.transform = `scaleX(${progress})`;

  if (progress >= 1 && tabs.length > 1) {
    showTab(nextTabIndex(activeIndex, tabs.length, 1));
  }
  if ((now - lastPoll) / 1000 >= POLL_SECONDS) {
    lastPoll = now;
    refreshData();
  }
  requestAnimationFrame(tick);
}

document.title = 'Throttle · Live Standings';
showTab(0, false);
requestAnimationFrame(tick);
