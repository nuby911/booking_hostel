import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";

dotenv.config();

/**
 * Non-destructive 50,000-row PostgreSQL benchmark executed inside an isolated
 * session-local temporary table so live production data is never touched.
 */
async function main() {
  const dbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
  const prisma = new PrismaClient(
    dbUrl ? { datasources: { db: { url: dbUrl } } } : undefined
  );
  try {
    const tStart = Date.now();
    const result = await prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(`
          CREATE TEMP TABLE bench_reservations_50k (
            id INT PRIMARY KEY,
            room_id INT NOT NULL,
            check_in DATE NOT NULL,
            check_out DATE NOT NULL,
            status VARCHAR(20) NOT NULL,
            total_price NUMERIC(12,2) NOT NULL
          ) ON COMMIT DROP;
        `);

        const tInsertStart = Date.now();
        await tx.$executeRawUnsafe(`
          INSERT INTO bench_reservations_50k (id, room_id, check_in, check_out, status, total_price)
          SELECT
            g AS id,
            (g % 20) + 1 AS room_id,
            DATE '2025-01-01' + ((g * 2) % 700) AS check_in,
            DATE '2025-01-01' + ((g * 2) % 700) + 2 AS check_out,
            CASE WHEN g % 5 = 0 THEN 'cancelled' ELSE 'confirmed' END AS status,
            150000 + ((g % 6) * 50000) AS total_price
          FROM generate_series(1, 50000) AS g;
        `);
        const insertMs = Date.now() - tInsertStart;

        const tIdxStart = Date.now();
        await tx.$executeRawUnsafe(`
          CREATE INDEX idx_bench_room_dates
          ON bench_reservations_50k (room_id, check_in, check_out)
          WHERE status = 'confirmed';
        `);
        await tx.$executeRawUnsafe(`ANALYZE bench_reservations_50k;`);
        const indexMs = Date.now() - tIdxStart;

        const tLookupStart = Date.now();
        const overlapRows = await tx.$queryRawUnsafe<Array<{ cnt: bigint }>>(`
          SELECT COUNT(*) AS cnt
          FROM bench_reservations_50k
          WHERE room_id = 5
            AND status = 'confirmed'
            AND check_in < DATE '2026-06-15'
            AND check_out > DATE '2026-06-01';
        `);
        const lookupMs = Date.now() - tLookupStart;

        const explainRows = await tx.$queryRawUnsafe<Array<{ "QUERY PLAN": string }>>(`
          EXPLAIN (ANALYZE, BUFFERS)
          SELECT id, room_id, check_in, check_out, total_price
          FROM bench_reservations_50k
          WHERE room_id = 5
            AND status = 'confirmed'
            AND check_in >= DATE '2026-06-01'
            AND check_in < DATE '2026-07-01'
          ORDER BY check_in ASC
          LIMIT 20;
        `);

        return {
          rowsInserted: 50000,
          insertMs,
          indexMs,
          lookupMs,
          matchedRows: Number(overlapRows[0]?.cnt ?? 0),
          plan: explainRows.map((r) => r["QUERY PLAN"]),
        };
      },
      { maxWait: 15_000, timeout: 60_000 }
    );

    console.log(
      JSON.stringify(
        {
          benchmark: "bench_50k_postgres_temp",
          totalDurationMs: Date.now() - tStart,
          ...result,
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
  console.error("Benchmark failed:", err);
  process.exit(1);
});
