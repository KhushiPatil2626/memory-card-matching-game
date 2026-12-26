/**
 * MEMORY MATCH – script.js
 * Two-screen layout: Home → Game.
 * All game logic (flip, match, timer, score, localStorage) is preserved.
 */

'use strict';

/* ═══════════════════════════════════════════════════════════════
   CONSTANTS
═══════════════════════════════════════════════════════════════ */

const DIFFICULTIES = {
  easy:   { cols: 4, rows: 4, label: 'Easy'   },
  medium: { cols: 5, rows: 4, label: 'Medium' },
  hard:   { cols: 6, rows: 6, label: 'Hard'   },
};

const EMOJI_POOL = [
  '🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼',
  '🐨','🐯','🦁','🐮','🐷','🐸','🐙','🦋',
  '🌸','🌈','⚡','🔥','❄️','🎵','🎸','🏆',
  '🚀','🌙','⭐','💎','🍕','🎲','🃏','🧩',
  '🎯','🎪','🦄','🌊',
];

const scoreFormula = (pairs, moves, seconds) => {
  const base    = pairs * 100;
  const movePen = Math.max(0, moves - pairs) * 5;
  const timePen = Math.floor(seconds / 10) * 2;
  return Math.max(10, base - movePen - timePen);
};

/* ═══════════════════════════════════════════════════════════════
   AUDIO ENGINE
═══════════════════════════════════════════════════════════════ */

class AudioEngine {
  constructor() { this.ctx = null; this.muted = false; }

  _ctx() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); }
      catch { return null; }
    }
    return this.ctx;
  }

  _beep(freq, dur, type = 'sine', gain = 0.25) {
    if (this.muted) return;
    const ctx = this._ctx();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    const osc = ctx.createOscillator();
    const g   = ctx.createGain();
    osc.connect(g); g.connect(ctx.destination);
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + dur);
  }

  flip()     { this._beep(440,  .08, 'triangle', .18); }
  match()    {
    this._beep(523, .1,  'sine', .22);
    setTimeout(() => this._beep(659, .12, 'sine', .22), 110);
    setTimeout(() => this._beep(784, .18, 'sine', .22), 230);
  }
  mismatch() { this._beep(220, .15, 'sawtooth', .15); }
  win()      {
    [523,587,659,698,784,880].forEach((f,i) =>
      setTimeout(() => this._beep(f, .18, 'sine', .2), i * 110));
  }
  click()    { this._beep(600, .05, 'triangle', .12); }
}

/* ═══════════════════════════════════════════════════════════════
   CONFETTI ENGINE
═══════════════════════════════════════════════════════════════ */

class ConfettiEngine {
  constructor(id) {
    this.canvas  = document.getElementById(id);
    this.ctx     = this.canvas.getContext('2d');
    this.pieces  = [];
    this.raf     = null;
    this.running = false;
  }

  _resize() {
    this.canvas.width  = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  _spawn(n) {
    const colors = ['#7c3aed','#a855f7','#c084fc','#22d3ee','#fbbf24','#f472b6','#34d399','#f87171'];
    for (let i = 0; i < n; i++) {
      this.pieces.push({
        x: Math.random() * this.canvas.width,
        y: Math.random() * this.canvas.height * -.5 - 20,
        w: 6 + Math.random() * 8,
        h: 12 + Math.random() * 10,
        color: colors[Math.floor(Math.random() * colors.length)],
        rot: Math.random() * Math.PI * 2,
        vx: (Math.random() - .5) * 4,
        vy: 2 + Math.random() * 4,
        vr: (Math.random() - .5) * .2,
        alpha: 1,
      });
    }
  }

  _tick() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.pieces.forEach(p => {
      p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.vy += .06;
      if (p.y > this.canvas.height * .85) p.alpha -= .025;
      this.ctx.save();
      this.ctx.globalAlpha = Math.max(0, p.alpha);
      this.ctx.translate(p.x, p.y);
      this.ctx.rotate(p.rot);
      this.ctx.fillStyle = p.color;
      this.ctx.fillRect(-p.w/2, -p.h/2, p.w, p.h);
      this.ctx.restore();
    });
    this.pieces = this.pieces.filter(p => p.alpha > 0);
    if (this.running || this.pieces.length) {
      this.raf = requestAnimationFrame(() => this._tick());
    } else {
      this.canvas.style.display = 'none';
    }
  }

