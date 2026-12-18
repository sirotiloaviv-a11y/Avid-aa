import { PrismaClient } from "@prisma/client";
import { seedBase } from "./seed-base";
import { seedDemo } from "./seed-demo";

const db = new PrismaClient();

async function main() {
  const appEnv = process.env.APP_ENV ?? "development";
  console.log(`Seeding base catalog (APP_ENV=${appEnv})…`);
  await seedBase(db);
  if (appEnv === "production") {
    console.log("Production: base catalog only — zero customers, zero revenue.");
    return;
  }
  if (process.env.SEED_DEMO === "false") return;
  await seedDemo(db);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
