# ארכיטקטורה

## רכיבים

```
             ┌──────────────── Browser / PWA (RTL, dark/light) ────────────────┐
             │  Public site   Customer app (/app)   Staff dashboard (/dashboard) │
             └────────────┬───────────────────────────────┬────────────────────┘
                          │ HTTPS (CSP, HSTS, X-Frame DENY)│ SSE /api/events
                  ┌───────▼───────────────────────────────▼───────┐
                  │ Next.js 16 (App Router, Server Components,    │
                  │ Server Actions, Route Handlers, proxy.ts)     │
                  │  ├ Auth.js (Credentials, JWT + server Session)│
                  │  ├ RBAC + record scopes on every request      │
                  │  ├ Billing (provider adapters, webhooks)      │
                  │  ├ AI layer (providers, budgets, approvals)   │
                  │  └ Storage (S3-compatible / local, signed URL)│
                  └───┬──────────────┬──────────────┬─────────────┘
                      │              │              │
              ┌───────▼──┐    ┌──────▼─────┐  ┌─────▼──────┐
              │PostgreSQL│    │   Redis    │  │ S3 / MinIO │
              │ (Prisma) │    │ pub/sub,   │  │  files     │
              └───────▲──┘    │ rate limit,│  └────────────┘
                      │       │ BullMQ     │
              ┌───────┴───────┴──────▲─────┘
              │ Worker (BullMQ job schedulers, Asia/Jerusalem) │
              └────────────────────────────────────────────────┘
```

## שכבות בקוד
| שכבה | מיקום | תפקיד |
|---|---|---|
| דפים | `src/app/**/page.tsx` | Server Components. כל דף מתחיל ב-`requirePage(perm)` |
| פעולות | `src/lib/actions/*.ts` | `"use server"`. כל פעולה: `requireUser(perm)` → Zod → scope → DB → `audit()` → `revalidatePath` |
| לוגיקה | `src/lib/*.ts` | פונקציות טהורות ושאילתות (finance, forecast, commissions, churn, savings…) |
| API | `src/app/api/**/route.ts` | Webhooks, לידים ציבוריים, SSE, קבצים, health, telegram |
| Worker | `src/workers/index.ts` + `src/lib/jobs.ts` | משימות מתוזמנות אידמפוטנטיות |

## אבטחה
- **אימות:** Auth.js Credentials, bcrypt, נעילה אחרי ניסיונות כושלים, rate limit (10/15 דק׳ לחשבון). JWT מחזיק מזהה Session בצד השרת, כך שאפשר לנתק מכשירים מיד.
- **2FA:** TOTP. הסוד מוצפן ב-AES-256-GCM. `REQUIRE_STAFF_2FA=true` מחייב אימות דו-שלבי לכל הצוות.
- **הרשאות:** 10 תפקידים ו-43 הרשאות. אפשר להוסיף חריגה פר-משתמש (הענקה/חסימה; חסימה גוברת). לקוח לעולם לא מקבל הרשאות צוות. מנהל לא יכול להעניק הרשאה שאין לו, ולא לשנות הרשאות לעצמו.
- **הרשאות ברמת רשומה:** `leadScope`, `customerScope`, `commissionScope`. איש מכירות רואה רק את הלידים שלו, ומלווה רואה רק לקוחות ששובצו אליו.
- **בדיקה בשרת:** כל Server Action בודק הרשאה בעצמו. הסתרת כפתור בממשק היא נוחות, לא הגנה.
- **Audit Log:** כל פעולה רגישה נרשמת, עם השמטה של שדות סודיים. גם צפייה ב-Audit נרשמת.
- **לוגים:** `logger.scrub` מסיר מספרים דמויי כרטיס, אימיילים, טלפונים ומפתחות.
- **קבצים:** סוג הקובץ נבדק לפי תוכנו (magic bytes), מגבלת 15MB, URL חתום לחמש דקות שקשור למשתמש. קבצי שיעורים עוברים בדיקת זכאות.
- **כותרות:** CSP, HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy.
- **ייצור:** `assertProductionSafety()` מסרב לעלות בלי סודות או עם סיסמת פיתוח. ה-seed של ההדגמה מסרב לרוץ ב-production.

