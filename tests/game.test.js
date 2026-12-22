import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  slideRowLeft, move, addRandomTile, canMove, maxTile, hasWon, emptyCells, Game,
} from '../public/js/game.js';

/** rng דטרמיניסטי שמחזיר את הערכים לפי הסדר (במחזוריות). */
function seq(...values) {
  let i = 0;
  return () => values[i++ % values.length];
}

describe('דוגמאות המיזוג מסעיף 2 ב-PRD (תנועה שמאלה)', () => {
  const cases = [
    { input: [2, 2, 2, 2], output: [4, 4, 0, 0], gained: 8 },
    { input: [2, 2, 2, 0], output: [4, 2, 0, 0], gained: 4 },
    { input: [4, 2, 2, 0], output: [4, 4, 0, 0], gained: 4 },
    { input: [2, 0, 0, 2], output: [4, 0, 0, 0], gained: 4 },
  ];
  for (const { input, output, gained } of cases) {
    test(`[${input}] -> [${output}] +${gained}`, () => {
      const res = slideRowLeft(input);
      assert.deepEqual(res.row, output);
      assert.equal(res.gained, gained);
      assert.equal(res.moved, true);
    });
  }

  test('[2, 4, 8, 16] -> ללא שינוי, לא נוסף אריח', () => {
    const res = slideRowLeft([2, 4, 8, 16]);
    assert.deepEqual(res.row, [2, 4, 8, 16]);
    assert.equal(res.gained, 0);
    assert.equal(res.moved, false);

    const game = new Game(seq(0));
    game.board = [
      [2, 4, 8, 16],
      [4, 8, 16, 32],
      [2, 4, 8, 16],
      [4, 8, 16, 32],
    ];
    const before = JSON.stringify(game.board);
    const r = game.move('left');
    assert.equal(r.moved, false);
    assert.equal(r.newTile, null);
    assert.equal(JSON.stringify(game.board), before);
    assert.equal(game.score, 0);
  });
});

describe('slideRowLeft – מקרים נוספים', () => {
  test('8+8 מוסיף 16', () => {
    assert.deepEqual(slideRowLeft([8, 8, 0, 0]), { row: [16, 0, 0, 0], gained: 16, moved: true, merged: [0] });
  });
  test('אריח ממוזג לא מתמזג שוב באותו מהלך', () => {
    assert.deepEqual(slideRowLeft([4, 4, 8, 0]).row, [8, 8, 0, 0]);
  });
  test('החלקה בלי מיזוג', () => {
    const res = slideRowLeft([0, 0, 0, 2]);
    assert.deepEqual(res.row, [2, 0, 0, 0]);
    assert.equal(res.gained, 0);
    assert.equal(res.moved, true);
  });
  test('שורה ריקה לא זזה', () => {
    assert.equal(slideRowLeft([0, 0, 0, 0]).moved, false);
  });
});