  start(duration = 3500) {
    this._resize();
    this.canvas.style.display = 'block';
    this.running = true;
    this._spawn(60);
    setTimeout(() => this._spawn(50), 400);
    setTimeout(() => this._spawn(40), 900);
    if (this.raf) cancelAnimationFrame(this.raf);
    this._tick();
    setTimeout(() => { this.running = false; }, duration);
  }

  stop() {
    this.running = false;
    this.pieces  = [];
    this.canvas.style.display = 'none';
    if (this.raf) cancelAnimationFrame(this.raf);
  }
}

/* ═══════════════════════════════════════════════════════════════
   STATE
═══════════════════════════════════════════════════════════════ */

const state = {
  difficulty:    'easy',
  cards:         [],
  originalCards: [],
  flipped:       [],
  matched:       new Set(),
  moves:         0,
  seconds:       0,
  timerInterval: null,
  gameStarted:   false,
  gameOver:      false,
  lockBoard:     false,
  totalPairs:    0,
};

/* ═══════════════════════════════════════════════════════════════
   DOM REFERENCES
═══════════════════════════════════════════════════════════════ */

const $ = id => document.getElementById(id);

const dom = {
  /* screens */
  homeScreen:    $('homeScreen'),
  gameScreen:    $('gameScreen'),

  /* home */
  playBtn:       $('playBtn'),
  hsBestEasy:    $('hsBestEasy'),
  hsBestMedium:  $('hsBestMedium'),
  hsBestHard:    $('hsBestHard'),

  /* game */
  backBtn:       $('backBtn'),
  gameDiffBadge: $('gameDiffBadge'),
  board:         $('gameBoard'),
  movesCount:    $('movesCount'),
  timerDisplay:  $('timerDisplay'),
  matchesCount:  $('matchesCount'),
  bestScore:     $('bestScore'),
  progressBar:   $('progressBar'),
  progressPct:   $('progressPct'),
  newGameBtn:    $('newGameBtn'),
  restartBtn:    $('restartBtn'),

  /* modal */
  victoryModal:  $('victoryModal'),
  finalMoves:    $('finalMoves'),
  finalTime:     $('finalTime'),
  finalScore:    $('finalScore'),
  newBestWrap:   $('newBestWrap'),
  playAgainBtn:  $('playAgainBtn'),
  changeDiffBtn: $('changeDiffBtn'),

  /* sound/theme — two sets (home + game), kept in sync */
  soundBtn:      $('soundBtn'),
  soundIcon:     $('soundIcon'),
  soundBtn2:     $('soundBtn2'),
  soundIcon2:    $('soundIcon2'),
  themeBtn:      $('themeBtn'),
  themeIcon:     $('themeIcon'),
  themeBtn2:     $('themeBtn2'),
  themeIcon2:    $('themeIcon2'),

  confettiCanvas:$('confettiCanvas'),
};

/* ═══════════════════════════════════════════════════════════════
   SERVICES
═══════════════════════════════════════════════════════════════ */

const audio    = new AudioEngine();
const confetti = new ConfettiEngine('confettiCanvas');

/* ═══════════════════════════════════════════════════════════════
   SCREEN NAVIGATION
═══════════════════════════════════════════════════════════════ */

/**
 * showScreen('home' | 'game')
 * Switches between the two full-screen views.
 */
function showScreen(name) {
  if (name === 'game') {
    dom.homeScreen.classList.add('hidden');
    dom.gameScreen.classList.remove('hidden');
    // Force re-animation
    dom.gameScreen.style.animation = 'none';
    dom.gameScreen.offsetHeight; // reflow
    dom.gameScreen.style.animation = '';
  } else {
    dom.gameScreen.classList.add('hidden');
    dom.homeScreen.classList.remove('hidden');
    dom.homeScreen.style.animation = 'none';
    dom.homeScreen.offsetHeight;
    dom.homeScreen.style.animation = '';
    updateHomeScores();
  }
}

