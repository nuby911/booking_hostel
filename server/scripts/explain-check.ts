import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";

dotenv.config();

async function main() {
  const dbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
  const prisma = new PrismaClient(
    dbUrl ? { datasources: { db: { url: dbUrl } } } : undefined
  );
  try {
    const [views, procs, triggers, tables] = await Promise.all([
      prisma.$queryRawUnsafe<Array<{ table_name: string }>>(`
        SELECT table_name FROM information_schema.views
        WHERE table_schema = 'public' AND table_name LIKE 'v_%'
        ORDER BY table_name;
      `),
      prisma.$queryRawUnsafe<Array<{ proname: string; prokind: string }>>(`
        SELECT p.proname, p.prokind::text AS prokind
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND (p.proname LIKE 'fn_%' OR p.proname LIKE 'sp_%')
        ORDER BY p.proname;
      `),
      prisma.$queryRawUnsafe<Array<{ tgname: string; relname: string }>>(`
        SELECT t.tgname, c.relname
        FROM pg_trigger t
        JOIN pg_class c ON c.oid = t.tgrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND NOT t.tgisinternal
        ORDER BY t.tgname;
      `),
      prisma.$queryRawUnsafe<Array<{ cnt: bigint }>>(`
        SELECT COUNT(*) AS cnt FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
      `),
    ]);

    const explainRooms = await prisma.$queryRawUnsafe<Array<{ "QUERY PLAN": string }>>(`
      EXPLAIN (ANALYZE, BUFFERS)
      SELECT id, room_number, name, price_per_night
      FROM rooms
      WHERE status = 'active' AND deleted_at IS NULL AND capacity >= 2
      ORDER BY price_per_night ASC
      LIMIT 10;
    `);

    const explainReservations = await prisma.$queryRawUnsafe<Array<{ "QUERY PLAN": string }>>(`
      EXPLAIN (ANALYZE, BUFFERS)
      SELECT id, booking_code, status
      FROM reservations
      WHERE room_id = 1 AND check_in < DATE '2026-12-31' AND check_out > DATE '2026-12-01';
    `);

    const explainAudit = await prisma.$queryRawUnsafe<Array<{ "QUERY PLAN": string }>>(`
      EXPLAIN (ANALYZE, BUFFERS)
      SELECT id, table_name, action, entry_hash
      FROM audit_logs
      WHERE table_name = 'rooms'
      ORDER BY created_at DESC
      LIMIT 20;
    `);

    console.log(
      JSON.stringify(
        {
          publicBaseTables: Number(tables[0]?.cnt ?? 0),
          views: views.map((v) => v.table_name),
          functionsAndProcedures: procs,
          triggers,
          explainPlans: {
            rooms: explainRooms.map((r) => r["QUERY PLAN"]),
            reservations: explainReservations.map((r) => r["QUERY PLAN"]),
            auditLogs: explainAudit.map((r) => r["QUERY PLAN"]),
          },
        },
        null,
        2
      )
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("EXPLAIN check failed:", err);
  process.exit(1);
});
