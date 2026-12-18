# אינטגרציות

**כלל:** אף אינטגרציה לא מתחזה לפעילה. בלי פרטי התחברות, האינטגרציה נשארת במצב Sandbox או "לא מחובר".
הפעולה נרשמת במערכת (למשל ב-`OutboundMessage` עם סטטוס `SANDBOX`) ולא יוצאת החוצה.
מסך **הגדרות ← אינטגרציות** מראה לכל אינטגרציה אילו משתני סביבה מוגדרים. הערכים עצמם לא מוצגים לעולם.

| אינטגרציה | מצב היום | מה מומש | כדי לחבר |
|---|---|---|---|
| סליקה Sandbox | **פעיל (Sandbox)** | עמוד תשלום מתארח מקומי, Webhook חתום ב-HMAC, חידושים, החזרים, הכל דרך אותו צינור | — |
| Cardcom | לא מחובר | Adapter (LowProfile מתארח, אימות HMAC, parse, refund, chargeToken) | `CARDCOM_TERMINAL`, `CARDCOM_API_NAME`, `CARDCOM_API_PASSWORD`, `CARDCOM_WEBHOOK_SECRET`, `PAYMENT_PROVIDER=cardcom`. בדיקה מול מסוף בדיקות → אישור מנכ״ל |
| Tranzila | לא מחובר | Adapter (iframe/hosted, אימות, refund, token) | `TRANZILA_TERMINAL`, `TRANZILA_API_KEY`, `TRANZILA_WEBHOOK_SECRET`, `PAYMENT_PROVIDER=tranzila` |
| חשבוניות | Sandbox | חשבונית פנימית לכל תשלום, כולל פירוק מע״מ | ספק ישראלי מורשה (`INVOICE_PROVIDER`, `INVOICE_API_KEY`). צריך לממש adapter לספק שייבחר |
| Telegram (מנכ״ל) | לא מחובר | דוח יומי 21:00, שאלות ותשובות, webhook מאובטח, chat מאושר בלבד | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CEO_CHAT_ID`, `TELEGRAM_WEBHOOK_SECRET`, ואז `setWebhook` עם `secret_token` |
| OpenAI | לא מחובר → ספק Sandbox | Provider, ספירת טוקנים ועלות, תקציבים | `OPENAI_API_KEY` (+`OPENAI_MODEL`) |
| Anthropic | לא מחובר → ספק Sandbox | Provider, ספירת טוקנים ועלות, תקציבים | `ANTHROPIC_API_KEY` (+`ANTHROPIC_MODEL`) |
| אימייל (SMTP) | Sandbox | כל הודעה נרשמת ב-`OutboundMessage`. נבדקת הסכמה לשיווק | `SMTP_URL` + מימוש שליחה בפועל ב-`lib/messaging.ts` |
| WhatsApp Business | Sandbox | כמו אימייל | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID` + תבניות מאושרות ב-Meta |
| SMS | Sandbox | כמו אימייל | `SMS_PROVIDER_KEY` + adapter לספק |
| טלפוניה | לא מחובר | רישום שיחות ידני, ניתוח שיחה מורשית ב-AI | ספק טלפוניה + הסכמה להקלטה (`CALL_RECORDING`) |
| Instagram / Facebook Leads | לא מחובר | קליטת לידים דרך `/api/leads` עם UTM. ייבוא CSV | Webhook של Meta Lead Ads → מיפוי ל-`/api/leads` |
| Google Meet / Zoom | לא מחובר | קישור פגישה זמני (placeholder) | OAuth לספק + יצירת חדר אמיתי ב-`lib/meetings.ts#meetingLink` |
| אחסון S3 | **ממומש** | Driver תואם S3 (MinIO/R2/S3) עם SSE. Local כגיבוי בפיתוח | `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET` (ב-docker-compose: MinIO מוגדר אוטומטית) |
| ניטור שגיאות | לא מחובר | לוגים מובנים ומנוקים | `SENTRY_DSN` + התקנת SDK |

## הפעלת ספק סליקה אמיתי, צעד אחר צעד
1. לפתוח מסוף **בדיקות** אצל הספק ולמלא את משתני הסביבה.
2. להגדיר את כתובת ה-Webhook: `https://<domain>/api/webhooks/payments/<provider>` עם סוד חתימה.
3. להריץ את מסע התשלום מול מסוף הבדיקות: הצלחה, כישלון, החזר, ושליחת אותו Webhook פעמיים.
4. לבדוק בדוחות שהסכומים, החשבוניות והעמלות נכונים.
5. רק אחרי אישור מפורש של המנכ״ל לעבור למסוף חי ולשנות `PAYMENT_PROVIDER`.

## בוט טלגרם
```bash
curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
  -d url="https://<domain>/api/telegram/webhook" -d secret_token="$TELEGRAM_WEBHOOK_SECRET"
```
הבוט לא שולח מידע פיננסי אישי של לקוחות, פרטי אשראי או פרטים מזהים, רק סכומים מצרפיים.
