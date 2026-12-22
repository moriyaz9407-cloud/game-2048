# CLAUDE.md – הנחיות לפרויקט 2048

מסמך הדרישות המלא: `PRD.md`. אם יש סתירה – ה-PRD קובע.

## עקרונות
- HTML, CSS ו-JavaScript רגילים (ES modules). **בלי framework, בלי bundler ובלי שלב build.**
- `public/` הוא מה שמתפרסם ל-Firebase Hosting, כמו שהוא.
- `public/js/game.js` – לוגיקה טהורה בלבד: **ללא DOM וללא Firebase**. אקראיות מוזרקת (`rng`) כדי שאפשר לבדוק.
- `public/js/ui.js` – מסכים, ציור, מקלדת ומגע. `public/js/firebase.js` – Auth, שמירה ולוח מובילים.
- Firebase JS SDK נטען מ-CDN של gstatic בגרסה נעולה.

## חובה
- כינויים ושאר טקסט ממשתמשים מוצגים עם `textContent`, **לעולם לא** `innerHTML`.
- הממשק `dir="rtl"`, אבל הלוח תמיד `direction: ltr`, כדי שהחצים וההחלקות לא יתהפכו.
- ההחלקה על הלוח לא גוללת את הדף (`touch-action: none` + `preventDefault`).
- הגדרות ה-Web App של Firebase אינן סוד. **מפתח Service Account סודי**: רק ב-GitHub Secrets, לא במאגר ולא בצ'אט.
- כל שינוי בכללי השמירה חייב להתאים ל-`firestore.rules` (סעיף 7 ב-PRD).
- כלל הכינוי (`public/js/nickname.js`) וה-`matches` ב-`firestore.rules` חייבים להישאר זהים.
- בסוף כל שלב שצריך פרסום: PR ל-`main`. המשתמש ממזג ב-GitHub.

## בדיקות
```bash
npm test
```
`node:test` המובנה, ללא תלויות. כל שינוי ב-`game.js` מלווה בבדיקה ב-`tests/game.test.js`.

כללי Firestore (דורש `npm ci` ו-Java 25 ומעלה):
```bash
npm run test:rules
```
כל שינוי ב-`firestore.rules` מלווה בבדיקה ב-`tests/rules.test.js`. דוגמאות הכינוי ב-`tests/fixtures/nicknames.js` משותפות ל-JS ולכללים.

## הרצה מקומית
```bash
npx serve public
```
(מודולי ES לא נטענים מ-`file://`, צריך שרת.)

מול האמולטורים, בלי לגעת בנתונים האמיתיים:
```bash
npx firebase emulators:start --only auth,firestore --project demo-2048
```
ואז לפתוח `http://localhost:<port>/?emulator`. `firebase.js` מתחבר לאמולטורים רק כשהכתובת היא localhost ויש בה `?emulator`.

## Git
- commit אחד לפחות לכל שלב מסעיף 10 ב-PRD.
- הפרסום ל-Hosting ולכללי Firestore אוטומטי ב-push ל-`main` (`.github/workflows/deploy.yml`), אחרי ש-`npm test` ו-`npm run test:rules` עוברים. פרויקט: `game-2048-1fe25`.
