import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";
import { runSeed } from "./seed-data";
import { seedEnterpriseDefaults } from "./seed-enterprise";

export { runSeed } from "./seed-data";
export { seedEnterpriseDefaults } from "./seed-enterprise";

async function main() {
  dotenv.config();
  const dbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
  const prisma = new PrismaClient(
    dbUrl ? { datasources: { db: { url: dbUrl } } } : undefined
  );
  try {
    const summary = await runSeed(prisma);
    const enterpriseSummary = await seedEnterpriseDefaults(prisma);
    console.log("HOSTELIA seed completed:", { ...summary, enterprise: enterpriseSummary });
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error("HOSTELIA seed failed:", err);
    process.exit(1);
  });
}
