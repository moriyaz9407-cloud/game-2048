// מסכים, ציור הלוח, מקלדת ומגע.
import { Game, SIZE } from './game.js';

// ---------- אחסון מקומי (עמיד לדפדפנים שחוסמים localStorage) ----------
const KEYS = { nickname: '2048.nickname', best: '2048.best', game: '2048.game' };

const store = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); } catch { /* מצב פרטי / חסום */ }
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch { /* ignore */ }
  },
};

// ---------- כינוי ----------
export const NICK_MIN = 2;
export const NICK_MAX = 12;

/** מנקה רווחים ומחזיר את הכינוי, או הודעת שגיאה. */
export function validateNickname(raw) {
  const nick = String(raw ?? '').trim().replace(/\s+/g, ' ');
  const len = [...nick].length; // ספירת תווים אמיתיים, לא יחידות UTF-16
  if (len < NICK_MIN || len > NICK_MAX) {
    return { ok: false, error: `הכינוי צריך להיות באורך ${NICK_MIN}–${NICK_MAX} תווים.` };
  }
  return { ok: true, nickname: nick };
}

// ---------- מצב ----------
const $ = (sel) => document.querySelector(sel);

const els = {
  screens: {
    welcome: $('#screen-welcome'),
    game: $('#screen-game'),
    leaderboard: $('#screen-leaderboard'),
  },
  form: $('#welcome-form'),
  nickInput: $('#nickname'),
  nickError: $('#nickname-error'),
  board: $('#board'),
  score: $('#score'),
  best: $('#best'),
  player: $('#player-name'),
  live: $('#live'),
  overlayWin: $('#overlay-win'),
  overlayOver: $('#overlay-over'),
  finalScore: $('#final-score'),
  finalTile: $('#final-tile'),
  finalRecord: $('#final-record'),
  saveStatus: $('#save-status'),
  lbMessage: $('#lb-message'),
  lbTable: $('#lb-table'),
  lbBody: $('#lb-body'),
};

const state = {
  nickname: store.get(KEYS.nickname) || '',
  best: Number.parseInt(store.get(KEYS.best), 10) || 0,
  game: null,
  recorded: false,      // האם התוצאה של המשחק הנוכחי כבר נרשמה
  screen: 'welcome',
  returnTo: 'welcome',  // לאן חוזרים מלוח המובילים
};

// ---------- ניווט ----------
function show(screen) {
  for (const [name, el] of Object.entries(els.screens)) el.hidden = name !== screen;
  state.screen = screen;
  window.scrollTo(0, 0);
}

function overlayOpen() {
  return !els.overlayWin.hidden || !els.overlayOver.hidden;
}

// ---------- ציור ----------
function buildBoard() {
  els.board.replaceChildren();
  for (let i = 0; i < SIZE * SIZE; i++) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    cell.setAttribute('role', 'gridcell');
    els.board.append(cell);
  }
}

function render() {
  const { game } = state;
  const cells = els.board.children;
  game.board.flat().forEach((value, i) => {
    const cell = cells[i];
    cell.textContent = value ? String(value) : '';
    if (value) {
      cell.dataset.value = String(value);
      cell.dataset.digits = String(String(value).length);
      cell.classList.toggle('big', value > 2048);
      cell.setAttribute('aria-label', String(value));
    } else {
      delete cell.dataset.value;
      delete cell.dataset.digits;
      cell.classList.remove('big');
      cell.setAttribute('aria-label', 'ריק');
    }
  });
  els.score.textContent = String(game.score);
  els.best.textContent = String(Math.max(state.best, game.score));
}

// ---------- שמירה מקומית של המשחק ----------
function persistGame() {
  store.set(KEYS.game, JSON.stringify({ ...state.game.toJSON(), recorded: state.recorded }));
}

function loadSavedGame() {
  const raw = store.get(KEYS.game);
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    const game = Game.fromJSON(data);
    if (!game) return null;
    return { game, recorded: Boolean(data.recorded) };
  } catch {
    return null;
  }
}

// ---------- תוצאות ----------
/**
 * רושם את תוצאת המשחק הנוכחי (פעם אחת בלבד), ומחזיר אם נשבר השיא.
 * בשלב 5 תתווסף כאן שמירה ל-Firestore.
 */
function recordResult() {
  const { game } = state;
  if (state.recorded || !game.started || game.score <= 0) {
    state.recorded = true;
    return { newRecord: false };
  }
  state.recorded = true;
  const newRecord = game.score > state.best;
  if (newRecord) {
    state.best = game.score;
    store.set(KEYS.best, String(state.best));
  }
  persistGame();
  return { newRecord };
}

