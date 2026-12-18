# דוח בדיקות

תאריך ההרצה: 18.12.2026 · סביבה: קונטיינר פיתוח (Linux, Node 22, PostgreSQL 16, Redis 7, Chromium)

## סיכום
| בדיקה | פקודה | תוצאה |
|---|---|---|
| Lint | `npm run lint` (0 אזהרות מותרות) | ✅ עבר |
| Typecheck | `npm run typecheck` | ✅ עבר |
| Unit + Integration | `npm test` | ✅ **80/80** (11 קבצים). הורץ פעמיים ברצף, יציב |
| E2E (Playwright) | `npm run test:e2e` | ✅ **62/62** (Desktop Chrome + iPhone 13) |
| Build | `npm run build` | ✅ עבר. בדיקת עשן בשרת ייצור (`next start`) החזירה 200 וכותרות אבטחה |
| Worker | `npm run worker -- --run=<job>` לכל 9 המשימות | ✅ כולן רצו. Job schedulers נרשמו ב-Redis עם `Asia/Jerusalem` |
| גיבוי | `BACKUP_PRUNE=false npm run backup` | ✅ dump, checksum ובדיקת `pg_restore --list` |
| Docker Compose | `docker compose config` | ✅ תקין. מסרב לעלות כשחסר סוד |
| Docker build | — | ⚠️ לא הורץ: אין Docker daemon בסביבת הפיתוח |

כיסוי קוד (Unit + Integration, `src/lib`): Statements 38.7% · Branches 70.4% · Functions 54.0%.
הלוגיקה הקריטית (סליקה, עמלות, הרשאות, AI, משימות) מכוסה בבדיקות אינטגרציה. מסכי ה-UI מכוסים ב-E2E.

## מה נבדק, לפי הדרישות
| דרישה | איפה | סטטוס |
|---|---|---|
| בידוד לקוחות | `integration/isolation.test.ts`: תנועות של לקוח אחד לא מופיעות אצל אחר | ✅ |
| איש מכירות לא רואה נתוני מנכ״ל | `unit/rbac.test.ts`, `integration/actions-permissions.test.ts`, `e2e/roles.spec.ts` (7 מסכים מחזירים `denied`) | ✅ |
| מלווה לא רואה לקוח לא משויך | `integration/isolation.test.ts` + `actions-permissions` (פעולה על לקוח זר נכשלת) + E2E | ✅ |
| אין חיוב כפול | `billing.test.ts`: Webhook כפול מחזיר `duplicate`. הרצה כפולה של חידושים יוצרת תשלום אחד | ✅ |
| אין עמלה כפולה | `billing.test.ts`: גם עם eventId אחר לאותו תשלום יש עמלה וחשבונית אחת. בחידושים אין עמלה | ✅ |
| חתימה וסכום | חתימה שגויה נדחית. אי התאמה בסכום לא מפעילה כלום | ✅ |
| ביטול עובד | `billing.test.ts`: חיובים נעצרים, המנוי פג בסוף התקופה. E2E: כפתור ביטול זמין בפרופיל | ✅ |
| החזר מעדכן דוחות | `billing.test.ts`: ההכנסות יורדות בדיוק בסכום, העמלה מבוטלת, ה-Deal מסומן REFUNDED, P&L תואם | ✅ |
| גרפים נכונים | הגרפים מחושבים מאותן פונקציות שנבדקו (`revenueBetween`, `profitAndLoss`, `runForecast`), ויש להם תצוגת טבלה. E2E: הגרפים מוצגים | ✅ |
| הדגמה וייצור לא מתערבבים | `demo-separation.test.ts`: seed ואיפוס מסרבים ב-production, בדיקת סודות בייצור. הבדיקות רצות על DB נפרד שחייב להכיל `test` בשם | ✅ |
| סוכני AI בגבולות ההרשאות | `unit/ai-permissions` + `integration/ai-and-jobs`: פעולה בלי הרשאה נחסמת, פעולה רגישה רק יוצרת בקשת אישור, עצירת חירום חוסמת הכל, בלי מפתח עובדים מול Sandbox | ✅ |
| שיווק לא מפרסם בלי אישור | `actions-permissions`: מנהל שיווק לא יכול לפרסם, המנכ״ל כן | ✅ |
| ליווי עסקי לא נרשם לפני הפעלה | `actions-permissions` + `ai-and-jobs` (תבנית לא פעילה לא נרשמת) | ✅ |
| אין הסלמת הרשאות | מנהל מערכת לא מעניק הרשאה שאין לו ולא משנה לעצמו | ✅ |
| טלגרם 21:00 פעם אחת, מצרפי | `ai-and-jobs.test.ts` | ✅ |
| לוגים ואבטחה | `unit/security.test.ts`: מסכות לכרטיס, אימייל וטלפון, AES-GCM, טוקנים, TOTP, HMAC | ✅ |
| iPhone ודסקטופ | `e2e/mobile.spec.ts` (iPhone 13: אין גלילה אופקית, תפריט נייד, 5 מסכי אפליקציה) + 15 דפים ציבוריים בדסקטופ | ✅ |
| נגישות | axe (WCAG 2 A/AA) על 5 דפים, אפס הפרות serious/critical. תוקנה ניגודיות טקסט משני ל-≥4.5:1 | ✅ |

## בעיות שנמצאו ותוקנו במהלך הבדיקות
- ניגודיות טקסט משני (`#64748b` על `#F5F7F4` = 4.41:1) הוחלפה ל-`#566273` (5.75:1).
- BullMQ 6 הסיר את `getRepeatableJobs`, ולכן ה-Worker עבר ל-Job Schedulers.
- `assertProductionSafety` קרא את הסביבה רק בזמן import, ועכשיו קורא אותה בכל קריאה.
- מקטע ה-Hero הכהה צבע בלבן את טקסט הדמיית האפליקציה. תוקן.

## הערות
- מסד הבדיקות **לא נמחק** בין הרצות. Prisma חוסם `migrate reset` כשסוכן AI מריץ אותו, והבדיקות בנויות כך שלא צריך מחיקה: כל בדיקה יוצרת נתונים ייחודיים ולא נשענת על ספירות גלובליות.
- ה-E2E רץ מול שרת הפיתוח עם נתוני ההדגמה ומתחבר פעם אחת לכל תפקיד, כי יש מגבלת קצב על התחברות.
