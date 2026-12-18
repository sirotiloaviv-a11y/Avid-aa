# API

רוב הפעולות במערכת הן **Server Actions** (`src/lib/actions/*`). הן נקראות מהממשק ומחזירות
`{ ok: true, data?, message? } | { ok: false, error }`. כל פעולה בודקת הרשאה בשרת ונרשמת ב-Audit.
נקודות הקצה הבאות הן HTTP רגיל.

## נקודות קצה ציבוריות

### `POST /api/leads`
קליטת ליד מהאתר, משאלון התאמה, מדף נחיתה או מטופס צור קשר. בקשה מאותו מקור בלבד (same-origin), עם מגבלה של 8 בקשות לשעה לכל IP.
```json
{
  "firstName": "נועה", "lastName": "כהן", "phone": "050-0000000",
  "email": "optional@example.test", "goals": "optional",
  "planSlug": "plus-income",
  "privacyConsent": true, "marketingConsent": false,
  "quiz": { "goals": ["save"], "recommended": "plus-savings" },
  "utm": { "source": "instagram", "medium": "social", "campaign": "insta-soldiers" },
  "website": ""
}
```
תגובות: `200 {ok:true}` · `400` שגיאת ולידציה · `403` מקור זר · `429` יותר מדי בקשות.
ליד עם טלפון קיים לא נוצר שוב. במקום זה נרשמת לו פעילות חדשה. ההסכמות נשמרות ב-`ConsentRecord`, והליד משויך לנציג ב-Round Robin.

### `POST /api/webhooks/payments/{provider}`
`provider` ∈ `sandbox | cardcom | tranzila`. הגוף מוגבל ל-64KB. **החתימה נבדקת לפני הפענוח** (`x-signature: sha256=<hmac>` ב-Sandbox).
| קוד | משמעות |
|---|---|
| 200 | `processed` / `duplicate` / `ignored` |
| 401 | חתימה לא תקינה (נרשם ב-Audit) |
| 422 | אי התאמה בסכום/מטבע/ספק, או מזהה לא מוכר |
| 400 | גוף לא תקין |

### `POST /api/telegram/webhook`
כותרת `X-Telegram-Bot-Api-Secret-Token` חובה. המערכת עונה רק ל-`TELEGRAM_CEO_CHAT_ID` ומחזירה נתונים מצרפיים בלבד. כשהבוט לא מוגדר מוחזר `503`.
פקודות: `/report` או `/דוח` לדוח היומי. שאלות חופשיות: "כמה הכנסנו היום?", "כמה מנויים יש לנו?", "מי איש המכירות המוביל?", "כמה הוצאנו החודש?", "מה הרווח שלנו?", "איזה קמפיין הכי משתלם?", "כמה לקוחות ביטלו השבוע?", "מה המשימות שלי למחר?".

### `GET /api/health`
`{"status":"ok","database":"up","redis":"up","env":"demo"}`. משמש את healthcheck בדוקר.

### `GET /sitemap.xml`, `GET /robots.txt`
בסביבה שאינה production, robots חוסם את כל האתר.

## נקודות קצה מאומתות
| נתיב | שיטה | הרשאה | תיאור |
|---|---|---|---|
| `/api/events` | GET (SSE) | מחובר | אירועי זמן אמת, מסוננים למשתמש |
| `/api/notifications` | GET/POST | מחובר | מרכז התראות (קריאה וסימון כנקרא) |
| `/api/search` | GET `?q=` | צוות | חיפוש גלובלי לפי scope |
| `/api/crm/export` | GET | `crm.leads.read.*` | ייצוא CSV (מוגן מפני הזרקת נוסחאות) |
| `/api/files/{id}` | GET `?u&exp&sig` | URL חתום | הורדה (5 דק׳, קשור למשתמש) |
| `/api/files/{id}/lesson` | GET | לקוח זכאי או צוות LMS | מדיה של שיעור |
| `/api/auth/*` | — | — | Auth.js |

## Server Actions לפי מודול
| מודול | פעולות | הרשאה עיקרית |
|---|---|---|
| auth | login, logout, register, acceptInvite | ציבורי + rate limit |
| security | begin/confirm/disable 2FA, revokeSession(s) | מחובר |
| crm | create/update/move lead, note, logCall, assign, autoAssign, archive, merge, importCsv, sendPaymentLink | `crm.leads.*`, `crm.payment_link.send` |
| commissions | saveRule, approveEligible, markPaid | `commissions.manage` |
| customer | transactions, budgets, goals, onboarding, lessons, quiz, assignment, cancel/pause/resume/changePlan, checkout, ticket, consent, deletion request | `self.app` (בעלות על הרשומה) |
| coach | savePlan, clientTask, notes, aiDraftSummary | `coaching.*` + `customerScope` |
| coaching | chat (message/file/read/react/typing), meetings (book/cancel/reschedule/complete/availability) | חבר בשיחה / בעל הפגישה |
| lms | course/chapter/lesson CRUD, upload, quiz, assignment, review | `lms.manage`, `lms.review` |
| finance | expense CRUD, toggleTemplate, budgetLine, settings | `finance.expenses.write`, `company.settings` |
| billing | savePlan, coupons, staffSubscription, refund request/decide, retryEvent, reconcile | `billing.*` (אישור החזר ע״י גורם אחר) |
| hr | invite, update, setAccess, leave, shifts | `hr.*` |
| tasks / goals | tasks, goals, forecasts | `tasks.use`, `company.goals.manage` |
| support | reply, update ticket | `support.tickets` |
| marketing | campaign, content, AI ideas, landing pages, publish | `marketing.write`; פרסום: `marketing.publish.approve` |
| settings | permission override, role, operational settings, deletion decision | `users.manage`, `company.settings` |
| ai | agent instruction/toggle/settings, approvals, emergency stop, tutor | `ai.*` |
