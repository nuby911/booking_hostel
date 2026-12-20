import type { PrismaClient } from "@prisma/client";
import { Router } from "express";
import { validate } from "../../middlewares/validate.middleware";
import { RoomsController } from "./rooms.controller";
import {
  listRoomsQuerySchema,
  roomAvailabilityQuerySchema,
  roomCalendarQuerySchema,
  roomIdParamsSchema,
  searchRoomsQuerySchema,
} from "./rooms.schema";
import { RoomsService } from "./rooms.service";

export function createRoomsRouter(prisma: PrismaClient): Router {
  const router = Router();
  const roomsService = new RoomsService(prisma);
  const roomsController = new RoomsController(roomsService);

  router.get(
    "/",
    validate({ query: listRoomsQuerySchema }),
    roomsController.list
  );

  router.get(
    "/search",
    validate({ query: searchRoomsQuerySchema }),
    roomsController.search
  );

  router.get(
    "/:id",
    validate({ params: roomIdParamsSchema }),
    roomsController.detail
  );

  router.get(
    "/:id/availability",
    validate({
      params: roomIdParamsSchema,
      query: roomAvailabilityQuerySchema,
    }),
    roomsController.availability
  );

  router.get(
    "/:id/calendar",
    validate({
      params: roomIdParamsSchema,
      query: roomCalendarQuerySchema,
    }),
    roomsController.calendar
  );

  return router;
}