function updateHomeScores() {
  const read = key => {
    const v = localStorage.getItem(key);
    return v ? parseInt(v, 10) : null;
  };
  const fmt = v => v !== null ? String(v) : '--';
  dom.hsBestEasy.textContent   = fmt(read('memoryMatch_best_easy'));
  dom.hsBestMedium.textContent = fmt(read('memoryMatch_best_medium'));
  dom.hsBestHard.textContent   = fmt(read('memoryMatch_best_hard'));
}

/* ═══════════════════════════════════════════════════════════════
   HELPERS
═══════════════════════════════════════════════════════════════ */

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function formatTime(s) {
  const m   = Math.floor(s / 60).toString().padStart(2, '0');
  const sec = (s % 60).toString().padStart(2, '0');
  return `${m}:${sec}`;
}

function bestScoreKey()  { return `memoryMatch_best_${state.difficulty}`; }
function loadBestScore() {
  const v = localStorage.getItem(bestScoreKey());
  return v ? parseInt(v, 10) : null;
}
function saveBestScore(score) {
  const prev = loadBestScore();
  if (prev === null || score > prev) {
    localStorage.setItem(bestScoreKey(), score);
    return true;
  }
  return false;
}

function bump(el) {
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
  el.addEventListener('animationend', () => el.classList.remove('bump'), { once: true });
}

/* ═══════════════════════════════════════════════════════════════
   BACKGROUND PARTICLES
═══════════════════════════════════════════════════════════════ */

function initParticles() {
  const container = document.getElementById('bgParticles');
  const colors    = ['#7c3aed','#a855f7','#22d3ee','#c084fc','#fbbf24'];
  for (let i = 0; i < 22; i++) {
    const p    = document.createElement('div');
    p.className = 'particle';
    const size  = 4 + Math.random() * 14;
    Object.assign(p.style, {
      width:             `${size}px`,
      height:            `${size}px`,
      left:              `${Math.random() * 100}%`,
      background:        colors[Math.floor(Math.random() * colors.length)],
      animationDuration: `${8 + Math.random() * 16}s`,
      animationDelay:    `${Math.random() * 10}s`,
    });
    container.appendChild(p);
  }
}

/* ═══════════════════════════════════════════════════════════════
   TIMER
═══════════════════════════════════════════════════════════════ */

function startTimer() {
  stopTimer();
  state.seconds = 0;
  state.timerInterval = setInterval(() => {
    state.seconds++;
    dom.timerDisplay.textContent = formatTime(state.seconds);
  }, 1000);
}

function stopTimer() {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }
}

/* ═══════════════════════════════════════════════════════════════
   DASHBOARD
═══════════════════════════════════════════════════════════════ */

function updateDashboard() {
  dom.movesCount.textContent   = state.moves;
  dom.matchesCount.textContent = state.matched.size;

  const pct = state.totalPairs > 0
    ? Math.round((state.matched.size / state.totalPairs) * 100)
    : 0;
  dom.progressBar.style.width = `${pct}%`;
  dom.progressPct.textContent = `${pct}%`;

  const best = loadBestScore();
  dom.bestScore.textContent = best !== null ? best : '--';
}

/* ═══════════════════════════════════════════════════════════════
   SCORE FLASH
═══════════════════════════════════════════════════════════════ */

function showScoreFlash(text) {
  const el = document.createElement('div');
  el.className   = 'score-flash';
  el.textContent = text;
  document.body.appendChild(el);
  el.addEventListener('animationend', () => el.remove());
}

/* ═══════════════════════════════════════════════════════════════
   BUILD BOARD
═══════════════════════════════════════════════════════════════ */

