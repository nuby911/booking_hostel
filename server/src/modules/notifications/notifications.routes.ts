import type { PrismaClient } from "@prisma/client";
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth } from "../../middlewares/auth.middleware";
import { AppError } from "../../middlewares/error.middleware";
import { getValidated, validate } from "../../middlewares/validate.middleware";
import { sendSuccess } from "../../utils/response";

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const updatePrefsSchema = z.object({
  enableBooking: z.boolean().optional(),
  enableSecurity: z.boolean().optional(),
  enablePromo: z.boolean().optional(),
  enableReport: z.boolean().optional(),
});

export function createNotificationsRouter(prisma: PrismaClient): Router {
  const router = Router();
  router.use(requireAuth);

  router.get("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const items = await prisma.notification.findMany({
        where: { userId: req.user!.id },
        orderBy: [{ createdAt: "desc" }],
        take: 50,
      });
      const unreadCount = items.filter((n) => !n.isRead).length;
      sendSuccess(
        res,
        {
          unreadCount,
          items: items.map((n) => ({
            id: n.id,
            category: n.category,
            title: n.title,
            message: n.message,
            isRead: n.isRead,
            createdAt: n.createdAt.toISOString(),
          })),
        },
        "OK",
        200
      );
    } catch (err) {
      next(err);
    }
  });

  router.patch("/:id/read", validate({ params: idParamSchema }), async (req, res, next) => {
    try {
      const { params } = getValidated<unknown, unknown, { id: number }>(res);
      const existing = await prisma.notification.findUnique({ where: { id: params.id } });
      if (!existing || existing.userId !== req.user!.id) {
        throw new AppError(404, "Notifikasi tidak ditemukan");
      }
      const updated = await prisma.notification.update({
        where: { id: params.id },
        data: { isRead: true },
      });
      sendSuccess(res, { id: updated.id, isRead: updated.isRead }, "Notifikasi dibaca", 200);
    } catch (err) {
      next(err);
    }
  });

  router.post("/read-all", async (req, res, next) => {
    try {
      const result = await prisma.notification.updateMany({
        where: { userId: req.user!.id, isRead: false },
        data: { isRead: true },
      });
      sendSuccess(res, { updatedCount: result.count }, "Semua notifikasi ditandai terbaca", 200);
    } catch (err) {
      next(err);
    }
  });

  router.get("/preferences", async (req, res, next) => {
    try {
      const pref = await prisma.notificationPreference.upsert({
        where: { userId: req.user!.id },
        update: {},
        create: { userId: req.user!.id },
      });
      sendSuccess(res, pref, "OK", 200);
    } catch (err) {
      next(err);
    }
  });

  router.patch("/preferences", validate({ body: updatePrefsSchema }), async (req, res, next) => {
    try {
      const { body } = getValidated<z.infer<typeof updatePrefsSchema>>(res);
      const updated = await prisma.notificationPreference.upsert({
        where: { userId: req.user!.id },
        update: {
          ...(body.enableBooking !== undefined ? { enableBooking: body.enableBooking } : {}),
          ...(body.enableSecurity !== undefined ? { enableSecurity: body.enableSecurity } : {}),
          ...(body.enablePromo !== undefined ? { enablePromo: body.enablePromo } : {}),
          ...(body.enableReport !== undefined ? { enableReport: body.enableReport } : {}),
        },
        create: {
          userId: req.user!.id,
          enableBooking: body.enableBooking ?? true,
          enableSecurity: body.enableSecurity ?? true,
          enablePromo: body.enablePromo ?? true,
          enableReport: body.enableReport ?? false,
        },
      });
      sendSuccess(res, updated, "Preferensi notifikasi disimpan", 200);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
