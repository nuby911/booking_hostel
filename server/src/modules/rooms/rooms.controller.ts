import type { NextFunction, Request, Response } from "express";
import { getValidated } from "../../middlewares/validate.middleware";
import { sendSuccess } from "../../utils/response";
import type {
  ListRoomsQuery,
  RoomAvailabilityQuery,
  RoomCalendarQuery,
  RoomIdParams,
  SearchRoomsQuery,
} from "./rooms.schema";
import type { RoomsService } from "./rooms.service";

export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  list = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { query } = getValidated<unknown, ListRoomsQuery>(res);
      const rooms = await this.roomsService.listRooms(query);
      sendSuccess(res, rooms, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  search = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { query } = getValidated<unknown, SearchRoomsQuery>(res);
      const result = await this.roomsService.searchRoomsPaginated(query);
      sendSuccess(res, result, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  detail = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidated<unknown, unknown, RoomIdParams>(res);
      const room = await this.roomsService.getRoomById(params.id);
      sendSuccess(res, room, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  availability = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, query } = getValidated<
        unknown,
        RoomAvailabilityQuery,
        RoomIdParams
      >(res);
      const result = await this.roomsService.checkAvailability(
        params.id,
        query.checkIn,
        query.checkOut
      );
      sendSuccess(res, result, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  calendar = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, query } = getValidated<
        unknown,
        RoomCalendarQuery,
        RoomIdParams
      >(res);
      const result = await this.roomsService.getRoomCalendar(
        params.id,
        query.month
      );
      sendSuccess(res, result, "OK", 200);
    } catch (err) {
      next(err);
    }
  };
}
