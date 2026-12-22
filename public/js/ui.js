// מסכים, ציור הלוח, מקלדת ומגע.
import { Game, SIZE } from './game.js';
import { validateNickname } from './nickname.js';

// ---------- אחסון מקומי (עמיד לדפדפנים שחוסמים localStorage) ----------
const KEYS = { nickname: '2048.nickname', best: '2048.best', game: '2048.game', pending: '2048.pendingSave' };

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
  retrySave: $('#retry-save'),
  cloudBanner: $('#cloud-banner'),
  lbMessage: $('#lb-message'),
  lbTable: $('#lb-table'),
  lbBody: $('#lb-body'),
};

const state = {
  // כינוי שמור שלא עומד בכללים הנוכחיים (למשל מגרסה קודמת) נדחה, ונבקש חדש.
  nickname: (() => { const r = validateNickname(store.get(KEYS.nickname)); return r.ok ? r.nickname : ''; })(),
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

/** מפעיל אנימציה מחדש גם אם אותו class כבר על התא. */
function animate(cell, name) {
  cell.classList.remove('appear', 'pop');
  void cell.offsetWidth; // reflow, כדי שהדפדפן יתחיל את האנימציה מההתחלה
  cell.classList.add(name);
}

/**
 * מצייר את הלוח. effects (לא חובה): אילו משבצות לאנימציה.
 * @param {{newTiles?: Array<[number, number]>, merged?: Array<[number, number]>}} [effects]
 */
function render(effects = {}) {
  const { game } = state;
  const cells = els.board.children;
  game.board.flat().forEach((value, i) => {
    const cell = cells[i];
    if (!value) cell.classList.remove('appear', 'pop');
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
  for (const [r, c] of effects.merged ?? []) animate(cells[r * SIZE + c], 'pop');
  for (const [r, c] of effects.newTiles ?? []) animate(cells[r * SIZE + c], 'appear');
  els.score.textContent = String(game.score);
  els.best.textContent = String(Math.max(state.best, game.score));
}

/** משבצות שאינן ריקות – לאנימציית הופעה של משחק חדש. */
function filledCells(board) {
  const out = [];
  board.forEach((row, r) => row.forEach((v, c) => { if (v) out.push([r, c]); }));
  return out;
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

// ---------- לוח מובילים משותף (Firebase) ----------
// firebase.js נטען דינמית: אם ה-SDK לא נטען או שאין חיבור, המשחק ממשיך לעבוד בלעדיו.
const cloud = { api: null, ready: null };

/** מתחבר ל-Firebase פעם אחת (ומנסה שוב אם נכשל). Firestore הוא מקור האמת לשיא. */
function initCloud() {
  if (!cloud.ready) {
    cloud.ready = (async () => {
      cloud.api ??= await import('./firebase.js');
      const mine = await cloud.api.getMyScore();
      const pending = readPending();
      setBest(Math.max(mine?.score ?? 0, pending?.score ?? 0));
      // שמירה שנכשלה לא הופכת את החיבור ל"לא זמין": הממתין נשאר וננסה שוב בהמשך.
      if (pending) await flushPending().catch(() => {});
      setCloudBanner(false);
    })().catch((err) => {
      cloud.ready = null; // ננסה שוב בפעם הבאה
      setCloudBanner(true);
      console.warn('Firebase לא זמין:', err);
      throw err;
    });
  }
  return cloud.ready;
}

/** באנר במסך המשחק: לוח המובילים אינו זמין, אבל אפשר להמשיך לשחק (PRD סעיף 9). */
function setCloudBanner(visible) {
  els.cloudBanner.hidden = !visible;
}

// הדפדפן איבד חיבור: מציגים את הבאנר. החיבור חזר: מתחברים שוב ושולחים שיא שממתין, בלי לחיצה.
window.addEventListener('offline', () => setCloudBanner(true));
window.addEventListener('online', async () => {
  try {
    await initCloud();
    await flushPending();
    setCloudBanner(false);
    if (els.retrySave.hidden === false) setSaveStatus('saved');
  } catch {
    setCloudBanner(true);
  }
});

function setBest(value) {
  state.best = value;
  store.set(KEYS.best, String(value));
  if (state.game) render();
}

function readPending() {
  try {
    const p = JSON.parse(store.get(KEYS.pending));
    return p && Number.isInteger(p.score) && p.score > 0 ? p : null;
  } catch {
    return null;
  }
}

class SaveRejected extends Error {}

/**
 * שולח את השיא שממתין לשמירה (אם יש).
 * לפני כן קורא את המסמך: אם בשרת כבר יש ניקוד שווה או גבוה (כתיבה קודמת שהגיעה באיחור),
 * אין מה לשלוח – והכללים ממילא היו דוחים ניקוד שאינו גבוה מהקודם.
 * @returns {Promise<'none'|'saved'>} זורק שגיאה אם השמירה נכשלה,
 *   ו-SaveRejected אם השרת דחה אותה (אין טעם לנסות שוב).
 */
async function flushPending() {
  const pending = readPending();
  if (!pending) return 'none';
  if (!cloud.api) throw new Error('Firebase לא נטען');
  const mine = await cloud.api.getMyScore();
  try {
    if (!mine || mine.score < pending.score) await cloud.api.saveScore(pending);
  } catch (err) {
    if (err?.code !== 'permission-denied') throw err;
    // הכללים דחו את התוצאה – היא לא תתקבל גם בניסיון חוזר, ולכן לא נשאיר אותה ממתינה.
    if (readPending()?.score === pending.score) store.remove(KEYS.pending);
    setBest(mine?.score ?? 0);
    throw new SaveRejected('rejected');
  }
  if (readPending()?.score === pending.score) store.remove(KEYS.pending);
  return 'saved';
}

const SAVE_TEXT = {
  saving: 'שומר בלוח המובילים…',
  saved: 'נשמר בלוח המובילים.',
  notRecord: 'לא נשבר השיא, ולכן התוצאה לא נשמרה.',
  failed: 'השמירה נכשלה. התוצאה שמורה במכשיר וננסה שוב.',
  rejected: 'השרת דחה את התוצאה, ולכן היא לא נשמרה.',
};

function setSaveStatus(kind) {
  els.saveStatus.textContent = kind ? SAVE_TEXT[kind] : '';
  els.saveStatus.classList.toggle('error', kind === 'failed' || kind === 'rejected');
  els.retrySave.hidden = kind !== 'failed';
}

/** שומר את השיא הממתין ומעדכן את חלון הסיום. */
async function saveNow() {
  setSaveStatus('saving');
  try {
    await initCloud();      // אם כבר מחובר – מיידי
    await flushPending();   // אם initCloud כבר שמר – לא שולח שוב
    setSaveStatus('saved');
  } catch (err) {
    setSaveStatus(err instanceof SaveRejected ? 'rejected' : 'failed');
  }
}

// ---------- תוצאות ----------
/**
 * רושם את תוצאת המשחק הנוכחי (פעם אחת בלבד).
 * שיא חדש נשמר קודם ב-localStorage (pendingSave), ואז נשלח ל-Firestore.
 * @returns {{newRecord: boolean, already: boolean}}
 */
function recordResult() {
  const { game } = state;
  if (state.recorded) return { newRecord: false, already: true };
  state.recorded = true;
  let newRecord = false;
  if (game.started && game.score > state.best) {
    newRecord = true;
    store.set(KEYS.pending, JSON.stringify({ nickname: state.nickname, score: game.score, maxTile: game.maxTile }));
    setBest(game.score);
  }
  persistGame();
  return { newRecord, already: false };
}

function showGameOver() {
  const { game } = state;
  const { newRecord, already } = recordResult();
  if (!already) {
    els.finalScore.textContent = String(game.score);
    els.finalTile.textContent = String(game.maxTile);
    els.finalRecord.textContent = newRecord ? 'שיא אישי חדש!' : `השיא האישי שלך: ${state.best}`;
    els.finalRecord.classList.toggle('new', newRecord);
    if (newRecord) saveNow();
    else setSaveStatus(game.score > 0 ? 'notRecord' : null);
  }
  els.overlayWin.hidden = true;
  els.overlayOver.hidden = false;
  els.overlayOver.querySelector('.btn-primary').focus();
}

// ---------- משחק ----------
function startNewGame() {
  if (state.game && !state.recorded && recordResult().newRecord) {
    // "משחק חדש" באמצע משחק ששבר שיא: שומרים ברקע. אם נכשל – נשאר ממתין וננסה שוב.
    initCloud().then(flushPending).catch(() => {});
  }
  state.game = new Game();
  state.recorded = false;
  els.overlayWin.hidden = true;
  els.overlayOver.hidden = true;
  persistGame();
  render({ newTiles: filledCells(state.game.board) });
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
  render({ merged: res.merged, newTiles: res.newTile ? [res.newTile] : [] });
  if (res.gained) els.live.textContent = `+${res.gained}, ניקוד ${state.game.score}`;
  if (state.game.over) {
    showGameOver();
  } else if (res.justWon && !state.game.keepPlaying) {
    els.overlayWin.hidden = false;
    els.overlayWin.querySelector('.btn-primary').focus();
  }
}

// ---------- לוח מובילים ----------
let lbRequest = 0;

function lbRow(cells, className) {
  const tr = document.createElement('tr');
  if (className) tr.className = className;
  for (const text of cells) {
    const td = document.createElement('td');
    td.textContent = String(text); // כינויים תמיד כטקסט, לעולם לא HTML
    tr.append(td);
  }
  return tr;
}

async function openLeaderboard() {
  state.returnTo = state.screen === 'leaderboard' ? state.returnTo : state.screen;
  const request = ++lbRequest;
  els.lbTable.hidden = true;
  els.lbBody.replaceChildren();
  els.lbMessage.textContent = 'טוען…';
  show('leaderboard');
  try {
    await initCloud();
    await flushPending().catch(() => {}); // כדי שהשיא האחרון שלי יופיע
    const [top, mine] = await Promise.all([cloud.api.getTop10(), cloud.api.getMyScore()]);
    if (request !== lbRequest) return; // נפתח שוב בינתיים
    const me = cloud.api.currentUid();
    if (top.length === 0) {
      els.lbMessage.textContent = 'עדיין אין תוצאות. היו הראשונים!';
      return;
    }
    const rows = top.map((r, i) => lbRow([i + 1, r.nickname, r.score, r.maxTile], r.uid === me ? 'me' : ''));
    if (mine && !top.some((r) => r.uid === me)) {
      rows.push(lbRow(['', '⋯', '', ''], 'separator'));
      rows.push(lbRow(['—', mine.nickname, mine.score, mine.maxTile], 'me'));
    }
    els.lbBody.replaceChildren(...rows);
    els.lbMessage.textContent = '';
    els.lbTable.hidden = false;
  } catch {
    if (request === lbRequest) els.lbMessage.textContent = 'לוח המובילים אינו זמין כרגע. אפשר להמשיך לשחק.';
  }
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
    case 'retry-save':
      saveNow();
      break;
    case 'leaderboard':
      openLeaderboard();
      break;
    case 'change-nickname':
      els.nickInput.value = state.nickname;
      els.nickError.hidden = true;
      show('welcome');
      els.nickInput.focus();
      els.nickInput.select();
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
initCloud().catch(() => {}); // מתחברים ברקע; עד אז מוצג השיא מ-localStorage
if (state.nickname && loadSavedGame()) {
  enterGame(); // רענון באמצע משחק – ממשיכים מאותה נקודה
} else {
  show('welcome');
}
