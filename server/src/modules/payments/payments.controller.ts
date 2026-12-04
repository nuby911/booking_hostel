import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../middlewares/error.middleware";
import { getValidated } from "../../middlewares/validate.middleware";
import { sendSuccess } from "../../utils/response";
import type { MidtransWebhookInput } from "./payments.schema";
import type { PaymentsService } from "./payments.service";

export class PaymentsController {
  constructor(private readonly service: PaymentsService) {}

  webhook = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { body } = getValidated<MidtransWebhookInput>(res);
      const data = await this.service.handleWebhook(body);
      sendSuccess(res, data, "Notifikasi diproses", 200);
    } catch (err) {
      next(err);
    }
  };

  sync = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(401, "Autentikasi diperlukan");
      }
      const { params } = getValidated<unknown, unknown, { orderId: string }>(
        res
      );
      const data = await this.service.syncPaymentStatus(
        params.orderId,
        req.user
      );
      sendSuccess(res, data, "Status pembayaran diperbarui", 200);
    } catch (err) {
      next(err);
    }
  };
}
