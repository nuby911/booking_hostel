import type { PrismaClient } from "@prisma/client";
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { requireAdmin, requireAuth } from "../../middlewares/auth.middleware";
import { getValidated, validate } from "../../middlewares/validate.middleware";
import { sendSuccess } from "../../utils/response";
import { RbacService } from "./rbac.service";

const createRoleSchema = z.object({
  code: z.string().trim().min(2).max(50).regex(/^[a-z0-9_:-]+$/),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(250).optional(),
  parentRoleId: z.number().int().positive().nullable().optional(),
});

const createPermissionSchema = z.object({
  code: z.string().trim().min(2).max(80),
  module: z.string().trim().min(2).max(50),
  action: z.string().trim().min(2).max(50),
  description: z.string().trim().max(250).optional(),
});

const setRolePermsSchema = z.object({
  permissionIds: z.array(z.number().int().positive()),
});

const assignRoleSchema = z.object({
  roleId: z.number().int().positive(),
  expiresAt: z.string().datetime().nullable().optional(),
  reason: z.string().trim().max(250).optional(),
});

const requestAccessSchema = z.object({
  targetUserId: z.number().int().positive(),
  roleCode: z.string().trim().min(2).max(50),
  action: z.enum(["grant", "revoke"]).default("grant"),
  reason: z.string().trim().min(4).max(300),
});

const decideAccessSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  decisionNote: z.string().trim().max(300).optional(),
});

const userStatusSchema = z.object({
  isActive: z.boolean(),
  reason: z.string().trim().min(3, "Alasan perubahan status wajib diisi").max(300),
});

const idParam = z.object({ id: z.coerce.number().int().positive() });
const userRoleParam = z.object({
  userId: z.coerce.number().int().positive(),
  roleId: z.coerce.number().int().positive(),
});

export function createRbacRouter(prisma: PrismaClient): Router {
  const router = Router();
  const service = new RbacService(prisma);

  router.get("/my-permissions", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await service.getUserEffectivePermissions(req.user!.id);
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  });

  router.use(requireAuth, requireAdmin);

  router.get("/matrix", async (_req: Request, res: Response, next: NextFunction) => {
    try {
      sendSuccess(res, await service.getRbacMatrix(), "OK", 200);
    } catch (err) {
      next(err);
    }
  });

  router.get("/roles", async (_req: Request, res: Response, next: NextFunction) => {
    try {
      sendSuccess(res, await service.listRolesAndPermissions(), "OK", 200);
    } catch (err) {
      next(err);
    }
  });

  router.post("/roles", validate({ body: createRoleSchema }), async (req, res, next) => {
    try {
      const { body } = getValidated<z.infer<typeof createRoleSchema>>(res);
      sendSuccess(res, await service.createRole(req.user!.id, body), "Peran dibuat", 201);
    } catch (err) {
      next(err);
    }
  });

  router.post("/permissions", validate({ body: createPermissionSchema }), async (req, res, next) => {
    try {
      const { body } = getValidated<z.infer<typeof createPermissionSchema>>(res);
      sendSuccess(res, await service.createPermission(req.user!.id, body), "Izin dibuat", 201);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    "/roles/:id/permissions",
    validate({ params: idParam, body: setRolePermsSchema }),
    async (req, res, next) => {
      try {
        const { params, body } = getValidated<z.infer<typeof setRolePermsSchema>, unknown, { id: number }>(res);
        sendSuccess(
          res,
          await service.setRolePermissions(req.user!.id, params.id, body.permissionIds),
          "Izin peran diperbarui",
          200
        );
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    "/users/:id/roles",
    validate({ params: idParam, body: assignRoleSchema }),
    async (req, res, next) => {
      try {
        const { params, body } = getValidated<z.infer<typeof assignRoleSchema>, unknown, { id: number }>(res);
        sendSuccess(
          res,
          await service.assignUserRole(req.user!.id, { userId: params.id, ...body }),
          "Peran pengguna ditetapkan",
          201
        );
      } catch (err) {
        next(err);
      }
    }
  );

  router.delete(
    "/users/:userId/roles/:roleId",
    validate({ params: userRoleParam }),
    async (req, res, next) => {
      try {
        const { params } = getValidated<unknown, unknown, { userId: number; roleId: number }>(res);
        sendSuccess(
          res,
          await service.revokeUserRole(req.user!.id, params.userId, params.roleId),
          "Peran dicabut",
          200
        );
      } catch (err) {
        next(err);
      }
    }
  );

  router.post("/requests", validate({ body: requestAccessSchema }), async (req, res, next) => {
    try {
      const { body } = getValidated<z.infer<typeof requestAccessSchema>>(res);
      sendSuccess(res, await service.requestAccessChange(req.user!.id, body), "Permintaan dicatat", 201);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    "/requests/:id/decide",
    validate({ params: idParam, body: decideAccessSchema }),
    async (req, res, next) => {
      try {
        const { params, body } = getValidated<z.infer<typeof decideAccessSchema>, unknown, { id: number }>(res);
        sendSuccess(
          res,
          await service.decideAccessChange(req.user!.id, params.id, body),
          "Keputusan dicatat",
          200
        );
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    "/users/:id/status",
    validate({ params: idParam, body: userStatusSchema }),
    async (req, res, next) => {
      try {
        const { params, body } = getValidated<z.infer<typeof userStatusSchema>, unknown, { id: number }>(res);
        sendSuccess(
          res,
          await service.setUserAccountStatus(req.user!.id, params.id, body),
          "Status akun diperbarui",
          200
        );
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