function buildBoard() {
  const { cols, rows } = DIFFICULTIES[state.difficulty];
  const pairCount      = (cols * rows) / 2;
  state.totalPairs     = pairCount;

  const picked  = shuffle(EMOJI_POOL).slice(0, pairCount);
  const doubled = shuffle([...picked, ...picked]);
  state.cards         = doubled;
  state.originalCards = [...doubled];

  state.flipped     = [];
  state.matched     = new Set();
  state.moves       = 0;
  state.seconds     = 0;
  state.lockBoard   = false;
  state.gameOver    = false;
  state.gameStarted = false;

  dom.timerDisplay.textContent = '00:00';
  updateDashboard();
  stopTimer();

  dom.board.innerHTML = '';
  dom.board.className = `game-board`;

  requestAnimationFrame(() => setCardSizes(cols));

  doubled.forEach((emoji, idx) => {
    const card = document.createElement('div');
    card.className     = 'card';
    card.dataset.index = idx;
    card.dataset.emoji = emoji;

    card.innerHTML = `
      <div class="card-inner ripple-enter" style="animation-delay:${idx * 0.025}s">
        <div class="card-face card-back">
          <div class="card-back-pattern"></div>
          <span class="card-back-logo">✦</span>
        </div>
        <div class="card-face card-front">${emoji}</div>
      </div>`;

    const inner = card.querySelector('.card-inner');
    inner.addEventListener('animationend', () => {
      inner.classList.remove('ripple-enter');
      inner.style.animationDelay = '';
    }, { once: true });

    card.addEventListener('click', onCardClick);
    dom.board.appendChild(card);
  });
}

function setCardSizes(cols) {
  const { rows } = DIFFICULTIES[state.difficulty];
  const wrap     = dom.board.parentElement;
  const availW   = wrap.offsetWidth  || (window.innerWidth  - 32);
  const availH   = wrap.offsetHeight || (window.innerHeight - 260);

  const gap = parseInt(
    getComputedStyle(document.documentElement).getPropertyValue('--card-gap')
  ) || 10;

  const maxByW = Math.floor((availW - gap * (cols - 1)) / cols);
  const maxByH = Math.floor((availH - gap * (rows - 1)) / rows);
  const size   = Math.max(42, Math.min(maxByW, maxByH));

  dom.board.style.gridTemplateColumns = `repeat(${cols}, ${size}px)`;
  dom.board.style.gridTemplateRows    = `repeat(${rows}, ${size}px)`;
}

/* ═══════════════════════════════════════════════════════════════
   CARD CLICK
═══════════════════════════════════════════════════════════════ */

function onCardClick(e) {
  const card = e.currentTarget;
  const idx  = parseInt(card.dataset.index, 10);

  if (state.lockBoard)                    return;
  if (card.classList.contains('flipped')) return;
  if (card.classList.contains('matched')) return;
  if (state.gameOver)                     return;
  if (state.flipped.length >= 2)          return;

  if (!state.gameStarted) {
    state.gameStarted = true;
    startTimer();
  }

  audio.flip();
  card.classList.add('flipped');
  state.flipped.push({ card, idx, emoji: card.dataset.emoji });

  if (state.flipped.length === 2) {
    state.lockBoard = true;
    state.moves++;
    bump(dom.movesCount);
    updateDashboard();
    checkMatch();
  }
}

/* ═══════════════════════════════════════════════════════════════
   MATCH CHECK
═══════════════════════════════════════════════════════════════ */

function checkMatch() {
  const [a, b] = state.flipped;

  if (a.emoji === b.emoji && a.idx !== b.idx) {
    audio.match();
    setTimeout(() => {
      a.card.classList.add('matched', 'disabled');
      b.card.classList.add('matched', 'disabled');
      a.card.classList.remove('flipped');
      b.card.classList.remove('flipped');

      state.matched.add(a.idx);
      state.matched.add(b.idx);
      state.flipped   = [];
      state.lockBoard = false;

      bump(dom.matchesCount);
      updateDashboard();
      showScoreFlash(`+${100 - Math.min(90, (state.moves - state.matched.size / 2) * 5)} pts`);

      if (state.matched.size === state.totalPairs * 2) onGameWin();
    }, 400);

  } else {
    audio.mismatch();
    a.card.classList.add('shake');
    b.card.classList.add('shake');
    setTimeout(() => {
      a.card.classList.remove('flipped', 'shake');
      b.card.classList.remove('flipped', 'shake');
      state.flipped   = [];
      state.lockBoard = false;
    }, 900);
  }
}

/* ═══════════════════════════════════════════════════════════════
   WIN
═══════════════════════════════════════════════════════════════ */