## תשלומים (אין שמירת כרטיסים)
1. נציג או לקוח יוצרים Deal ו-Payment במצב `PENDING` עם מזהה ייחודי (`reference`).
2. הלקוח עובר לעמוד התשלום **המתארח** של הספק (או לעמוד Sandbox מקומי).
3. הספק שולח Webhook. המערכת בודקת חתימת HMAC לפני שהיא מפענחת את התוכן.
4. `processWebhook`: אירוע עם אותם `(provider,eventId)` עובר פעם אחת בלבד. גם הסכום והמטבע נבדקים.
5. `fulfillPayment` (בטרנזקציה): נוצרים לקוח ומנוי, חשבונית אחת, עמלה אחת (`paymentId` ייחודי), שיבוץ מלווה, הרשמה לקורסים, והליד מסומן WON.
6. חידושים עוברים באותו צינור. ל-reference יש מבנה דטרמיניסטי לכל מחזור, כך שלא נוצר חיוב כפול.
7. החזר כספי: בקשה, אישור של גורם אחר (הפרדת סמכויות), ביצוע אצל הספק, ואז העמלה מבוטלת והדוחות מתעדכנים.

## AI
- ספקים: OpenAI ו-Anthropic דרך שכבת provider אחת. בלי מפתח נעשה שימוש בספק Sandbox מקומי שלא יוצא החוצה.
- 10 סוכנים, לכל אחד רק ההרשאות שהוא צריך. כלי קריאה מקבלים נתונים מצרפיים בלבד.
- פעולות `action.*` (מחיר, החזר, ביטול, פרסום, הוצאה, מחיקה, שכר, הרשאות, התחייבות) אף פעם לא מתבצעות אוטומטית. נוצרת בקשת `AIApproval`.
- תקציב יומי וחודשי לכל סוכן, תקרה כוללת, וכפתור עצירת חירום.
- טקסט מלקוחות עטוף כ"נתונים" ולא כ"הוראות". אין הרצת קוד או פקודות מערכת.
- מידע פיננסי אישי נשלח לספק AI רק כשיש הסכמת `AI_PROCESSING` פעילה, ורק בצורה מסוכמת.

## זמן אמת
`/api/events` הוא SSE. האירועים מסוננים לפי משתמש והרשאה (צ׳אט, התראות, פעילות, סוכני AI). Redis pub/sub מפזר אירועים בין מופעים.

## משימות מתוזמנות (Worker)
| משימה | תזמון (שעון ישראל) | אידמפוטנטיות |
|---|---|---|
| billing.renewals | כל שעה (:15) | reference ייחודי לכל מחזור/ניסיון |
| billing.sweep | כל שעה (:05) | עדכון מותנה |
| billing.webhook-retry | כל 10 דק׳ | רק אירועים חתומים, עד 5 ניסיונות |
| commissions.approve | 02:30 | עדכון מותנה PENDING→APPROVED |
| customers.churn | 04:00 | חישוב מחדש. התראה רק במעבר לסיכון גבוה |
| meetings.reminders | כל 15 דק׳ | `reminderSentAt` מותנה |
| finance.recurring | 1 לחודש 00:10 | IdempotencyKey לכל תבנית וחודש. רישום בלבד, ללא תשלום |
| finance.coaching-trigger | 1 לחודש 09:00 | התראה עם dedupe |
| telegram.daily | כל 10 דק׳, נשלח פעם אחת בשעה שהוגדרה (ברירת מחדל 21:00) | IdempotencyKey יומי |

## סביבות
`APP_ENV` = `development` | `demo` | `test` | `production`. בסביבת הדגמה מוצג באנר "סביבת הדגמה", ו-robots חוסם אינדוקס. בסביבת production ה-seed טוען קטלוג בלבד (אפס לקוחות ואפס הכנסות). הבדיקות רצות על מסד נפרד שחייב להכיל את המילה `test` בשם.
