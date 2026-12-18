import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  hosteliaPrisma?: PrismaClient;
};

export function getPrisma(): PrismaClient {
  if (!globalForPrisma.hosteliaPrisma) {
    globalForPrisma.hosteliaPrisma = new PrismaClient();
  }
  return globalForPrisma.hosteliaPrisma;
}

export async function disconnectPrisma(): Promise<void> {
  if (globalForPrisma.hosteliaPrisma) {
    await globalForPrisma.hosteliaPrisma.$disconnect();
    globalForPrisma.hosteliaPrisma = undefined;
  }
}
