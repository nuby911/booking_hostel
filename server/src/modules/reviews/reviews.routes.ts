import type { PrismaClient } from "@prisma/client";
import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { ReviewsController } from "./reviews.controller";
import { createReviewSchema, roomReviewsParamsSchema } from "./reviews.schema";
import { ReviewsService } from "./reviews.service";

export function createReviewsRouter(prisma: PrismaClient): Router {
  const router = Router();
  const service = new ReviewsService(prisma);
  const controller = new ReviewsController(service);

  router.get(
    "/room/:id",
    validate({ params: roomReviewsParamsSchema }),
    controller.getByRoom
  );

  router.post(
    "/",
    requireAuth,
    validate({ body: createReviewSchema }),
    controller.create
  );

  return router;
}
