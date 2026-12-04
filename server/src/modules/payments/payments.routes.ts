import type { PrismaClient } from "@prisma/client";
import { Router } from "express";
import type { MidtransGateway } from "../../config/midtrans";
import { requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { PaymentsController } from "./payments.controller";
import { midtransWebhookSchema, orderIdParamSchema } from "./payments.schema";
import { PaymentsService } from "./payments.service";

export function createPaymentsRouter(
  prisma: PrismaClient,
  midtrans: MidtransGateway
): Router {
  const router = Router();
  const service = new PaymentsService(prisma, midtrans);
  const controller = new PaymentsController(service);

  router.post(
    "/webhook",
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