function showGameOver() {
  const { game } = state;
  const { newRecord } = recordResult();
  els.finalScore.textContent = String(game.score);
  els.finalTile.textContent = String(game.maxTile);
  els.finalRecord.textContent = newRecord ? 'שיא אישי חדש!' : `השיא האישי שלך: ${state.best}`;
  els.finalRecord.classList.toggle('new', newRecord);
  els.saveStatus.classList.remove('error');
  els.saveStatus.textContent = 'השמירה ללוח המובילים תתווסף בקרוב.';
  els.overlayWin.hidden = true;
  els.overlayOver.hidden = false;
  els.overlayOver.querySelector('.btn-primary').focus();
}

// ---------- משחק ----------
function startNewGame() {
  if (state.game && !state.recorded) recordResult(); // "משחק חדש" באמצע משחק
  state.game = new Game();
  state.recorded = false;
  els.overlayWin.hidden = true;
  els.overlayOver.hidden = true;
  persistGame();
  render();
}

function enterGame() {
  els.player.textContent = state.nickname;
  if (!state.game) {
    const saved = loadSavedGame();
    if (saved && !(saved.game.over && saved.recorded)) {
      state.game = saved.game;
      state.recorded = saved.recorded;
    } else {
      state.game = new Game();
      state.recorded = false;
      persistGame();
    }
  }
  show('game');
  render();
  if (state.game.over) showGameOver();
}

function doMove(dir) {
  if (state.screen !== 'game' || !state.game || overlayOpen()) return;
  const res = state.game.move(dir);
  if (!res.moved) return;
  persistGame();
  render();
  if (res.gained) els.live.textContent = `+${res.gained}, ניקוד ${state.game.score}`;
  if (state.game.over) {
    showGameOver();
  } else if (res.justWon && !state.game.keepPlaying) {
    els.overlayWin.hidden = false;
    els.overlayWin.querySelector('.btn-primary').focus();
  }
}

// ---------- לוח מובילים ----------
function openLeaderboard() {
  state.returnTo = state.screen === 'leaderboard' ? state.returnTo : state.screen;
  els.lbTable.hidden = true;
  els.lbBody.replaceChildren();
  els.lbMessage.textContent = 'לוח המובילים המשותף עדיין לא מחובר. הוא יתווסף בשלב הבא.';
  show('leaderboard');
}

// ---------- קלט: מקלדת ----------
const KEY_TO_DIR = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

document.addEventListener('keydown', (e) => {
  const dir = KEY_TO_DIR[e.key];
  if (!dir || state.screen !== 'game' || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target instanceof HTMLInputElement) return;
  e.preventDefault(); // החצים לא יגללו את הדף
  doMove(dir);
});

// ---------- קלט: מגע ----------
const SWIPE_MIN = 24; // פיקסלים
let touchStart = null;

els.board.addEventListener('touchstart', (e) => {
  if (e.touches.length !== 1) { touchStart = null; return; }
  const t = e.touches[0];
  touchStart = { x: t.clientX, y: t.clientY };
}, { passive: true });

els.board.addEventListener('touchmove', (e) => {
  e.preventDefault(); // ההחלקה על הלוח לא תגלול את הדף
}, { passive: false });

els.board.addEventListener('touchend', (e) => {
  if (!touchStart) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touchStart.x;
  const dy = t.clientY - touchStart.y;
  touchStart = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return;
  // הלוח הוא LTR, ולכן dx חיובי = ימינה, בלי קשר לכיוון הדף.
  if (Math.abs(dx) > Math.abs(dy)) doMove(dx > 0 ? 'right' : 'left');
  else doMove(dy > 0 ? 'down' : 'up');
});

els.board.addEventListener('touchcancel', () => { touchStart = null; });

// ---------- כפתורים ----------
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  switch (btn.dataset.action) {
    case 'new-game':
      startNewGame();
      break;
    case 'continue':
      state.game.keepPlaying = true;
      els.overlayWin.hidden = true;
      persistGame();
      break;
    case 'leaderboard':
      openLeaderboard();
      break;
    case 'back':
      if (state.returnTo === 'game' && state.nickname) enterGame();
      else show('welcome');
      break;
    default:
      break;
  }
});

els.form.addEventListener('submit', (e) => {
  e.preventDefault();
  const res = validateNickname(els.nickInput.value);
  if (!res.ok) {
    els.nickError.textContent = res.error;
    els.nickError.hidden = false;
    els.nickInput.setAttribute('aria-invalid', 'true');
    els.nickInput.focus();
    return;
  }
  els.nickError.hidden = true;
  els.nickInput.removeAttribute('aria-invalid');
  state.nickname = res.nickname;
  store.set(KEYS.nickname, state.nickname);
  enterGame();
});

// ---------- אתחול ----------
buildBoard();
els.nickInput.value = state.nickname;
if (state.nickname && loadSavedGame()) {
  enterGame(); // רענון באמצע משחק – ממשיכים מאותה נקודה
} else {
  show('welcome');
}
