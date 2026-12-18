import type { PrismaClient } from "@prisma/client";
import { Router, type NextFunction, type Request, type Response } from "express";
import type { EmailGateway } from "../../config/email";
import type { MidtransGateway } from "../../config/midtrans";
import { requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { sendSuccess } from "../../utils/response";
import { PaymentsController } from "./payments.controller";
import { midtransWebhookSchema, orderIdParamSchema } from "./payments.schema";
import { PaymentsService } from "./payments.service";

export function createPaymentsRouter(
  prisma: PrismaClient,
  midtrans: MidtransGateway,
  emailGateway?: EmailGateway
): Router {
  const router = Router();
  const service = new PaymentsService(prisma, midtrans, emailGateway);
  const controller = new PaymentsController(service);

  router.get("/webhook", (_req: Request, res: Response) => {
    sendSuccess(res, { status: "ready" }, "Midtrans webhook ready", 200);
  });

  router.post(
    "/webhook",
    (req: Request, res: Response, next: NextFunction) => {
      if (
        !req.body ||
        (typeof req.body === "object" &&
          !Array.isArray(req.body) &&
          Object.keys(req.body as Record<string, unknown>).length === 0)
      ) {
        sendSuccess(res, { received: true, ping: true }, "Webhook aktif", 200);
        return;
      }
      next();
    },
    validate({ body: midtransWebhookSchema }),
    controller.webhook
  );

  router.post(
    "/:orderId/sync",
    requireAuth,
    validate({ params: orderIdParamSchema }),
    controller.sync
  );

  return router;
}