describe('move – ארבעת הכיוונים', () => {
  const board = [
    [2, 0, 2, 4],
    [0, 4, 0, 4],
    [2, 0, 0, 0],
    [2, 4, 8, 8],
  ];

  test('שמאלה', () => {
    const res = move(board, 'left');
    assert.deepEqual(res.board, [
      [4, 4, 0, 0],
      [8, 0, 0, 0],
      [2, 0, 0, 0],
      [2, 4, 16, 0],
    ]);
    assert.equal(res.gained, 4 + 8 + 16);
  });

  test('ימינה – מיזוג מתחיל מימין', () => {
    const res = move(board, 'right');
    assert.deepEqual(res.board, [
      [0, 0, 4, 4],
      [0, 0, 0, 8],
      [0, 0, 0, 2],
      [0, 2, 4, 16],
    ]);
    assert.deepEqual(move([[2, 2, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], 'right').board[0], [0, 0, 2, 4]);
  });

  test('למעלה', () => {
    const res = move(board, 'up');
    assert.deepEqual(res.board, [
      [4, 8, 2, 8],
      [2, 0, 8, 8],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ]);
    assert.equal(res.gained, 4 + 8 + 8);
  });

  test('למטה – מיזוג מתחיל מלמטה', () => {
    const res = move(board, 'down');
    assert.deepEqual(res.board, [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [2, 0, 2, 8],
      [4, 8, 8, 8],
    ]);
  });

  test('הלוח המקורי לא משתנה', () => {
    const copy = JSON.stringify(board);
    move(board, 'left');
    assert.equal(JSON.stringify(board), copy);
  });

  test('merged מחזיר קואורדינטות בלוח המקורי', () => {
    const res = move([[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 2], [0, 0, 0, 2]], 'down');
    assert.deepEqual(res.merged, [[3, 3]]);
    const res2 = move([[0, 0, 2, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], 'right');
    assert.deepEqual(res2.merged, [[0, 3]]);
  });

  test('כיוון לא חוקי זורק שגיאה', () => {
    assert.throws(() => move(board, 'sideways'));
  });
});

describe('אריח חדש', () => {
  const almostFull = [
    [2, 4, 2, 4],
    [4, 2, 4, 2],
    [2, 4, 0, 4],
    [4, 2, 4, 2],
  ];

  test('rng < 0.9 נותן 2, אחרת 4, במשבצת ריקה', () => {
    assert.equal(addRandomTile(almostFull, seq(0, 0.89)).board[2][2], 2);
    const res = addRandomTile(almostFull, seq(0, 0.9));
    assert.equal(res.board[2][2], 4);
    assert.deepEqual(res.cell, [2, 2]);
  });

  test('לוח מלא – לא נוסף אריח', () => {
    const board = almostFull.map((r) => r.map((v) => v || 8));
    assert.equal(addRandomTile(board, seq(0)).cell, null);
  });

  test('התפלגות של בערך 90% / 10%', () => {
    let rngState = 12345;
    const rng = () => { rngState = (rngState * 1103515245 + 12345) % 2 ** 31; return rngState / 2 ** 31; };
    let fours = 0;
    const N = 10000;
    for (let i = 0; i < N; i++) {
      const { board, cell } = addRandomTile(almostFull, rng);
      if (board[cell[0]][cell[1]] === 4) fours++;
    }
    assert.ok(fours / N > 0.08 && fours / N < 0.12, `שיעור 4: ${fours / N}`);
  });
});

describe('סיום וניצחון', () => {
  test('canMove: לוח מלא בלי שכנים זהים = סיום', () => {
    assert.equal(canMove([
      [2, 4, 2, 4],
      [4, 2, 4, 2],
      [2, 4, 2, 4],
      [4, 2, 4, 2],
    ]), false);
  });
  test('canMove: לוח מלא עם שכנים זהים אנכית = לא סיום', () => {
    assert.equal(canMove([
      [2, 4, 2, 4],
      [4, 2, 4, 2],
      [2, 4, 2, 8],
      [4, 2, 4, 8],
    ]), true);
  });
  test('canMove: יש משבצת ריקה', () => {
    assert.equal(canMove([
      [2, 4, 2, 4],
      [4, 2, 4, 2],
      [2, 4, 0, 4],
      [4, 2, 4, 2],
    ]), true);
  });
  test('maxTile / hasWon', () => {
    const b = [[2, 0, 0, 0], [0, 2048, 0, 0], [0, 0, 0, 0], [0, 0, 0, 4]];
    assert.equal(maxTile(b), 2048);
    assert.equal(hasWon(b), true);
    assert.equal(hasWon([[1024, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), false);
  });
});

describe('Game', () => {
  test('משחק חדש מתחיל עם שני אריחים בדיוק', () => {
    for (let i = 0; i < 50; i++) {
      const g = new Game();
      assert.equal(16 - emptyCells(g.board).length, 2);
      assert.equal(g.score, 0);
      assert.ok(g.board.flat().every((v) => v === 0 || v === 2 || v === 4));
    }
  });

  test('מהלך שמשנה את הלוח מוסיף ניקוד ואריח', () => {
    const g = new Game(seq(0, 0));
    g.board = [[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    const r = g.move('left');
    assert.equal(r.moved, true);
    assert.equal(r.gained, 4);
    assert.equal(g.score, 4);
    assert.equal(16 - emptyCells(g.board).length, 2);
    assert.equal(g.board[0][0], 4);
  });

  test('הגעה ל-2048: justWon פעם אחת בלבד, ואפשר להמשיך', () => {
    const g = new Game(seq(0.99, 0));
    g.board = [[1024, 1024, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    const r1 = g.move('left');
    assert.equal(r1.justWon, true);
    assert.equal(g.won, true);
    assert.equal(g.score, 2048);
    const r2 = g.move('right');
    assert.equal(r2.moved, true);
    assert.equal(r2.justWon, false);
  });

  test('מהלך שמסיים את המשחק מסמן over', () => {
    const g = new Game(seq(0, 0)); // אריח חדש = 2 במשבצת הריקה הראשונה
    g.board = [
      [0, 4, 2, 4],
      [2, 4, 2, 4],
      [4, 2, 4, 2],
      [2, 4, 2, 8],
    ];
    // שמאלה: שורה 0 -> [4,2,4,0], ואז 2 נוסף ב-[0,3] -> [4,2,4,2]
    g.move('left');
    assert.deepEqual(g.board[0], [4, 2, 4, 2]);
    assert.equal(g.over, true);
    assert.equal(g.move('right').moved, false);
  });

  test('toJSON / fromJSON משחזרים את המצב', () => {
    const g = new Game();
    g.move('left'); g.move('up'); g.move('right');
    const restored = Game.fromJSON(JSON.parse(JSON.stringify(g)));
    assert.deepEqual(restored.board, g.board);
    assert.equal(restored.score, g.score);
    assert.equal(restored.won, g.won);
  });

  test('fromJSON דוחה נתונים פגומים', () => {
    assert.equal(Game.fromJSON(null), null);
    assert.equal(Game.fromJSON({ board: [[1, 2]], score: 0 }), null);
    assert.equal(Game.fromJSON({ board: [[3, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], score: 0 }), null);
  });
});
