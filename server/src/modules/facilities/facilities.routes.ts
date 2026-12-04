import type { PrismaClient } from "@prisma/client";
import { Router, type NextFunction, type Request, type Response } from "express";
import { sendSuccess } from "../../utils/response";

export function createFacilitiesRouter(prisma: PrismaClient): Router {
  const router = Router();

  router.get(
    "/",
    async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const facilities = await prisma.facility.findMany({
          orderBy: { id: "asc" },
          select: {
            id: true,
            name: true,
            icon: true,
          },
        });
        sendSuccess(res, facilities, "OK", 200);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
