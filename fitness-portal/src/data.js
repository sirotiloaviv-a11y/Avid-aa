// נתוני הדוגמה של האפליקציה. כל התוכן שמוחלף באמיתי בהמשך נמצא כאן.

export const APP_NAME = 'פיט בבית';

export const GOALS = {
  loss: { name: 'ירידה במשקל', text: 'אימונים ששורפים ותפריט בגירעון מתון', portion: 1 },
  tone: { name: 'חיטוב', text: 'כל הגוף, עם דגש על ליבה, ישבן ורגליים', portion: 1.15 },
  mass: { name: 'מסה בבית', text: 'כוח עם גומיות ומשקל גוף, ויותר חלבון', portion: 1.4 },
};

export const CATEGORIES = { all: 'הכל', loss: 'ירידה במשקל', tone: 'חיטוב', mass: 'מסה', base: 'תרגילי בסיס' };

export const MOVES = {
  jack: ['פישוק וקפיצה', 'נחיתה רכה על כריות כף הרגל'],
  squat: ['סקוואט', 'הברכיים בכיוון הבהונות, החזה פתוח'],
  jump: ['סקוואט קפיצה', 'יורדים בשליטה, קופצים בפיצוץ'],
  climber: ['מטפס הרים', 'האגן נמוך, הברך מגיעה לחזה'],
  knees: ['ברכיים גבוהות', 'גב זקוף, קצב מהיר'],
  lunge: ['מכרעים', 'הברך האחורית יורדת כמעט עד הרצפה'],
  plank: ['פלאנק', 'קו ישר מהראש ועד העקבים'],
  crunch: ['כפיפות בטן', 'מרימים שכמות, בלי למשוך בצוואר'],
  bridge: ['גשר ישבן', 'מכווצים שנייה למעלה'],
  superman: ['סופרמן', 'מרימים ידיים ורגליים יחד, מבט למטה'],
  pushup: ['שכיבות סמיכה', 'אפשר גם מהברכיים'],
  row: ['חתירה עם גומייה', 'מושכים מרפקים לאחור, גב ישר'],
  press: ['לחיצת כתפיים בגומייה', 'הבטן אסופה, לא מקשתים את הגב'],
};

const EASY = 'קל', MID = 'בינוני', HARD = 'מאתגר';
const NONE = 'ללא ציוד', BAND = 'גומיות';
const w = (id, cat, name, level, gear, rounds, moves, work = 40, rest = 20) => ({ id, cat, name, level, gear, rounds, moves, work, rest });

export const WORKOUTS = [
  w('w1', 'loss', 'שריפה מהירה בסלון', MID, NONE, 3, ['jack', 'squat', 'climber', 'knees', 'lunge']),
  w('w2', 'loss', 'אינטרוולים שקטים, בלי קפיצות', EASY, NONE, 3, ['squat', 'climber', 'lunge', 'plank'], 30, 30),
  w('w3', 'loss', 'קרדיו על מלא', HARD, NONE, 4, ['jump', 'jack', 'knees', 'climber', 'crunch']),
  w('w4', 'tone', 'ישבן ורגליים', MID, NONE, 3, ['squat', 'bridge', 'lunge', 'superman', 'knees', 'plank']),
  w('w5', 'tone', 'בטן וליבה', MID, NONE, 3, ['crunch', 'plank', 'climber', 'superman']),
  w('w6', 'tone', 'חיטוב כל הגוף', MID, BAND, 4, ['row', 'press', 'squat', 'bridge', 'plank']),
  w('w7', 'mass', 'פלג גוף עליון', MID, BAND, 4, ['pushup', 'row', 'press', 'superman', 'plank'], 45, 15),
  w('w8', 'mass', 'כוח לרגליים', HARD, NONE, 4, ['squat', 'lunge', 'bridge', 'jump', 'superman', 'plank'], 45, 15),
  w('w9', 'mass', 'דחיפה ומשיכה', HARD, BAND, 5, ['pushup', 'row', 'squat', 'press', 'crunch'], 45, 15),
  w('w10', 'base', 'שכיבות סמיכה מאפס', EASY, NONE, 3, ['plank', 'pushup', 'superman', 'pushup'], 30, 30),
  w('w11', 'base', 'הסקוואט הנכון', EASY, NONE, 3, ['squat', 'bridge', 'squat', 'lunge'], 30, 30),
  w('w12', 'base', 'ליבה למתחילים', EASY, NONE, 3, ['plank', 'bridge', 'crunch', 'superman'], 30, 30),
];

