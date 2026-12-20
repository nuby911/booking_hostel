import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";
import { BackupService, type HosteliaBackupSnapshot } from "../src/modules/infra/backup.service";

dotenv.config();

async function main() {
  const args = process.argv.slice(2);
  const flag = args[0];
  const target = args[1];

  if (!flag || !target) {
    console.error("Usage:");
    console.error("  npx tsx scripts/backup-restore.ts --export <file.json>");
    console.error("  npx tsx scripts/backup-restore.ts --verify <file.json>");
    console.error("  npx tsx scripts/backup-restore.ts --restore <file.json>");
    console.error("  npx tsx scripts/backup-restore.ts --pitr <ISO_TIMESTAMP>");
    process.exit(1);
  }

  const dbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
  const prisma = new PrismaClient(
    dbUrl ? { datasources: { db: { url: dbUrl } } } : undefined
  );
  const backup = new BackupService(prisma);

  try {
    if (flag === "--export") {
      const snapshot = await backup.exportSnapshot();
      const absPath = path.resolve(target);
      fs.mkdirSync(path.dirname(absPath), { recursive: true });
      fs.writeFileSync(absPath, JSON.stringify(snapshot, null, 2), "utf-8");
      console.log(
        JSON.stringify({
          action: "export",
          file: absPath,
          checksumSha256: snapshot.checksumSha256,
          counts: snapshot.counts,
        })
      );
    } else if (flag === "--verify" || flag === "--restore") {
      const raw = fs.readFileSync(path.resolve(target), "utf-8");
      const snapshot = JSON.parse(raw) as HosteliaBackupSnapshot;
      const result = await backup.restoreFromSnapshot(snapshot, {
        dryRun: flag === "--verify",
      });
      console.log(JSON.stringify({ action: flag.slice(2), ...result }));
    } else if (flag === "--pitr") {
      const preview = await backup.previewPointInTime(target);
      console.log(JSON.stringify({ action: "pitr", ...preview }, null, 2));
    } else {
      throw new Error(`Unknown flag: ${flag}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Backup/Restore CLI failed:", err);
  process.exit(1);
});
