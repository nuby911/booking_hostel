import { env } from "./config/env";
import { disconnectPrisma } from "./config/prisma";
import { createApp } from "./app";

const app = createApp();

if (!process.env.VERCEL) {
  const server = app.listen(env.PORT, () => {
    console.log(`HOSTELIA API server listening on port ${env.PORT}`);
  });

  let isShuttingDown = false;

  const shutdown = async (signal: string): Promise<void> => {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;
    console.log(`Received ${signal}, shutting down gracefully...`);

    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });

    await disconnectPrisma();
    process.exit(0);
  };

  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });

  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
}

export default app;
