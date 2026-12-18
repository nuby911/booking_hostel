import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../middlewares/error.middleware";
import { getValidated } from "../../middlewares/validate.middleware";
import { sendSuccess } from "../../utils/response";
import type { CreateReviewInput, RoomReviewsParams } from "./reviews.schema";
import type { ReviewsService } from "./reviews.service";

export class ReviewsController {
  constructor(private readonly service: ReviewsService) {}

  getByRoom = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidated<unknown, unknown, RoomReviewsParams>(res);
      const data = await this.service.getRoomReviews(params.id);
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  create = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(401, "Autentikasi diperlukan");
      }
      const { body } = getValidated<CreateReviewInput>(res);
      const data = await this.service.createReview(req.user.id, body);
      sendSuccess(res, data, "Ulasan terkirim", 201);
    } catch (err) {
      next(err);
    }
  };
}
