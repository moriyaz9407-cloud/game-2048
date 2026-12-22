# 2048 – לוח מובילים משותף

משחק 2048 בדפדפן, למחשב ולטלפון. נכנסים עם כינוי, משחקים, והשיא שלכם נשמר בלוח מובילים משותף לכל משתתפי הקורס.

**לשחק:** https://game-2048-1fe25.web.app

דרישות מלאות: [PRD.md](PRD.md).

## איך משחקים
- **מחשב:** מקשי החצים.
- **טלפון:** החלקת אצבע על הלוח.
- שני אריחים זהים שנפגשים מתמזגים לאריח בערך כפול, והערך החדש נוסף לניקוד. המטרה: אריח 2048. אחרי שמגיעים אליו אפשר להמשיך לשחק.
- המשחק נגמר כשאין משבצת ריקה ואין שני אריחים שכנים זהים.
- השיא נשמר בלוח המובילים בסיום משחק, או בלחיצה על "משחק חדש" באמצע, אבל רק אם שברתם את השיא האישי.
- רענון הדף לא מאבד את המשחק הנוכחי.

## פרטיות
- הכניסה אנונימית (Firebase Anonymous Auth). אין אימייל, סיסמה או שם מלא.
- **הכינוי מוצג לכולם.** לא כדאי להשתמש בשם מלא.
- כינוי: 2–12 תווים מתוך אותיות בעברית ובאנגלית, ספרות, רווח, מקף וקו תחתון.
- ניקוי נתוני הדפדפן או מעבר למכשיר אחר יוצרים שחקן חדש.

## כשאין חיבור
אפשר לשחק גם בלי חיבור ל-Firebase. במקרה כזה מופיעה הודעה שלוח המובילים אינו זמין.
- שיא שלא נשמר נשאר במכשיר, ונשלח לבד כשהחיבור חוזר.
- אפשר גם ללחוץ "נסה שוב" בחלון הסיום.

## מבנה
HTML, CSS ו-JavaScript רגילים, בלי framework ובלי שלב build. הקבצים מתוך `public/` מתפרסמים כמו שהם.

```text
public/index.html, style.css
public/js/game.js            לוגיקת המשחק (ללא DOM וללא Firebase)
public/js/nickname.js        אימות כינוי (זהה לכלל ב-firestore.rules)
public/js/ui.js              מסכים, ציור, מקלדת, מגע, אנימציות
public/js/firebase.js        התחברות, שמירה, לוח מובילים (SDK מ-gstatic, גרסה נעולה)
public/js/firebase-config.js הגדרות ה-Web App (אינן סוד)
firestore.rules              כללי אבטחה
tests/                       בדיקות לוגיקה, כינוי וכללים
.github/workflows/deploy.yml בדיקות ופרסום אוטומטי
```

## הרצה מקומית
```bash
npx serve public
```
ואז לפתוח את הכתובת שמודפסת. מודולי ES לא נטענים מ-`file://`.

כדי לבדוק מול האמולטורים של Firebase, בלי לגעת בנתונים האמיתיים (דורש `npm ci` ו-Java 25 ומעלה):
```bash
npx firebase emulators:start --only auth,firestore --project demo-2048
```
ואז לפתוח `http://localhost:<port>/?emulator`.

## בדיקות
בדיקות לוגיקת המשחק ואימות הכינוי, ב-`node:test` המובנה. דורש Node.js 20 ומעלה, בלי תלויות:
```bash
npm test
```

בדיקות כללי Firestore מול האמולטור (Java 25 ומעלה):
```bash
npm ci
```
```bash
npm run test:rules
```

## פרסום
כל push ל-`main` מריץ את `.github/workflows/deploy.yml`:
1. `npm ci`, ואז `npm test` ו-`npm run test:rules`. אם בדיקה נכשלת, אין פרסום.
2. התחברות עם הסוד `FIREBASE_SERVICE_ACCOUNT`, שהוא JSON של Service Account ונשמר **רק** ב-GitHub Secrets.
3. `firebase deploy --only hosting,firestore:rules` לפרויקט `game-2048-1fe25`.

אפשר להריץ את הפרסום גם ידנית: לשונית Actions → deploy → Run workflow.

### הקמה בפרויקט Firebase חדש
1. ב-[Firebase Console](https://console.firebase.google.com):
   - ליצור פרויקט, ולהוסיף לו Web App.
   - להעתיק את `firebaseConfig` ל-`public/js/firebase-config.js`.
2. להפעיל Authentication → Sign-in method → **Anonymous**.
3. ליצור **Firestore Database**.
4. ב-Google Cloud Console → IAM → Service Accounts:
   - ליצור Service Account עם ה-roles: Firebase Hosting Admin, Firebase Rules Admin, Service Usage Consumer ו-API Keys Viewer.
   - ליצור לו מפתח JSON.
5. לשמור את ה-JSON ב-GitHub → Settings → Secrets and variables → Actions בשם `FIREBASE_SERVICE_ACCOUNT`, ולמחוק את הקובץ מהמחשב. **לעולם לא** להכניס אותו למאגר.
6. לעדכן את מזהה הפרויקט ב-`.firebaserc` וב-`deploy.yml`.

## מגבלה ידועה
הניקוד מחושב בדפדפן, ולכן משתמש טכני יכול לשלוח ניקוד מזויף בטווח שהכללים מתירים. הכללים מגבילים את הטווח: ניקוד שמתחלק ב-4, עד 4,000,000, ורק במסמך של המשתמש עצמו. מניעה מלאה דורשת אימות בצד שרת, וזה מחוץ להיקף הפרויקט.
