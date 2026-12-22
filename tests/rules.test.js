// בדיקות firestore.rules מול האמולטור. מריצים: npm run test:rules
import { test, before, after, beforeEach, describe } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment, assertFails, assertSucceeds,
} from '@firebase/rules-unit-testing';
import {
  doc, getDoc, setDoc, deleteDoc, collection, getDocs, query, orderBy, limit,
  serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { VALID, INVALID } from './fixtures/nicknames.js';

let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-2048',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); });

const alice = () => env.authenticatedContext('alice').firestore();
const bob = () => env.authenticatedContext('bob').firestore();
const anon = () => env.unauthenticatedContext().firestore();

const valid = (over = {}) => ({
  nickname: 'אליס', score: 1024, maxTile: 128, updatedAt: serverTimestamp(), ...over,
});

/** כותב מסמך קיים בלי לעבור דרך הכללים. */
async function seed(uid, data) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'scores', uid), { updatedAt: Timestamp.now(), ...data });
  });
}

describe('קריאה', () => {
  test('ללא התחברות – נדחית', async () => {
    await seed('alice', { nickname: 'אליס', score: 8, maxTile: 4 });
    await assertFails(getDoc(doc(anon(), 'scores', 'alice')));
    await assertFails(getDocs(collection(anon(), 'scores')));
  });
  test('משתמש מחובר (גם אנונימי) – מותרת, כולל שאילתת 10 המובילים', async () => {
    await seed('alice', { nickname: 'אליס', score: 8, maxTile: 4 });
    await assertSucceeds(getDoc(doc(bob(), 'scores', 'alice')));
    await assertSucceeds(getDocs(query(collection(bob(), 'scores'), orderBy('score', 'desc'), limit(10))));
  });
});

describe('יצירה', () => {
  test('במסמך שלי – מותרת', async () => {
    await assertSucceeds(setDoc(doc(alice(), 'scores', 'alice'), valid()));
  });
  test('במסמך של משתמש אחר – נדחית', async () => {
    await assertFails(setDoc(doc(alice(), 'scores', 'bob'), valid()));
  });
  test('ללא התחברות – נדחית', async () => {
    await assertFails(setDoc(doc(anon(), 'scores', 'alice'), valid()));
  });
  test('שדה נוסף – נדחה', async () => {
    await assertFails(setDoc(doc(alice(), 'scores', 'alice'), valid({ extra: 1 })));
  });
  test('שדה חסר – נדחה', async () => {
    const { maxTile, ...rest } = valid();
    void maxTile;
    await assertFails(setDoc(doc(alice(), 'scores', 'alice'), rest));
  });
  for (const score of [-4, 0, 6, 4000004, 8.5, '16']) {
    test(`ניקוד לא חוקי ${JSON.stringify(score)} – נדחה`, async () => {
      await assertFails(setDoc(doc(alice(), 'scores', 'alice'), valid({ score })));
    });
  }
  test('ניקוד מקסימלי 4,000,000 – מותר', async () => {
    await assertSucceeds(setDoc(doc(alice(), 'scores', 'alice'), valid({ score: 4000000 })));
  });
  for (const maxTile of [2, 3, 6, 262144, '128']) {
    test(`maxTile לא חוקי ${JSON.stringify(maxTile)} – נדחה`, async () => {
      await assertFails(setDoc(doc(alice(), 'scores', 'alice'), valid({ maxTile })));
    });
  }
  test('maxTile 4 ו-131072 – מותרים', async () => {
    await assertSucceeds(setDoc(doc(alice(), 'scores', 'alice'), valid({ maxTile: 4 })));
    await assertSucceeds(setDoc(doc(bob(), 'scores', 'bob'), valid({ maxTile: 131072 })));
  });
  test('updatedAt מהלקוח (לא זמן השרת) – נדחה', async () => {
    await assertFails(setDoc(doc(alice(), 'scores', 'alice'), valid({ updatedAt: Timestamp.now() })));
  });
  test('nickname שאינו מחרוזת – נדחה', async () => {
    await assertFails(setDoc(doc(alice(), 'scores', 'alice'), valid({ nickname: 12345 })));
  });
});

describe('כינוי – אותה רשימת דוגמאות כמו nickname.js', () => {
  for (const nickname of VALID) {
    test(`מותר: ${JSON.stringify(nickname)}`, async () => {
      await assertSucceeds(setDoc(doc(alice(), 'scores', 'alice'), valid({ nickname })));
    });
  }
  for (const nickname of [...INVALID, ' דני', 'דני ', '']) {
    test(`נדחה: ${JSON.stringify(nickname)}`, async () => {
      await assertFails(setDoc(doc(alice(), 'scores', 'alice'), valid({ nickname })));
    });
  }
});

describe('עדכון', () => {
  beforeEach(async () => { await seed('alice', { nickname: 'אליס', score: 1000, maxTile: 128 }); });

  test('ניקוד גבוה יותר – מותר (גם עם כינוי חדש)', async () => {
    await assertSucceeds(setDoc(doc(alice(), 'scores', 'alice'), valid({ score: 1004, nickname: 'Alice' })));
  });
  test('ניקוד נמוך יותר – נדחה', async () => {
    await assertFails(setDoc(doc(alice(), 'scores', 'alice'), valid({ score: 996 })));
  });
  test('ניקוד שווה – נדחה', async () => {
    await assertFails(setDoc(doc(alice(), 'scores', 'alice'), valid({ score: 1000 })));
  });
  test('מסמך של משתמש אחר – נדחה', async () => {
    await assertFails(setDoc(doc(bob(), 'scores', 'alice'), valid({ score: 2000 })));
  });
});

describe('מחיקה ונתיבים אחרים', () => {
  test('מחיקה – נדחית, גם במסמך שלי', async () => {
    await seed('alice', { nickname: 'אליס', score: 8, maxTile: 4 });
    await assertFails(deleteDoc(doc(alice(), 'scores', 'alice')));
  });
  test('אוסף אחר – חסום לקריאה ולכתיבה', async () => {
    await assertFails(setDoc(doc(alice(), 'other', 'alice'), { a: 1 }));
    await assertFails(getDoc(doc(alice(), 'other', 'alice')));
  });
  test('תת-אוסף תחת scores – חסום', async () => {
    await assertFails(setDoc(doc(alice(), 'scores', 'alice', 'sub', 'x'), { a: 1 }));
  });
});