function onGameWin() {
  stopTimer();
  state.gameOver = true;
  audio.win();
  confetti.start(5000);

  const score     = scoreFormula(state.totalPairs, state.moves, state.seconds);
  const isNewBest = saveBestScore(score);

  dom.finalMoves.textContent        = state.moves;
  dom.finalTime.textContent         = formatTime(state.seconds);
  dom.finalScore.textContent        = score;
  dom.newBestWrap.style.display     = isNewBest ? 'block' : 'none';

  updateDashboard();
  setTimeout(() => dom.victoryModal.classList.add('show'), 600);
}

/* ═══════════════════════════════════════════════════════════════
   NEW GAME / RESTART
═══════════════════════════════════════════════════════════════ */

function newGame() {
  confetti.stop();
  dom.victoryModal.classList.remove('show');
  buildBoard();
}

function restartGame() {
  audio.click();
  confetti.stop();
  dom.victoryModal.classList.remove('show');

  const { cols, rows } = DIFFICULTIES[state.difficulty];
  state.totalPairs  = (cols * rows) / 2;
  state.flipped     = [];
  state.matched     = new Set();
  state.moves       = 0;
  state.seconds     = 0;
  state.lockBoard   = false;
  state.gameOver    = false;
  state.gameStarted = false;

  dom.timerDisplay.textContent = '00:00';
  updateDashboard();
  stopTimer();

  dom.board.innerHTML = '';
  dom.board.className = 'game-board';
  requestAnimationFrame(() => setCardSizes(cols));

  state.originalCards.forEach((emoji, idx) => {
    const card = document.createElement('div');
    card.className     = 'card';
    card.dataset.index = idx;
    card.dataset.emoji = emoji;

    card.innerHTML = `
      <div class="card-inner ripple-enter" style="animation-delay:${idx * 0.025}s">
        <div class="card-face card-back">
          <div class="card-back-pattern"></div>
          <span class="card-back-logo">&#10022;</span>
        </div>
        <div class="card-face card-front">${emoji}</div>
      </div>`;

    const inner = card.querySelector('.card-inner');
    inner.addEventListener('animationend', () => {
      inner.classList.remove('ripple-enter');
      inner.style.animationDelay = '';
    }, { once: true });

    card.addEventListener('click', onCardClick);
    dom.board.appendChild(card);
  });
}

/* ═══════════════════════════════════════════════════════════════
   DIFFICULTY SELECTION
   selectDifficulty only marks the active button.
   The game is NOT started until the user clicks Play (on home)
   or New Game (on game screen).
═══════════════════════════════════════════════════════════════ */

function selectDifficulty(diff) {
  state.difficulty = diff;
  localStorage.setItem('memoryMatch_lastDiff', diff);
  /* sync both button sets (home cards + no game-screen diff buttons now) */
  document.querySelectorAll('.home-diff-card').forEach(btn =>
    btn.classList.toggle('active', btn.dataset.diff === diff));
}

/* ═══════════════════════════════════════════════════════════════
   START GAME  (called from Play button on home)
═══════════════════════════════════════════════════════════════ */

function startGame() {
  audio.click();
  dom.gameDiffBadge.textContent = DIFFICULTIES[state.difficulty].label;
  showScreen('game');
  buildBoard();
}

/* ═══════════════════════════════════════════════════════════════
   BACK TO HOME
═══════════════════════════════════════════════════════════════ */

function goHome() {
  audio.click();
  stopTimer();
  confetti.stop();
  dom.victoryModal.classList.remove('show');
  showScreen('home');
}

/* ═══════════════════════════════════════════════════════════════
   SOUND  /  THEME  — synced across both screens
═══════════════════════════════════════════════════════════════ */

function setSoundIcons(muted) {
  const icon = muted ? '🔇' : '🔊';
  dom.soundIcon.textContent  = icon;
  dom.soundIcon2.textContent = icon;
}

function setThemeIcons(isLight) {
  const icon = isLight ? '☀️' : '🌙';
  dom.themeIcon.textContent  = icon;
  dom.themeIcon2.textContent = icon;
}

function toggleSound() {
  audio.muted = !audio.muted;
  setSoundIcons(audio.muted);
  localStorage.setItem('memoryMatch_muted', audio.muted ? '1' : '0');
  if (!audio.muted) audio.click();
}