export const DEPTS = { veg: 'ירקות ופירות', protein: 'חלבונים ובשר', dairy: 'מוצרי חלב', dry: 'יבשים ותוספים' };

// per: 100 כשהערכים ל-100 גרם/מ"ל, 1 כשהערכים ליחידה. pack: כמות באריזה אחת.
const p = (dept, name, unit, pack, packName, price, kcal, protein, per = 100) => ({ dept, name, unit, pack, packName, price, kcal, protein, per });
export const PRODUCTS = {
  tomato: p('veg', 'עגבניות', 'גרם', 1000, 'ק"ג', 6.9, 18, 0.9),
  cucumber: p('veg', 'מלפפונים', 'גרם', 1000, 'ק"ג', 5.9, 15, 0.7),
  pepper: p('veg', 'פלפל אדום', 'גרם', 500, 'חצי ק"ג', 5.9, 31, 1),
  lettuce: p('veg', 'חסה', 'גרם', 300, 'יחידה', 6.9, 15, 1.4),
  onion: p('veg', 'בצל', 'גרם', 500, 'חצי ק"ג', 2.9, 40, 1.1),
  sweet: p('veg', 'בטטה', 'גרם', 1000, 'ק"ג', 7.9, 86, 1.6),
  broccoli: p('veg', 'ברוקולי קפוא', 'גרם', 800, 'שקית 800 גרם', 17.9, 34, 2.8),
  avocado: p('veg', 'אבוקדו', 'גרם', 200, 'יחידה', 4.9, 160, 2),
  banana: p('veg', 'בננה', "יח'", 1, 'יחידה', 1.4, 105, 1.3, 1),
  apple: p('veg', 'תפוח', "יח'", 1, 'יחידה', 1.9, 95, 0.5, 1),
  chicken: p('protein', 'חזה עוף', 'גרם', 500, 'חצי ק"ג', 19.9, 110, 23),
  fish: p('protein', 'פילה אמנון', 'גרם', 400, '400 גרם', 24.9, 96, 20),
  tofu: p('protein', 'טופו', 'גרם', 300, '300 גרם', 12.9, 144, 15),
  turkey: p('protein', 'הודו טחון', 'גרם', 500, 'חצי ק"ג', 27.9, 130, 20),
  beef: p('protein', 'בקר רזה', 'גרם', 500, 'חצי ק"ג', 42.9, 150, 21),
  egg: p('protein', 'ביצים', "יח'", 12, 'תבנית 12', 13.9, 72, 6.3, 1),
  tuna: p('protein', 'טונה במים', 'קופסה', 4, 'מארז 4', 22.9, 120, 26, 1),
  cottage: p('dairy', "קוטג' 5%", 'גרם', 250, '250 גרם', 6.2, 95, 11),
  yogurt: p('dairy', 'יוגורט חלבון', 'גביע', 1, 'גביע 200 גרם', 5.9, 130, 20, 1),
  bulgarian: p('dairy', 'בולגרית 5%', 'גרם', 250, '250 גרם', 14.9, 130, 15),
  milk: p('dairy', 'חלב 1%', 'מ"ל', 1000, 'ליטר', 7.1, 43, 3.3),
  cheese: p('dairy', 'צהובה 9%', 'גרם', 200, '200 גרם', 16.9, 207, 30),
  oats: p('dry', 'שיבולת שועל', 'גרם', 500, 'חצי ק"ג', 9.9, 370, 13),
  rice: p('dry', 'אורז מלא', 'גרם', 1000, 'ק"ג', 10.9, 350, 7.5),
  quinoa: p('dry', 'קינואה', 'גרם', 500, 'חצי ק"ג', 16.9, 368, 14),
  lentils: p('dry', 'עדשים', 'גרם', 500, 'חצי ק"ג', 8.9, 350, 24),
  bread: p('dry', 'לחם מלא', 'פרוסות', 20, 'כיכר', 13.9, 80, 4, 1),
  pita: p('dry', 'פיתה מלאה', "יח'", 6, 'שקית 6', 11.9, 220, 8, 1),
  crackers: p('dry', 'פריכיות אורז', "יח'", 14, 'חבילה', 8.9, 30, 0.7, 1),
  tahini: p('dry', 'טחינה גולמית', 'גרם', 500, 'חצי ק"ג', 19.9, 640, 22),
  almonds: p('dry', 'שקדים', 'גרם', 200, '200 גרם', 18.9, 590, 21),
  oil: p('dry', 'שמן זית', 'מ"ל', 750, '750 מ"ל', 39.9, 820, 0),
  whey: p('dry', 'אבקת חלבון', 'סקופ', 30, 'אריזת 30 מנות', 149, 120, 24, 1),
};

