# התקנה, הרצה ופריסה

> ⚠️ אין לעלות לייצור בלי אישור מפורש של המנכ״ל ובלי לעבור על [PRELAUNCH.md](PRELAUNCH.md).

## 1. דרישות
- Docker 24+ ו-Docker Compose v2 (מומלץ), **או** Node.js 22, PostgreSQL 16, Redis 7, ואחסון תואם S3.
- דומיין עם HTTPS (Reverse proxy כמו Caddy, Nginx או Cloudflare).

## 2. סודות
מעתיקים את `.env.example` ל-`.env` וממלאים. כל ערך סודי מייצרים עם `openssl rand -base64 32`:
`AUTH_SECRET`, `ENCRYPTION_KEY`, `FILE_URL_SIGNING_SECRET`, `PAYMENT_WEBHOOK_SECRET`, `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `MINIO_ROOT_PASSWORD`.
- אין להכניס `.env` ל-git, וכדאי לשמור את הסודות במנהל סודות.
- **אין לשנות את `ENCRYPTION_KEY` אחרי שהמערכת עלתה.** סודות ה-2FA מוצפנים איתו.
- בייצור: `APP_ENV=production`, `REQUIRE_STAFF_2FA=true`, `APP_URL=https://<domain>`.

## 3. הרצה עם Docker Compose
```bash
docker compose up -d --build
docker compose ps                       # כל השירותים healthy
curl -s localhost:3000/api/health
```
השירותים:
| שירות | תפקיד |
|---|---|
| `postgres`, `redis`, `minio` | תשתית (volumes קבועים) |
| `minio-init` | יוצר bucket פרטי |
| `migrate` | `prisma migrate deploy` לפני שהאפליקציה עולה |
| `app` | Next.js (משתמש לא-root, healthcheck) |
| `worker` | משימות מתוזמנות (BullMQ) |
| `backup` | `pg_dump` לילי ב-03:00 שעון ישראל ל-`./backups`, שמירה 14 יום |
| `seed-demo` | פרופיל `demo` בלבד. מסרב לרוץ ב-production |

בייצור: לא מריצים `seed-demo`. הקטלוג הבסיסי (תפקידים, הרשאות, מסלולים, קורסים, סוכנים) נטען עם:
```bash
docker compose run --rm -e SEED_DEMO=false app npx tsx prisma/seed.ts
```

## 4. הרצה בלי Docker
```bash
npm ci
npx prisma migrate deploy
npm run db:seed            # ב-production: קטלוג בלבד
npm run build
npm start                  # פורט 3000
npm run worker             # תהליך נפרד (systemd / pm2)
```

## 5. גיבויים ושחזור
- אוטומטי: שירות `backup` (פורמט custom, checksum, בדיקת קריאוּת, מחיקת גיבויים ישנים).
- ידני: `DATABASE_URL=... npm run backup`
- שחזור (הורס נתונים קיימים, דורש הקלדת RESTORE): `DATABASE_URL=... bash scripts/restore.sh backups/<file>.dump`
- **חובה:** להעתיק את `./backups` לאחסון חיצוני (S3 עם versioning, או ענן אחר), ולבדוק שחזור פעם בחודש.
- קבצים שהועלו נשמרים ב-MinIO או S3. מומלץ להפעיל versioning ו-replication ב-bucket.

## 6. לוגים וניטור
- האפליקציה וה-Worker כותבים לוג JSON ל-stdout, והמידע הרגיש מנוקה מראש. צפייה: `docker compose logs -f app worker`.
- מומלץ לאסוף ל-Loki, CloudWatch או Datadog, ולהגדיר `SENTRY_DSN` לשגיאות.
- `/api/health` לבדיקת זמינות חיצונית.

## 7. עדכון גרסה
```bash
git pull
docker compose build
docker compose up -d        # migrate רץ אוטומטית לפני app
```

## 8. בוט טלגרם
ראו [INTEGRATIONS.md](INTEGRATIONS.md#בוט-טלגרם).
