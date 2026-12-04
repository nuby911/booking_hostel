import type { PrismaClient } from "@prisma/client";
import { Router, type NextFunction, type Request, type Response } from "express";
import { sendSuccess } from "../../utils/response";

export function createHostelRouter(prisma: PrismaClient): Router {
  const router = Router();

  router.get(
    "/info",
    async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const [settings, faqs] = await Promise.all([
          prisma.hostelSetting.findUnique({
            where: { id: 1 },
          }),
          prisma.hostelFaq.findMany({
            where: { isActive: true },
            orderBy: { sortOrder: "asc" },
          }),
        ]);

        sendSuccess(res, { settings, faqs }, "OK", 200);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
