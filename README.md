# 2048 – לוח מובילים משותף

משחק 2048 בדפדפן, למחשב ולטלפון, עם לוח מובילים משותף (Firebase). פרטים מלאים ב-[PRD.md](PRD.md).

**לשחק:** https://game-2048-1fe25.web.app

## הרצה מקומית
```bash
npx serve public
```
ואז לפתוח את הכתובת שמודפסת. (מודולי ES לא נטענים מ-`file://`.)

## בדיקות
```bash
npm test
```
נדרש Node.js 20 ומעלה. אין תלויות להתקנה.

בדיקות כללי Firestore מול האמולטור (דורש Java 25 ומעלה):
```bash
npm ci
npm run test:rules
```

## פרסום
כל push ל-`main` מריץ את `.github/workflows/deploy.yml`:
1. `npm test` ו-`npm run test:rules`. אם בדיקה נכשלת, אין פרסום.
2. התחברות עם הסוד `FIREBASE_SERVICE_ACCOUNT`, שהוא JSON של Service Account ונשמר רק ב-GitHub Secrets.
3. `firebase deploy --only hosting,firestore:rules` לפרויקט `game-2048-1fe25`.

אפשר להריץ את הפרסום גם ידנית: לשונית Actions → deploy → Run workflow.

ה-roles שה-Service Account צריך:
- Firebase Hosting Admin
- Firebase Rules Admin
- Service Usage Consumer
- API Keys Viewer

הגדרות ה-Web App (`public/js/firebase-config.js`) אינן סוד. ההגנה על הנתונים היא `firestore.rules`.