export const SLOTS = { breakfast: 'בוקר', lunch: 'צהריים', dinner: 'ערב', snack: 'נשנוש' };

// בכל ארוחה החלופות קרובות זו לזו בקלוריות, כך שאפשר להחליף ביניהן חופשי.
export const MEALS = {
  breakfast: [
    { name: 'שקשוקה עם לחם מלא', steps: '15 דקות במחבת אחת', items: { egg: 2, tomato: 200, pepper: 100, onion: 50, bread: 2, oil: 5 } },
    { name: 'דייסת חלבון עם בננה', steps: '5 דקות, אפשר גם בלילה', items: { oats: 40, milk: 150, whey: 1, banana: 1 } },
    { name: "חביתה, קוטג' וסלט", steps: '10 דקות', items: { egg: 2, cottage: 100, bread: 2, cucumber: 100, tomato: 100 } },
    { name: 'טוסט אבוקדו וביצה', steps: '10 דקות', items: { bread: 2, avocado: 60, egg: 2, tomato: 100 } },
    { name: 'יוגורט חלבון, תפוח ושקדים', steps: '3 דקות', items: { yogurt: 1, oats: 30, apple: 1, almonds: 10 } },
  ],
  lunch: [
    { name: 'חזה עוף, אורז וברוקולי', steps: '25 דקות', items: { chicken: 180, rice: 70, broccoli: 150, oil: 7 } },
    { name: 'דג אפוי עם בטטה וסלט', steps: '30 דקות, רובן בתנור', items: { fish: 200, sweet: 250, lettuce: 50, cucumber: 100, oil: 10 } },
    { name: 'טופו מוקפץ עם קינואה', steps: '20 דקות', items: { tofu: 220, quinoa: 50, pepper: 100, broccoli: 100 } },
    { name: "קציצות הודו ומג'דרה", steps: '35 דקות', items: { turkey: 180, lentils: 50, rice: 30, tomato: 150 } },
    { name: 'רצועות בקר עם בטטה', steps: '25 דקות', items: { beef: 160, sweet: 250, pepper: 100, oil: 5 } },
  ],
  dinner: [
    { name: 'כריך טונה וטחינה', steps: '10 דקות', items: { tuna: 1, bread: 2, tahini: 15, tomato: 100, cucumber: 100 } },
    { name: 'פיתה עם חביתה ובולגרית', steps: '10 דקות', items: { egg: 2, bulgarian: 50, pita: 1, cucumber: 100 } },
    { name: 'פיתה עוף וירקות', steps: '15 דקות', items: { chicken: 130, pita: 1, lettuce: 50, tomato: 100 } },
    { name: 'מרק עדשים ובולגרית', steps: '30 דקות, מספיק גם למחר', items: { lentils: 70, onion: 100, bulgarian: 60, oil: 5 } },
    { name: 'דג, קינואה וברוקולי', steps: '20 דקות', items: { fish: 180, quinoa: 40, broccoli: 150, oil: 5 } },
  ],
  snack: [
    { name: 'יוגורט חלבון ותפוח', steps: 'מוכן מיד', items: { yogurt: 1, apple: 1 } },
    { name: 'שייק חלבון', steps: '2 דקות', items: { whey: 1, milk: 200 } },
    { name: "פריכיות עם קוטג'", steps: '3 דקות', items: { cottage: 150, crackers: 2 } },
    { name: 'פריכיות עם גבינה צהובה', steps: '3 דקות', items: { cheese: 40, crackers: 4 } },
    { name: 'יוגורט חלבון ושקדים', steps: 'מוכן מיד', items: { yogurt: 1, almonds: 15 } },
  ],
};

export const LIVE = { title: 'שאלות ותשובות על תזונה', weekday: 3, time: '20:30' };
export const WATER_GOAL = 8;
export const WEEK_GOAL = 3;
