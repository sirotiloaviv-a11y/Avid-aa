import { fileURLToPath } from 'node:url';
import { SHOP_TIME_ZONE } from '../shared/pos.js';
import { createApi } from './core/api.js';
import { initDatabase } from './core/seed.js';
import { openDatabase } from './db.js';
import { createHttpServer } from './http.js';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const env = process.env;
const port = Number(env.PORT ?? 3000);
const tz = env.SHOP_TZ ?? SHOP_TIME_ZONE;

const db = openDatabase(env.DATABASE_PATH ?? path('../data/brewpoint-il.db'));
const setup = await initDatabase(db, { tz, demoOrders: env.DEMO_ORDERS !== 'false' });
if (setup) console.log(setup === 'created' ? 'Created and seeded a new database' : 'Upgraded the database');

const server = createHttpServer(createApi({ db, tz }), {
  staticDir: path('../dist'),
  secureCookies: env.SECURE_COOKIES === 'true',
});
server.listen(port, () => console.log(`BrewPoint is running at http://localhost:${port} (shop time zone: ${tz})`));

for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    server.closeAllConnections();
    server.close(() => { db.close(); process.exit(0); });
  });
