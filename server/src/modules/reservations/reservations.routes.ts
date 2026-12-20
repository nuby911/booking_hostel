import type { PrismaClient } from "@prisma/client";
import { Router } from "express";
import type { EmailGateway } from "../../config/email";
import type { MidtransGateway } from "../../config/midtrans";
import { requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { ReservationsController } from "./reservations.controller";
import {
  attachmentInputSchema,
  bookingCodeParamSchema,
  cancelRequestSchema,
  commentIdParamSchema,
  createReservationSchema,
  listMyReservationsQuerySchema,
  reservationCommentSchema,
  reservationIdParamSchema,
} from "./reservations.schema";
import { ReservationsService } from "./reservations.service";

export function createReservationsRouter(
  prisma: PrismaClient,
  midtrans: MidtransGateway,
  emailGateway?: EmailGateway
): Router {
  const router = Router();
  const service = new ReservationsService(prisma, midtrans, emailGateway);
  const controller = new ReservationsController(service);

  router.post(
    "/",
    requireAuth,
    validate({ body: createReservationSchema }),
    controller.create
  );

  router.get(
    "/my",
    requireAuth,
    validate({ query: listMyReservationsQuerySchema }),
    controller.listMy
  );

  router.post(
    "/:id/cancel",
    requireAuth,
    validate({ params: reservationIdParamSchema }),
    controller.cancel
  );

  router.post(
    "/:id/pay",
    requireAuth,
    validate({ params: reservationIdParamSchema }),
    controller.pay
  );

  router.post(
    "/:id/cancel-request",
    requireAuth,
    validate({ params: reservationIdParamSchema, body: cancelRequestSchema }),
    controller.requestCancelApproval
  );

  router.get(
    "/:id/attachments",
    requireAuth,
    validate({ params: reservationIdParamSchema }),
    controller.listAttachments
  );

  router.post(
    "/:id/attachments",
    requireAuth,
    validate({ params: reservationIdParamSchema, body: attachmentInputSchema }),
    controller.addAttachment
  );

  router.get(
    "/:id/comments",
    requireAuth,
    validate({ params: reservationIdParamSchema }),
    controller.listComments
  );

  router.post(
    "/:id/comments",
    requireAuth,
    validate({ params: reservationIdParamSchema, body: reservationCommentSchema }),
    controller.addComment
  );

  router.delete(
    "/:id/comments/:commentId",
    requireAuth,
    validate({ params: commentIdParamSchema }),
    controller.deleteComment
  );

  router.post(
    "/:bookingCode/resend-email",
    requireAuth,
    validate({ params: bookingCodeParamSchema }),
    controller.resendEmail
  );

  router.get(
    "/:bookingCode",
    requireAuth,
    validate({ params: bookingCodeParamSchema }),
    controller.getByBookingCode
  );

  return router;
}