function toggleTheme() {
  audio.click();
  document.body.classList.toggle('light-theme');
  const isLight = document.body.classList.contains('light-theme');
  setThemeIcons(isLight);
  localStorage.setItem('memoryMatch_theme', isLight ? 'light' : 'dark');
}

/* ═══════════════════════════════════════════════════════════════
   KEYBOARD SHORTCUTS
═══════════════════════════════════════════════════════════════ */

document.addEventListener('keydown', e => {
  const onGame = !dom.gameScreen.classList.contains('hidden');
  switch (e.key) {
    case 'Escape':
      if (onGame) goHome();
      break;
    case 'n': case 'N':
      if (onGame) { audio.click(); newGame(); }
      break;
    case 'r': case 'R':
      if (onGame) restartGame();
      break;
    case 'm': case 'M':
      toggleSound();
      break;
    case '1':
      selectDifficulty('easy');
      if (onGame) { dom.gameDiffBadge.textContent = 'Easy'; buildBoard(); }
      break;
    case '2':
      selectDifficulty('medium');
      if (onGame) { dom.gameDiffBadge.textContent = 'Medium'; buildBoard(); }
      break;
    case '3':
      selectDifficulty('hard');
      if (onGame) { dom.gameDiffBadge.textContent = 'Hard'; buildBoard(); }
      break;
  }
});

/* ═══════════════════════════════════════════════════════════════
   RESIZE
═══════════════════════════════════════════════════════════════ */

let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!dom.gameScreen.classList.contains('hidden')) {
      setCardSizes(DIFFICULTIES[state.difficulty].cols);
    }
  }, 150);
});

/* ═══════════════════════════════════════════════════════════════
   RESTORE PREFERENCES
═══════════════════════════════════════════════════════════════ */

function restorePreferences() {
  /* Sound */
  if (localStorage.getItem('memoryMatch_muted') === '1') {
    audio.muted = true;
    setSoundIcons(true);
  }

  /* Theme */
  if (localStorage.getItem('memoryMatch_theme') === 'light') {
    document.body.classList.add('light-theme');
    setThemeIcons(true);
  }

  /* Last difficulty — restore selection highlight only, do NOT auto-start */
  const lastDiff = localStorage.getItem('memoryMatch_lastDiff');
  if (lastDiff && DIFFICULTIES[lastDiff]) {
    state.difficulty = lastDiff;
    document.querySelectorAll('.home-diff-card').forEach(b =>
      b.classList.toggle('active', b.dataset.diff === lastDiff));
  }
}

/* ═══════════════════════════════════════════════════════════════
   EVENT LISTENERS
═══════════════════════════════════════════════════════════════ */

/* Home diff cards — select only */
document.querySelectorAll('.home-diff-card').forEach(btn => {
  btn.addEventListener('click', () => {
    audio.click();
    selectDifficulty(btn.dataset.diff);
  });
});

/* Play button */
dom.playBtn.addEventListener('click', startGame);

/* Back to home */
dom.backBtn.addEventListener('click', goHome);

/* Game screen buttons */
dom.newGameBtn.addEventListener('click',  () => { audio.click(); newGame(); });
dom.restartBtn.addEventListener('click',  restartGame);

/* Modal buttons */
dom.playAgainBtn.addEventListener('click', () => { audio.click(); newGame(); });
dom.changeDiffBtn.addEventListener('click', goHome);  /* "Home" button on modal */

/* Modal backdrop */
dom.victoryModal.addEventListener('click', e => {
  if (e.target === dom.victoryModal) dom.victoryModal.classList.remove('show');
});

/* Sound & theme — both screens */
dom.soundBtn.addEventListener('click',  toggleSound);
dom.soundBtn2.addEventListener('click', toggleSound);
dom.themeBtn.addEventListener('click',  toggleTheme);
dom.themeBtn2.addEventListener('click', toggleTheme);

/* ═══════════════════════════════════════════════════════════════
   INIT
═══════════════════════════════════════════════════════════════ */

function init() {
  restorePreferences();
  initParticles();
  updateHomeScores();
  /* Always start on the home screen */
  showScreen('home');
}

document.addEventListener('DOMContentLoaded', init);
