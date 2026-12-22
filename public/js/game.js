// לוגיקת המשחק בלבד – ללא DOM וללא Firebase.
// לוח = מערך של 4 שורות, כל שורה מערך של 4 מספרים (0 = משבצת ריקה).

export const SIZE = 4;
export const WIN_TILE = 2048;

/** @typedef {'left'|'right'|'up'|'down'} Direction */
export const DIRECTIONS = ['left', 'right', 'up', 'down'];

export function emptyBoard() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
}

export function cloneBoard(board) {
  return board.map((row) => row.slice());
}

/**
 * מחליק שורה שמאלה וממזג. כל אריח מתמזג פעם אחת לכל היותר,
 * והמיזוג מתחיל מהצד שאליו זזים (שמאל).
 * @returns {{row: number[], gained: number, moved: boolean, merged: number[]}}
 *   merged – האינדקסים בשורה החדשה שבהם נוצר אריח ממוזג.
 */
export function slideRowLeft(row) {
  const tiles = row.filter((v) => v !== 0);
  const out = [];
  const merged = [];
  let gained = 0;
  for (let i = 0; i < tiles.length; i++) {
    if (i + 1 < tiles.length && tiles[i] === tiles[i + 1]) {
      const value = tiles[i] * 2;
      merged.push(out.length);
      out.push(value);
      gained += value;
      i++; // האריח השני נבלע
    } else {
      out.push(tiles[i]);
    }
  }
  while (out.length < row.length) out.push(0);
  const moved = out.some((v, i) => v !== row[i]);
  return { row: out, gained, moved, merged };
}

function transpose(board) {
  return board[0].map((_, c) => board.map((row) => row[c]));
}

function reverseRows(board) {
  return board.map((row) => row.slice().reverse());
}

/**
 * מבצע מהלך. הלוח המקורי לא משתנה.
 * @param {number[][]} board
 * @param {Direction} dir
 * @returns {{board: number[][], gained: number, moved: boolean, merged: Array<[number, number]>}}
 *   merged – קואורדינטות [שורה, עמודה] של אריחים שנוצרו ממיזוג.
 */
export function move(board, dir) {
  if (!DIRECTIONS.includes(dir)) throw new Error(`כיוון לא חוקי: ${dir}`);
  // ממירים כל כיוון ל"שמאלה", מחליקים, וממירים חזרה.
  const toLeft = {
    left: (b) => b,
    right: reverseRows,
    up: transpose,
    down: (b) => reverseRows(transpose(b)),
  }[dir];
  const fromLeft = {
    left: (b) => b,
    right: reverseRows,
    up: transpose,
    down: (b) => transpose(reverseRows(b)),
  }[dir];
  // ממפה [r, c] בלוח ה"שמאלה" לקואורדינטה בלוח המקורי.
  const mapCoord = {
    left: (r, c) => [r, c],
    right: (r, c) => [r, SIZE - 1 - c],
    up: (r, c) => [c, r],
    down: (r, c) => [SIZE - 1 - c, r],
  }[dir];

  const rotated = toLeft(board);
  let gained = 0;
  let moved = false;
  const merged = [];
  const slid = rotated.map((row, r) => {
    const res = slideRowLeft(row);
    gained += res.gained;
    moved = moved || res.moved;
    for (const c of res.merged) merged.push(mapCoord(r, c));
    return res.row;
  });
  return { board: fromLeft(slid), gained, moved, merged };
}

export function emptyCells(board) {
  const cells = [];
  board.forEach((row, r) => row.forEach((v, c) => { if (v === 0) cells.push([r, c]); }));
  return cells;
}

/**
 * מוסיף אריח במשבצת ריקה אקראית: 2 בהסתברות 90%, 4 בהסתברות 10%.
 * @param {() => number} rng מחזיר מספר ב-[0, 1)
 * @returns {{board: number[][], cell: [number, number] | null}}
 */
export function addRandomTile(board, rng = Math.random) {
  const cells = emptyCells(board);
  if (cells.length === 0) return { board, cell: null };
  const [r, c] = cells[Math.floor(rng() * cells.length)];
  const next = cloneBoard(board);
  next[r][c] = rng() < 0.9 ? 2 : 4;
  return { board: next, cell: [r, c] };
}

export function canMove(board) {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const v = board[r][c];
      if (v === 0) return true;
      if (c + 1 < SIZE && board[r][c + 1] === v) return true;
      if (r + 1 < SIZE && board[r + 1][c] === v) return true;
    }
  }
  return false;
}

export function maxTile(board) {
  return Math.max(...board.flat());
}

export function hasWon(board) {
  return maxTile(board) >= WIN_TILE;
}

/**
 * מצב משחק שלם. ניתן לשמירה כ-JSON (toJSON / Game.fromJSON).
 */
export class Game {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.reset();
  }

  reset() {
    let board = emptyBoard();
    board = addRandomTile(board, this.rng).board;
    board = addRandomTile(board, this.rng).board;
    this.board = board;
    this.score = 0;
    this.won = false;          // הגיע ל-2048 (ההודעה מוצגת פעם אחת)
    this.keepPlaying = false;  // בחר "להמשיך" אחרי ניצחון
    this.over = false;
    this.moves = 0;
  }

  get maxTile() {
    return maxTile(this.board);
  }

  /** האם המשחק "התחיל" – כלומר יש מה לשמור. */
  get started() {
    return this.moves > 0;
  }

  /**
   * @param {Direction} dir
   * @returns {{moved: boolean, gained: number, merged: Array<[number, number]>,
   *   newTile: [number, number] | null, justWon: boolean}}
   */
  move(dir) {
    const none = { moved: false, gained: 0, merged: [], newTile: null, justWon: false };
    if (this.over) return none;
    const res = move(this.board, dir);
    if (!res.moved) return none;
    const added = addRandomTile(res.board, this.rng);
    this.board = added.board;
    this.score += res.gained;
    this.moves++;
    let justWon = false;
    if (!this.won && hasWon(this.board)) {
      this.won = true;
      justWon = true;
    }
    this.over = !canMove(this.board);
    return { moved: true, gained: res.gained, merged: res.merged, newTile: added.cell, justWon };
  }

  toJSON() {
    return {
      board: this.board,
      score: this.score,
      won: this.won,
      keepPlaying: this.keepPlaying,
      over: this.over,
      moves: this.moves,
    };
  }

  /** משחזר משחק שמור; מחזיר null אם הנתונים פגומים. */
  static fromJSON(data, rng = Math.random) {
    const ok = data
      && Array.isArray(data.board) && data.board.length === SIZE
      && data.board.every((row) => Array.isArray(row) && row.length === SIZE
        && row.every((v) => Number.isInteger(v) && v >= 0 && (v === 0 || (v & (v - 1)) === 0)))
      && Number.isInteger(data.score) && data.score >= 0;
    if (!ok) return null;
    const game = new Game(rng);
    game.board = cloneBoard(data.board);
    game.score = data.score;
    game.won = Boolean(data.won);
    game.keepPlaying = Boolean(data.keepPlaying);
    game.moves = Number.isInteger(data.moves) ? data.moves : 1;
    game.over = !canMove(game.board);
    return game;
  }
}
