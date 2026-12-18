# פלוס במדים — מערכת SaaS

> מתגייסים עם חלומות. משתחררים עם פלוס.

מערכת מלאה לחברת **פלוס במדים**: ליווי כלכלי ופיתוח מיומנויות דיגיטליות לחיילים.
אתר ציבורי, אפליקציית לקוחות (PWA), פורטל מלווים, CRM ומכירות, עמלות, מנויים וסליקה, כספים והוצאות,
משאבי אנוש, שיווק, שירות לקוחות, LMS, משרד סוכני AI, בוט טלגרם למנכ״ל וסימולטור עסקי.

**כל האינטגרציות מתחילות במצב Sandbox.** אין חיובים אמיתיים, אין הודעות אמיתיות ללקוחות, ואין קריאות לספקי AI עד שמוגדרים מפתחות במשתני הסביבה.

---

## התחלה מהירה (פיתוח מקומי)

דרישות: Node.js 22+, PostgreSQL 16, Redis 7 (אפשר גם להריץ אותם בדוקר, ראו בהמשך).

```bash
cd plus-bamadiim
cp .env.example .env              # למלא AUTH_SECRET, ENCRYPTION_KEY, FILE_URL_SIGNING_SECRET, DATABASE_URL, REDIS_URL
npm install
npx prisma migrate deploy         # יצירת הטבלאות
APP_ENV=demo npm run db:seed      # קטלוג בסיס + נתוני הדגמה סינתטיים
npm run dev                       # http://localhost:3000
npm run worker                    # בטרמינל נוסף: משימות מתוזמנות (חידושים, תזכורות, דוח טלגרם…)
```

יצירת סודות:
```bash
openssl rand -base64 32   # AUTH_SECRET / ENCRYPTION_KEY / FILE_URL_SIGNING_SECRET / PAYMENT_WEBHOOK_SECRET
```

### משתמשי ההדגמה
סקריפט ההדגמה יוצר סיסמאות **אקראיות** ושומר אותן מקומית בלבד בקובץ
`plus-bamadiim/.demo-credentials.local.json` (מוחרג מ-git, לא מודפס ללוגים).
חשבונות לדוגמה: `ceo@demo.plus-bamadiim.test`, `sales.manager@…`, `rep1-3@…`, `coach1-2@…`, `mentor1-2@…`, `support@…`, `marketing@…`, `finance@…`, `admin@…`, `customer@…`.

איפוס סביבת ההדגמה (נמחק הכל ונבנה מחדש; מסרב לרוץ כש-`APP_ENV=production`):
```bash
APP_ENV=demo npm run demo:reset
```

---

## הרצה בדוקר (כל המערכת)

```bash
cp .env.example .env   # חובה למלא: POSTGRES_PASSWORD, REDIS_PASSWORD, MINIO_ROOT_USER, MINIO_ROOT_PASSWORD,
                       # AUTH_SECRET, ENCRYPTION_KEY, FILE_URL_SIGNING_SECRET
docker compose up -d --build                         # postgres, redis, minio, migrate, app, worker, backup
docker compose --profile demo run --rm seed-demo     # נתוני הדגמה (רק כש-APP_ENV=demo)
```
אין סיסמאות ברירת מחדל: docker compose מסרב לעלות אם סוד חסר. פרטים: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## פקודות

| פקודה | מה עושה |
|---|---|
| `npm run dev` | שרת פיתוח על פורט 3000 |
| `npm run build` / `npm start` | בנייה והרצה בייצור |
| `npm run worker` | Worker של BullMQ (משימות מתוזמנות לפי שעון ישראל) |
| `npm run lint` / `npm run typecheck` | ESLint (אפס אזהרות) / TypeScript |
| `npm test` | בדיקות Unit + Integration (על מסד נתונים נפרד `TEST_DATABASE_URL`) |
| `npm run test:e2e` | בדיקות Playwright (דסקטופ + iPhone + נגישות axe). דורש שרת רץ |
| `npm run demo:reset` | איפוס סביבת ההדגמה |
| `npm run backup` | גיבוי מסד נתונים (pg_dump + checksum + retention) |

---

## מבנה

```
plus-bamadiim/
├─ prisma/            schema.prisma (72 מודלים), migrations, seed-base (קטלוג), seed-demo (סינתטי)
├─ src/app/           Next.js App Router
│  ├─ (site)/         אתר ציבורי: בית, מסלולים, שאלון התאמה, צור קשר, FAQ, אודות, מסמכים משפטיים
│  ├─ (auth)/         התחברות, הרשמה, הזמנת עובד
│  ├─ app/            אפליקציית הלקוח (PWA)
│  ├─ dashboard/      כל מסכי הצוות לפי הרשאות
│  ├─ checkout/       עמוד תשלום Sandbox מתארח + הצלחה/ביטול
│  ├─ lp/[slug]       דפי נחיתה שאושרו לפרסום
│  └─ api/            webhooks, leads, SSE events, files, health, telegram
├─ src/lib/           לוגיקה עסקית: rbac, billing, finance, ai, jobs, storage, telegram…
│  └─ actions/        Server Actions (בדיקת הרשאות בשרת בכל פעולה + Audit)
├─ src/workers/       Worker מתוזמן
├─ tests/             unit, integration, e2e
└─ docs/              תיעוד
```

## תיעוד

- [ARCHITECTURE.md](docs/ARCHITECTURE.md): ארכיטקטורה, אבטחה, זרימות נתונים
- [API.md](docs/API.md): נקודות קצה ו-Server Actions
- [INTEGRATIONS.md](docs/INTEGRATIONS.md): כל האינטגרציות, הסטטוס שלהן ומה צריך כדי לחבר
- [DEPLOYMENT.md](docs/DEPLOYMENT.md): התקנה, הרצה, פריסה, גיבויים
- [DEMO_JOURNEY.md](docs/DEMO_JOURNEY.md): מסע הדגמה מלא ב-20 צעדים
- [TEST_REPORT.md](docs/TEST_REPORT.md): דוח בדיקות
- [KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md): מגבלות ידועות
- [PRELAUNCH.md](docs/PRELAUNCH.md): משימות לפני עלייה לאוויר
- [PROJECT_STATUS.md](PROJECT_STATUS.md): מצב הפרויקט ונקודת המשך

## עקרונות שלא משתנים
- לא נשמרים מספרי כרטיס או CVV. התשלום מתבצע רק בעמוד מתארח של ספק הסליקה.
- לא מבקשים מידע צבאי (יחידה, בסיס, לוח פעילות). אין שימוש בסמלים רשמיים.
- אין ייעוץ השקעות ואין הבטחות לרווח. אין המלצות או נתוני הצלחה מומצאים.
- ביטול מנוי בלחיצה אחת. אין מעקב סמוי אחר עובדים.
- כל פרסום חיצוני וכל פעולה רגישה של סוכן AI דורשים אישור אנושי.
