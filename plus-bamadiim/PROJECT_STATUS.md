# PROJECT_STATUS — פלוס במדים

נקודת המשך לפיתוח. (עדכון אחרון: 18.12.2026)

## שלבים
- [x] שלב 1: תשתית, Prisma schema, עיצוב, RBAC, Auth (Auth.js, 2FA, sessions)
- [x] שלב 2: דשבורד מנכ"ל, CRM (Kanban/טבלה/יומן), מכירות, עמלות, תסריטים
- [x] שלב 3: אפליקציית לקוחות (בית, כסף, לימודים, מלווה, פרופיל), שאלון אפיון, הרשמה → תשלום Sandbox → הפעלה
- [x] שלב 4: פורטל מלווים, תיק לקוח, יומן פגישות, צ'אט בזמן אמת
- [x] שלב 5: LMS (קורסים, פרקים, שיעורים, מבחנים, מטלות), בדיקת עבודות, מורה AI
- [x] שלב 6: דוחות כספיים, הוצאות ותקציב, מנויים, תשלומים, החזרים, Webhooks והתאמות
- [x] שלב 7: HR, שיווק (UTM, לוח תוכן עם אישור, דפי נחיתה), שירות ושימור, משימות, הגדרות והרשאות, Audit, יעדים, סימולטור
- [x] שלב 8: משרד סוכני AI
- [x] שלב 9: אתר ציבורי (בית, מסלולים, 3 עמודי מסלול, שאלון התאמה, צור קשר, FAQ, אודות, 4 טיוטות משפטיות), SEO
- [x] שלב 10: Worker (BullMQ), בוט טלגרם, אחסון S3, Docker, גיבויים, בדיקות, תיעוד

## מצב בדיקות (18.12.2026)
lint ✅ · typecheck ✅ · unit+integration 80/80 ✅ · E2E 62/62 ✅ · build ✅. פירוט ב-[docs/TEST_REPORT.md](docs/TEST_REPORT.md).

## דברים פתוחים / הצעדים הבאים
1. להריץ ידנית `APP_ENV=demo npm run demo:reset`. Prisma חוסם הרצה של `migrate reset` על ידי סוכן AI. האיפוס יחיל את תיקון נתוני ההדגמה (פגישות בימים א׳–ה׳ בלבד, בלי חפיפה).
2. `docker compose up --build` ראשון על מכונה עם Docker (לא נבדק בסביבת הפיתוח).
3. חיבור אינטגרציות אמיתיות לפי [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md): סליקה מול מסוף בדיקות, טלגרם, אימייל, AI.
4. רשימת המשימות לפני עלייה לאוויר: [docs/PRELAUNCH.md](docs/PRELAUNCH.md).
5. הרחבת כיסוי הבדיקות למסכים מורכבים (גרירה ב-Kanban, עורך תוכנית לימודים).

## דפוס עבודה בקוד
- דף: Server Component שמתחיל ב-`requirePage(perm)`.
- פעולה: `src/lib/actions/<module>.ts` עם `"use server"` → `runAction(async () => { requireUser(perm) → zod → scope → db → audit → revalidatePath })`.
- רכיב לקוח: `components/<module>/*.tsx` עם `useAct()` (toast ו-refresh).
- תוויות וקבועים בקבצי lib, לא בקבצי page (Next לא מאפשר exports נוספים מדפים).
- משימה מתוזמנת: פונקציה אידמפוטנטית ב-`src/lib/jobs.ts`, רשומה ב-`JOBS` וב-`SCHEDULES`.

## כתובות
- פיתוח: http://localhost:3000 (אתר), `/dashboard` (צוות), `/app` (לקוח), `/api/health`
- פרטי התחברות להדגמה: `.demo-credentials.local.json` (מקומי בלבד, לא ב-git)
