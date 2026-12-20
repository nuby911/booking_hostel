import type { PrismaClient } from "@prisma/client";
import { Router } from "express";
import type { StorageGateway } from "../../config/supabase";
import { requireAdmin, requireAuth } from "../../middlewares/auth.middleware";
import { parseSingleImageUpload } from "../../middlewares/upload.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { AdminController } from "./admin.controller";
import {
  adminPaymentsQuerySchema,
  adminReportsQuerySchema,
  adminReservationsQuerySchema,
  bulkCsvRoomsSchema,
  checkinSchema,
  createFacilitySchema,
  createFaqSchema,
  createRoomSchema,
  idParamSchema,
  rollbackVersionParamSchema,
  roomImageParamSchema,
  toggleReviewVisibilitySchema,
  updateFacilitySchema,
  updateFaqSchema,
  updateRoomSchema,
  updateSettingsSchema,
} from "./admin.schema";
import { AdminService } from "./admin.service";

export function createAdminRouter(
  prisma: PrismaClient,
  storage: StorageGateway
): Router {
  const router = Router();
  const service = new AdminService(prisma, storage);
  const controller = new AdminController(service);

  router.use(requireAuth, requireAdmin);

  // Dashboard
  router.get("/dashboard", controller.dashboard);

  // Rooms
  router.get("/rooms", controller.listRooms);
  router.post("/rooms", validate({ body: createRoomSchema }), controller.createRoom);
  router.post("/rooms/import-csv", validate({ body: bulkCsvRoomsSchema }), controller.importRoomsCsv);
  router.patch(
    "/rooms/:id",
    validate({ params: idParamSchema, body: updateRoomSchema }),
    controller.updateRoom
  );
  router.patch("/rooms/:id/soft-delete", validate({ params: idParamSchema }), controller.softDeleteRoom);
  router.patch("/rooms/:id/restore", validate({ params: idParamSchema }), controller.restoreRoom);
  router.get("/rooms/:id/versions", validate({ params: idParamSchema }), controller.listRoomVersions);
  router.post(
    "/rooms/:id/versions/:versionId/rollback",
    validate({ params: rollbackVersionParamSchema }),
    controller.rollbackRoomVersion
  );
  router.delete(
    "/rooms/:id",
    validate({ params: idParamSchema }),
    controller.deleteRoom
  );

  // Room images (Supabase Storage)
  router.post(
    "/rooms/:id/images",
    validate({ params: idParamSchema }),
    parseSingleImageUpload("image"),
    controller.uploadRoomImage
  );
  router.patch(
    "/rooms/:id/images/:imageId/primary",
    validate({ params: roomImageParamSchema }),
    controller.setPrimaryRoomImage
  );
  router.delete(
    "/rooms/:id/images/:imageId",
    validate({ params: roomImageParamSchema }),
    controller.deleteRoomImage
  );

  // Facilities
  router.get("/facilities", controller.listFacilities);
  router.get("/facilities/tree", controller.listFacilitiesTree);
  router.post(
    "/facilities",
    validate({ body: createFacilitySchema }),
    controller.createFacility
  );
  router.patch(
    "/facilities/:id",
    validate({ params: idParamSchema, body: updateFacilitySchema }),
    controller.updateFacility
  );
  router.delete(
    "/facilities/:id",
    validate({ params: idParamSchema }),
    controller.deleteFacility
  );

  // Reservations
  router.get(
    "/reservations",
    validate({ query: adminReservationsQuerySchema }),
    controller.listReservations
  );
  router.patch(
    "/reservations/:id/checkin",
    validate({ params: idParamSchema, body: checkinSchema }),
    controller.checkin
  );
  router.patch(
    "/reservations/:id/checkout",
    validate({ params: idParamSchema }),
    controller.checkout
  );

  // Payments
  router.get(
    "/payments",
    validate({ query: adminPaymentsQuerySchema }),
    controller.listPayments
  );

  // FAQs
  router.get("/faqs", controller.listFaqs);
  router.post("/faqs", validate({ body: createFaqSchema }), controller.createFaq);
  router.patch(
    "/faqs/:id",
    validate({ params: idParamSchema, body: updateFaqSchema }),
    controller.updateFaq
  );
  router.delete(
    "/faqs/:id",
    validate({ params: idParamSchema }),
    controller.deleteFaq
  );

  // Settings
  router.get("/settings", controller.getSettings);
  router.patch(
    "/settings",
    validate({ body: updateSettingsSchema }),
    controller.updateSettings
  );

  // Reports
  router.get(
    "/reports",
    validate({ query: adminReportsQuerySchema }),
    controller.reports
  );

  // Reviews
  router.get("/reviews", controller.listReviews);
  router.patch(
    "/reviews/:id/visibility",
    validate({ params: idParamSchema, body: toggleReviewVisibilitySchema }),
    controller.toggleReviewVisibility
  );
  router.delete(
    "/reviews/:id",
    validate({ params: idParamSchema }),
    controller.deleteReview
  );

  return router;
}
