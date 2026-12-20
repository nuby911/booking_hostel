import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../middlewares/error.middleware";
import { getValidated } from "../../middlewares/validate.middleware";
import { sendSuccess } from "../../utils/response";
import type {
  AdminPaymentsQuery,
  AdminReportsQuery,
  AdminReservationsQuery,
  CheckinInput,
  CreateFacilityInput,
  CreateFaqInput,
  CreateRoomInput,
  ToggleReviewVisibilityInput,
  UpdateFacilityInput,
  UpdateFaqInput,
  UpdateRoomInput,
  UpdateSettingsInput,
} from "./admin.schema";
import type { AdminService } from "./admin.service";

export class AdminController {
  constructor(private readonly service: AdminService) {}

  dashboard = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const data = await this.service.getDashboard();
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  // Rooms
  listRooms = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const data = await this.service.listRooms();
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  createRoom = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { body } = getValidated<CreateRoomInput>(res);
      const data = await this.service.createRoom(body);
      sendSuccess(res, data, "Kamar ditambahkan", 201);
    } catch (err) {
      next(err);
    }
  };

  updateRoom = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, body } = getValidated<
        UpdateRoomInput,
        unknown,
        { id: number }
      >(res);
      const data = await this.service.updateRoom(params.id, body, req.user?.id);
      sendSuccess(res, data, "Kamar diperbarui", 200);
    } catch (err) {
      next(err);
    }
  };

  softDeleteRoom = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidated<unknown, unknown, { id: number }>(res);
      const data = await this.service.softDeleteRoom(params.id, req.user?.id);
      sendSuccess(res, data, "Kamar diarsipkan (soft delete)", 200);
    } catch (err) {
      next(err);
    }
  };

  restoreRoom = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidated<unknown, unknown, { id: number }>(res);
      const data = await this.service.restoreRoom(params.id, req.user?.id);
      sendSuccess(res, data, "Kamar dipulihkan", 200);
    } catch (err) {
      next(err);
    }
  };

  listRoomVersions = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidated<unknown, unknown, { id: number }>(res);
      const data = await this.service.listRoomVersions(params.id);
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  rollbackRoomVersion = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidated<unknown, unknown, { id: number; versionId: number }>(res);
      const data = await this.service.rollbackRoomVersion(params.id, params.versionId, req.user?.id);
      sendSuccess(res, data, "Versi kamar dipulihkan", 200);
    } catch (err) {
      next(err);
    }
  };

  importRoomsCsv = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { body } = getValidated<{ csvContent: string }>(res);
      const data = await this.service.importRoomsFromCsv(body.csvContent, req.user?.id);
      sendSuccess(res, data, "Impor kamar CSV berhasil", 201);
    } catch (err) {
      next(err);
    }
  };

  listFacilitiesTree = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const data = await this.service.listFacilitiesTree();
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  deleteRoom = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidated<unknown, unknown, { id: number }>(res);
      const data = await this.service.deleteRoom(params.id);
      sendSuccess(res, data, "Kamar dihapus", 200);
    } catch (err) {
      next(err);
    }
  };

  // Room images
  uploadRoomImage = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidated<unknown, unknown, { id: number }>(res);
      if (!req.uploadedFile) {
        throw new AppError(400, "File 'image' wajib diunggah");
      }
      const rawPrimary =
        typeof req.body?.isPrimary === "string"
          ? req.body.isPrimary.toLowerCase()
          : "";
      const wantsPrimary = rawPrimary === "true" || rawPrimary === "1";
      const data = await this.service.uploadRoomImage(
        params.id,
        req.uploadedFile,
        wantsPrimary
      );
      sendSuccess(res, data, "Foto diunggah", 201);
    } catch (err) {
      next(err);
    }
  };

  setPrimaryRoomImage = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidated<
        unknown,
        unknown,
        { id: number; imageId: number }
      >(res);
      const data = await this.service.setPrimaryRoomImage(
        params.id,
        params.imageId
      );
      sendSuccess(res, data, "Foto utama diperbarui", 200);
    } catch (err) {
      next(err);
    }
  };

  deleteRoomImage = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidated<
        unknown,
        unknown,
        { id: number; imageId: number }
      >(res);
      const data = await this.service.deleteRoomImage(
        params.id,
        params.imageId
      );
      sendSuccess(res, data, "Foto dihapus", 200);
    } catch (err) {
      next(err);
    }
  };

  // Facilities
  listFacilities = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const data = await this.service.listFacilities();
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  createFacility = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { body } = getValidated<CreateFacilityInput>(res);
      const data = await this.service.createFacility(body);
      sendSuccess(res, data, "Fasilitas ditambahkan", 201);
    } catch (err) {
      next(err);
    }
  };

  updateFacility = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, body } = getValidated<
        UpdateFacilityInput,
        unknown,
        { id: number }
      >(res);
      const data = await this.service.updateFacility(params.id, body);
      sendSuccess(res, data, "Fasilitas diperbarui", 200);
    } catch (err) {
      next(err);
    }
  };

  deleteFacility = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidated<unknown, unknown, { id: number }>(res);
      const data = await this.service.deleteFacility(params.id);
      sendSuccess(res, data, "Fasilitas dihapus", 200);
    } catch (err) {
      next(err);
    }
  };

  // Reservations
  listReservations = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { query } = getValidated<unknown, AdminReservationsQuery>(res);
      const data = await this.service.listReservations(query ?? {});
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  checkin = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, body } = getValidated<
        CheckinInput,
        unknown,
        { id: number }
      >(res);
      const data = await this.service.checkinReservation(params.id, body, req.user?.id);
      sendSuccess(res, data, "Check-in berhasil", 200);
    } catch (err) {
      next(err);
    }
  };

  checkout = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidated<unknown, unknown, { id: number }>(res);
      const data = await this.service.checkoutReservation(params.id, req.user?.id);
      sendSuccess(res, data, "Check-out berhasil", 200);
    } catch (err) {
      next(err);
    }
  };

  // Payments
  listPayments = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { query } = getValidated<unknown, AdminPaymentsQuery>(res);
      const data = await this.service.listPayments(query ?? {});
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  // FAQs
  listFaqs = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const data = await this.service.listFaqs();
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  createFaq = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { body } = getValidated<CreateFaqInput>(res);
      const data = await this.service.createFaq(body);
      sendSuccess(res, data, "FAQ ditambahkan", 201);
    } catch (err) {
      next(err);
    }
  };

  updateFaq = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, body } = getValidated<
        UpdateFaqInput,
        unknown,
        { id: number }
      >(res);
      const data = await this.service.updateFaq(params.id, body);
      sendSuccess(res, data, "FAQ diperbarui", 200);
    } catch (err) {
      next(err);
    }
  };

  deleteFaq = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidated<unknown, unknown, { id: number }>(res);
      const data = await this.service.deleteFaq(params.id);
      sendSuccess(res, data, "FAQ dihapus", 200);
    } catch (err) {
      next(err);
    }
  };

  // Settings
  getSettings = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const data = await this.service.getSettings();
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  updateSettings = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { body } = getValidated<UpdateSettingsInput>(res);
      const data = await this.service.updateSettings(body);
      sendSuccess(res, data, "Pengaturan disimpan", 200);
    } catch (err) {
      next(err);
    }
  };

  // Reports
  reports = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { query } = getValidated<unknown, AdminReportsQuery>(res);
      const data = await this.service.getReports(query ?? {});
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  // Reviews
  listReviews = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const data = await this.service.listReviews();
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  toggleReviewVisibility = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params, body } = getValidated<
        ToggleReviewVisibilityInput,
        unknown,
        { id: number }
      >(res);
      const data = await this.service.toggleReviewVisibility(
        params.id,
        body.isVisible
      );
      sendSuccess(res, data, "Status ulasan diperbarui", 200);
    } catch (err) {
      next(err);
    }
  };

  deleteReview = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { params } = getValidated<unknown, unknown, { id: number }>(res);
      const data = await this.service.deleteReview(params.id);
      sendSuccess(res, data, "Ulasan dihapus", 200);
    } catch (err) {
      next(err);
    }
  };
}
