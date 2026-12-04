import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";
import { runSeed } from "./seed-data";

export { runSeed } from "./seed-data";

async function main() {
  dotenv.config();
  const prisma = new PrismaClient();
  try {
    const summary = await runSeed(prisma);
    console.log("HOSTELIA seed completed:", summary);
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
