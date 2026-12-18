import type { PrismaClient } from "@prisma/client";
import { Router } from "express";
import type { EmailGateway } from "../../config/email";
import type { MidtransGateway } from "../../config/midtrans";
import { requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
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
