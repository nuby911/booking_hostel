import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../middlewares/error.middleware";
import { getValidated } from "../../middlewares/validate.middleware";
import { sendSuccess } from "../../utils/response";
import type {
  CreateReservationInput,
  ListMyReservationsQuery,
} from "./reservations.schema";
import type { ReservationsService } from "./reservations.service";

export class ReservationsController {
  constructor(private readonly service: ReservationsService) {}

  create = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(401, "Autentikasi diperlukan");
      }
      const { body } = getValidated<CreateReservationInput>(res);
      const data = await this.service.createReservation(req.user.id, body);
      sendSuccess(res, data, "Reservasi dibuat", 201);
    } catch (err) {
      next(err);
    }
  };

  listMy = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(401, "Autentikasi diperlukan");
      }
      const { query } = getValidated<unknown, ListMyReservationsQuery>(res);
      const data = await this.service.listMyReservations(
        req.user.id,
        query?.status
      );
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  getByBookingCode = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(401, "Autentikasi diperlukan");
      }
      const { params } = getValidated<
        unknown,
        unknown,
        { bookingCode: string }
      >(res);
      const data = await this.service.getReservationByBookingCode(
        params.bookingCode,
        req.user
      );
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  cancel = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(401, "Autentikasi diperlukan");
      }
      const { params } = getValidated<unknown, unknown, { id: number }>(res);
      const data = await this.service.cancelReservation(params.id, req.user);
      sendSuccess(res, data, "Reservasi dibatalkan", 200);
    } catch (err) {
      next(err);
    }
  };

  pay = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(401, "Autentikasi diperlukan");
      }
      const { params } = getValidated<unknown, unknown, { id: number }>(res);
      const data = await this.service.payReservation(params.id, req.user);
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  resendEmail = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(401, "Autentikasi diperlukan");
      }
      const { params } = getValidated<
        unknown,
        unknown,
        { bookingCode: string }
      >(res);
      const data = await this.service.resendETicketEmail(
        params.bookingCode,
        req.user
      );
      sendSuccess(res, data, "E-tiket dikirim", 200);
    } catch (err) {
      next(err);
    }
  };
}
