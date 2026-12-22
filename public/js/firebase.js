// התחברות אנונימית, שמירה וקריאת לוח המובילים.
// נטען ב-import() דינמי מ-ui.js: אם ה-SDK לא נטען (אין רשת / CDN חסום), המשחק ממשיך בלעדיו.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAuth, signInAnonymously, onAuthStateChanged, connectAuthEmulator,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, collection, query, orderBy,
  limit, getDocs, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const TIMEOUT_MS = 10000;
const COLLECTION = 'scores';

// בדיקות מקומיות בלבד: http://localhost:<port>/?emulator מתחבר לאמולטורים של Firebase.
const useEmulator = ['localhost', '127.0.0.1'].includes(location.hostname)
  && new URLSearchParams(location.search).has('emulator');

const app = initializeApp(useEmulator ? { ...firebaseConfig, projectId: 'demo-2048', apiKey: 'demo-key' } : firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
if (useEmulator) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

let uid = null;

/** בלי רשת ה-SDK ממתין ללא הגבלה, ולכן כל קריאה מוגבלת בזמן. */
function withTimeout(promise, ms = TIMEOUT_MS) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** מתחבר אנונימית (או משתמש בהתחברות הקיימת בדפדפן). מחזיר uid. */
export async function connect() {
  if (uid) return uid;
  const existing = await withTimeout(new Promise((resolve) => {
    const stop = onAuthStateChanged(auth, (user) => { stop(); resolve(user); });
  }));
  const user = existing || (await withTimeout(signInAnonymously(auth))).user;
  uid = user.uid;
  return uid;
}

export function currentUid() {
  return uid;
}

/** המסמך של השחקן הנוכחי, או null אם עדיין אין לו תוצאה. */
export async function getMyScore() {
  await connect();
  const snap = await withTimeout(getDoc(doc(db, COLLECTION, uid)));
  return snap.exists() ? snap.data() : null;
}

/** שומר שיא חדש. הכללים דוחים ניקוד שאינו גבוה מהקודם. */
export async function saveScore({ nickname, score, maxTile }) {
  await connect();
  await withTimeout(setDoc(doc(db, COLLECTION, uid), {
    nickname, score, maxTile, updatedAt: serverTimestamp(),
  }));
}

/** 10 המובילים, לפי ניקוד בסדר יורד. */
export async function getTop10() {
  await connect();
  const snap = await withTimeout(getDocs(query(collection(db, COLLECTION), orderBy('score', 'desc'), limit(10))));
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
}
