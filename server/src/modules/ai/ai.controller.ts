import type { NextFunction, Request, Response } from "express";
import { getValidated } from "../../middlewares/validate.middleware";
import { sendSuccess } from "../../utils/response";
import type { ChatRequestInput } from "./ai.schema";
import type { AiService } from "./ai.service";

export class AiController {
  constructor(private readonly service: AiService) {}

  chat = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { body } = getValidated<ChatRequestInput>(res);
      const data = await this.service.chat(body, req.user);
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  getSession = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidated<
        unknown,
        unknown,
        { guestToken: string }
      >(res);
      const data = await this.service.getSessionHistory(params.guestToken);
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };
}
