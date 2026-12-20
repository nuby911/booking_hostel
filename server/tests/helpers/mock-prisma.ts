import type {
  ChatMessage,
  ChatSession,
  Facility,
  HostelFaq,
  HostelSetting,
  PasswordResetToken,
  Payment,
  PrismaClient,
  Reservation,
  Review,
  Room,
  RoomFacility,
  RoomImage,
  User,
} from "@prisma/client";
import {
  createEnterpriseDelegates,
  createEnterpriseStore,
  type EnterpriseStore,
} from "./mock-enterprise";

type WhereValue = unknown;

function comparePrimitives(a: unknown, b: unknown): number {
  if (a instanceof Date && b instanceof Date) {
    return a.getTime() - b.getTime();
  }
  if (typeof a === "number" && typeof b === "number") {
    return a - b;
  }
  if (typeof a === "boolean" && typeof b === "boolean") {
    return Number(a) - Number(b);
  }
  return String(a).localeCompare(String(b));
}

function matchCondition(actual: unknown, condition: WhereValue): boolean {
  if (
    condition !== null &&
    typeof condition === "object" &&
    !(condition instanceof Date) &&
    !Array.isArray(condition)
  ) {
    const ops = condition as Record<string, unknown>;
    const knownKeys = ["in", "gte", "lte", "gt", "lt", "equals"];
    const hasOperator = knownKeys.some((key) => key in ops);

    if (hasOperator) {
      if ("equals" in ops && comparePrimitives(actual, ops.equals) !== 0) {
        return false;
      }
      if ("in" in ops) {
        const list = ops.in as unknown[];
        if (!list.some((item) => item === actual)) {
          return false;
        }
      }
      if ("gte" in ops) {
        if (actual === null || actual === undefined) return false;
        if (comparePrimitives(actual, ops.gte) < 0) return false;
      }
      if ("lte" in ops) {
        if (actual === null || actual === undefined) return false;
        if (comparePrimitives(actual, ops.lte) > 0) return false;
      }
      if ("gt" in ops) {
        if (actual === null || actual === undefined) return false;
        if (comparePrimitives(actual, ops.gt) <= 0) return false;
      }
      if ("lt" in ops) {
        if (actual === null || actual === undefined) return false;
        if (comparePrimitives(actual, ops.lt) >= 0) return false;
      }
      return true;
    }
  }

  if (actual instanceof Date && condition instanceof Date) {
    return actual.getTime() === condition.getTime();
  }

  return actual === condition;
}

function applySelect<T extends Record<string, unknown>>(
  row: T,
  select?: Record<string, boolean>
): Record<string, unknown> {
  if (!select) {
    return { ...row };
  }
  const result: Record<string, unknown> = {};
  for (const [key, enabled] of Object.entries(select)) {
    if (enabled) {
      result[key] = row[key];
    }
  }
  return result;
}

function sortRows<T extends Record<string, unknown>>(
  rows: T[],
  orderBy?:
    | Record<string, "asc" | "desc">
    | Array<Record<string, "asc" | "desc">>
): T[] {
  if (!orderBy) {
    return [...rows];
  }
  const rules = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((a, b) => {
    for (const rule of rules) {
      for (const [field, dir] of Object.entries(rule)) {
        const cmp = comparePrimitives(a[field], b[field]);
        if (cmp !== 0) {
          return dir === "asc" ? cmp : -cmp;
        }
      }
    }
    return 0;
  });
}

export interface MockPrismaStore extends EnterpriseStore {
  users: User[];
  rooms: Room[];
  roomImages: RoomImage[];
  facilities: Facility[];
  roomFacilities: RoomFacility[];
  reservations: Reservation[];
  payments: Payment[];
  hostelSettings: HostelSetting[];
  hostelFaqs: HostelFaq[];
  chatSessions: ChatSession[];
  chatMessages: ChatMessage[];
  passwordResetTokens: PasswordResetToken[];
  reviews: Review[];
}

export type MockPrismaClient = PrismaClient & {
  __store: MockPrismaStore;
  __reset: () => void;
};

export function createMockPrisma(): MockPrismaClient {
  const store: MockPrismaStore = {
    users: [],
    rooms: [],
    roomImages: [],
    facilities: [],
    roomFacilities: [],
    reservations: [],
    payments: [],
    hostelSettings: [],
    hostelFaqs: [],
    chatSessions: [],
    chatMessages: [],
    passwordResetTokens: [],
    reviews: [],
    ...createEnterpriseStore(),
  };

  const seq = {
    user: 1,
    room: 1,
    roomImage: 1,
    facility: 1,
    roomFacility: 1,
    reservation: 1,
    payment: 1,
    hostelFaq: 1,
    chatSession: 1,
    chatMessage: 1,
    passwordResetToken: 1,
    review: 1,
  };

  const matchRecord = (
    record: Record<string, unknown>,
    where?: Record<string, unknown>,
    customMatchers?: Record<string, (row: Record<string, unknown>, val: unknown) => boolean>
  ): boolean => {
    if (!where) return true;

    for (const [key, val] of Object.entries(where)) {
      if (val === undefined) continue;

      if (key === "AND") {
        const clauses = Array.isArray(val) ? val : [val];
        if (
          !clauses.every((clause) =>
            matchRecord(record, clause as Record<string, unknown>, customMatchers)
          )
        ) {
          return false;
        }
        continue;
      }

      if (key === "OR") {
        const clauses = Array.isArray(val) ? val : [val];
        if (
          !clauses.some((clause) =>
            matchRecord(record, clause as Record<string, unknown>, customMatchers)
          )
        ) {
          return false;
        }
        continue;
      }

      if (key === "NOT") {
        const clauses = Array.isArray(val) ? val : [val];
        if (
          clauses.some((clause) =>
            matchRecord(record, clause as Record<string, unknown>, customMatchers)
          )
        ) {
          return false;
        }
        continue;
      }

      if (customMatchers && key in customMatchers) {
        if (!customMatchers[key](record, val)) {
          return false;
        }
        continue;
      }

      if (!matchCondition(record[key], val)) {
        return false;
      }
    }

    return true;
  };

  const matchRoomFacilitiesFilter = (
    roomRow: Record<string, unknown>,
    val: unknown
  ): boolean => {
    const filter = val as { some?: Record<string, unknown> };
    if (!filter?.some) return true;
    const roomId = roomRow.id as number;
    const linked = store.roomFacilities.filter((rf) => rf.roomId === roomId);
    return linked.some((rf) =>
      matchRecord(rf as unknown as Record<string, unknown>, filter.some)
    );
  };

  const hydrateRoom = (
    room: Room,
    include?: Record<string, unknown>,
    select?: Record<string, boolean>
  ): Record<string, unknown> => {
    if (select) {
      return applySelect(room as unknown as Record<string, unknown>, select);
    }

    const result: Record<string, unknown> = { ...room };
    if (include?.images) {
      const imgOpts =
        typeof include.images === "object" && include.images !== null
          ? (include.images as {
              orderBy?:
                | Record<string, "asc" | "desc">
                | Array<Record<string, "asc" | "desc">>;
            })
          : {};
      const imgs = store.roomImages.filter((img) => img.roomId === room.id);
      result.images = sortRows(
        imgs as unknown as Array<Record<string, unknown>>,
        imgOpts.orderBy
      );
    }

    if (include?.facilities) {
      const facOpts =
        typeof include.facilities === "object" && include.facilities !== null
          ? (include.facilities as { include?: { facility?: boolean } })
          : {};
      const rfs = store.roomFacilities.filter((rf) => rf.roomId === room.id);
      result.facilities = rfs.map((rf) => {
        if (facOpts.include?.facility) {
          const facility = store.facilities.find((f) => f.id === rf.facilityId);
          return { ...rf, facility: facility ? { ...facility } : null };
        }
        return { ...rf };
      });
    }

    return result;
  };

  interface ReservationCreateData {
    bookingCode: string;
    userId: number;
    roomId: number;
    promoId?: number | null;
    checkIn: Date;
    checkOut: Date;
    guestCount: number;
    totalNights: number;
    roomPrice: number;
    discountAmount?: number;
    totalPrice: number;
    status: Reservation["status"];
    identityNumber?: string | null;
    identityEncrypted?: string | null;
    idempotencyKey?: string | null;
    notes: string | null;
    expiresAt: Date;
    checkedInAt?: Date | null;
    checkedOutAt?: Date | null;
  }

  const createUserRecord = (data: {
    name: string;
    email: string;
    phone?: string | null;
    passwordHash: string;
    role?: User["role"];
    emailVerified?: boolean;
    isActive?: boolean;
    twoFactorEnabled?: boolean;
    consentVersion?: string | null;
    consentAcceptedAt?: Date | null;
  }): User => {
    if (store.users.some((u) => u.email === data.email)) {
      const err = new Error("Unique constraint failed on email") as Error & {
        code: string;
      };
      err.code = "P2002";
      throw err;
    }
    const now = new Date();
    const created: User = {
      id: seq.user++,
      name: data.name,
      email: data.email,
      phone: data.phone ?? null,
      passwordHash: data.passwordHash,
      role: data.role ?? "guest",
      isActive: data.isActive ?? true,
      deactivatedReason: null,
      deactivatedAt: null,
      emailVerified: data.emailVerified ?? true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      twoFactorEnabled: data.twoFactorEnabled ?? false,
      deletedAt: null,
      anonymizedAt: null,
      consentVersion: data.consentVersion ?? null,
      consentAcceptedAt: data.consentAcceptedAt ?? null,
      createdAt: now,
      updatedAt: now,
    };
    store.users.push(created);
    return created;
  };

  const createRoomRecord = (data: {
    roomNumber: string;
    name: string;
    slug: string;
    description?: string | null;
    capacity: number;
    pricePerNight: number;
    status?: Room["status"];
  }): Room => {
    const now = new Date();
    const created = {
      id: seq.room++,
      roomNumber: data.roomNumber,
      name: data.name,
      slug: data.slug,
      description: data.description ?? null,
      capacity: data.capacity,
      pricePerNight: data.pricePerNight as unknown as Room["pricePerNight"],
      status: data.status ?? "active",
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    } satisfies Room;
    store.rooms.push(created);
    return created;
  };

  const createReservationRecord = (data: ReservationCreateData): Reservation => {
    const now = new Date();
    const created = {
      id: seq.reservation++,
      bookingCode: data.bookingCode,
      userId: data.userId,
      roomId: data.roomId,
      promoId: data.promoId ?? null,
      checkIn: data.checkIn,
      checkOut: data.checkOut,
      guestCount: data.guestCount,
      totalNights: data.totalNights,
      roomPrice: data.roomPrice as unknown as Reservation["roomPrice"],
      discountAmount: (data.discountAmount ?? 0) as unknown as Reservation["discountAmount"],
      totalPrice: data.totalPrice as unknown as Reservation["totalPrice"],
      status: data.status,
      identityNumber: data.identityNumber ?? null,
      identityEncrypted: data.identityEncrypted ?? null,
      idempotencyKey: data.idempotencyKey ?? null,
      notes: data.notes ?? null,
      expiresAt: data.expiresAt,
      checkedInAt: data.checkedInAt ?? null,
      checkedOutAt: data.checkedOutAt ?? null,
      createdAt: now,
      updatedAt: now,
    } satisfies Reservation;
    store.reservations.push(created);
    return created;
  };

  const hydrateReservation = (
    resv: Reservation,
    include?: Record<string, unknown>,
    select?: Record<string, boolean>
  ): Record<string, unknown> => {
    if (select) {
      return applySelect(resv as unknown as Record<string, unknown>, select);
    }

    const result: Record<string, unknown> = { ...resv };
    if (include?.room) {
      const room = store.rooms.find((r) => r.id === resv.roomId);
      if (room) {
        const roomInclude =
          typeof include.room === "object" && include.room !== null
            ? (include.room as { include?: Record<string, unknown> }).include
            : undefined;
        result.room = hydrateRoom(room, roomInclude);
      } else {
        result.room = null;
      }
    }
    if (include?.user) {
      const user = store.users.find((u) => u.id === resv.userId);
      if (user) {
        const userSelect =
          typeof include.user === "object" && include.user !== null
            ? (include.user as { select?: Record<string, boolean> }).select
            : undefined;
        result.user = applySelect(
          user as unknown as Record<string, unknown>,
          userSelect
        );
      } else {
        result.user = null;
      }
    }
    if (include?.payments) {
      result.payments = store.payments
        .filter((p) => p.reservationId === resv.id)
        .map((p) => ({ ...p }));
    }
    return result;
  };

  const client: Record<string, unknown> = {
    __store: store,
    __reset: () => {
      store.users.length = 0;
      store.rooms.length = 0;
      store.roomImages.length = 0;
      store.facilities.length = 0;
      store.roomFacilities.length = 0;
      store.reservations.length = 0;
      store.payments.length = 0;
      store.hostelSettings.length = 0;
      store.hostelFaqs.length = 0;
      store.chatSessions.length = 0;
      store.chatMessages.length = 0;
      store.passwordResetTokens.length = 0;
      store.reviews.length = 0;
      seq.user = 1;
      seq.room = 1;
      seq.roomImage = 1;
      seq.facility = 1;
      seq.roomFacility = 1;
      seq.reservation = 1;
      seq.payment = 1;
      seq.hostelFaq = 1;
      seq.chatSession = 1;
      seq.chatMessage = 1;
      seq.passwordResetToken = 1;
      seq.review = 1;
    },

    user: {
      async findUnique(args: {
        where: { id?: number; email?: string };
        select?: Record<string, boolean>;
      }) {
        const found = store.users.find((u) => {
          if (args.where.id !== undefined) return u.id === args.where.id;
          if (args.where.email !== undefined)
            return u.email === args.where.email;
          return false;
        });
        if (!found) return null;
        return applySelect(
          found as unknown as Record<string, unknown>,
          args.select
        );
      },

      async findMany(args?: {
        where?: Record<string, unknown>;
        orderBy?: Record<string, "asc" | "desc">;
        select?: Record<string, boolean>;
      }) {
        const filtered = store.users.filter((u) =>
          matchRecord(u as unknown as Record<string, unknown>, args?.where)
        );
        const sorted = sortRows(
          filtered as unknown as Array<Record<string, unknown>>,
          args?.orderBy
        );
        return sorted.map((row) => applySelect(row, args?.select));
      },

      async create(args: {
        data: {
          name: string;
          email: string;
          phone?: string | null;
          passwordHash: string;
          role?: User["role"];
        };
        select?: Record<string, boolean>;
      }) {
        const created = createUserRecord(args.data);
        return applySelect(
          created as unknown as Record<string, unknown>,
          args.select
        );
      },

      async update(args: {
        where: { id?: number; email?: string };
        data: Partial<User>;
        select?: Record<string, boolean>;
      }) {
        const idx = store.users.findIndex((u) => {
          if (args.where.id !== undefined) return u.id === args.where.id;
          if (args.where.email !== undefined)
            return u.email === args.where.email;
          return false;
        });
        if (idx === -1) throw new Error("User not found");
        const updated: User = {
          ...store.users[idx],
          ...args.data,
          updatedAt: new Date(),
        };
        store.users[idx] = updated;
        return applySelect(
          updated as unknown as Record<string, unknown>,
          args.select
        );
      },

      async upsert(args: {
        where: { email: string };
        update: Partial<User>;
        create: {
          name: string;
          email: string;
          phone?: string | null;
          passwordHash: string;
          role?: User["role"];
        };
      }) {
        const idx = store.users.findIndex((u) => u.email === args.where.email);
        if (idx !== -1) {
          const updated: User = {
            ...store.users[idx],
            ...args.update,
            updatedAt: new Date(),
          };
          store.users[idx] = updated;
          return { ...updated };
        }
        return { ...createUserRecord(args.create) };
      },
    },

    facility: {
      async findMany(args?: {
        where?: Record<string, unknown>;
        orderBy?: Record<string, "asc" | "desc">;
        select?: Record<string, boolean>;
      }) {
        const filtered = store.facilities.filter((f) =>
          matchRecord(f as unknown as Record<string, unknown>, args?.where)
        );
        const sorted = sortRows(
          filtered as unknown as Array<Record<string, unknown>>,
          args?.orderBy
        );
        return sorted.map((row) => applySelect(row, args?.select));
      },

      async findUnique(args: { where: { id?: number; name?: string } }) {
        const found = store.facilities.find((f) => {
          if (args.where.id !== undefined) return f.id === args.where.id;
          if (args.where.name !== undefined) return f.name === args.where.name;
          return false;
        });
        return found ? { ...found } : null;
      },

      async create(args: { data: { name: string; icon?: string; parentId?: number | null } }) {
        const created: Facility = {
          id: seq.facility++,
          name: args.data.name,
          icon: args.data.icon ?? "check",
          parentId: args.data.parentId ?? null,
          deletedAt: null,
          createdAt: new Date(),
        };
        store.facilities.push(created);
        return { ...created };
      },

      async update(args: {
        where: { id: number };
        data: Partial<Pick<Facility, "name" | "icon" | "parentId" | "deletedAt">>;
      }) {
        const idx = store.facilities.findIndex((f) => f.id === args.where.id);
        if (idx === -1) throw new Error("Facility not found");
        store.facilities[idx] = { ...store.facilities[idx], ...args.data };
        return { ...store.facilities[idx] };
      },

      async delete(args: { where: { id: number } }) {
        const idx = store.facilities.findIndex((f) => f.id === args.where.id);
        if (idx === -1) throw new Error("Facility not found");
        const [removed] = store.facilities.splice(idx, 1);
        for (let i = store.roomFacilities.length - 1; i >= 0; i--) {
          if (store.roomFacilities[i].facilityId === removed.id) {
            store.roomFacilities.splice(i, 1);
          }
        }
        return { ...removed };
      },

      async upsert(args: {
        where: { name: string };
        update: { icon: string };
        create: { name: string; icon: string };
      }) {
        const idx = store.facilities.findIndex(
          (f) => f.name === args.where.name
        );
        if (idx !== -1) {
          store.facilities[idx] = {
            ...store.facilities[idx],
            ...args.update,
          };
          return { ...store.facilities[idx] };
        }
        const created: Facility = {
          id: seq.facility++,
          name: args.create.name,
          icon: args.create.icon,
          parentId: null,
          deletedAt: null,
          createdAt: new Date(),
        };
        store.facilities.push(created);
        return { ...created };
      },
    },

    room: {
      async findMany(args?: {
        where?: Record<string, unknown>;
        include?: Record<string, unknown>;
        select?: Record<string, boolean>;
        orderBy?:
          | Record<string, "asc" | "desc">
          | Array<Record<string, "asc" | "desc">>;
      }) {
        const filtered = store.rooms.filter((r) =>
          matchRecord(r as unknown as Record<string, unknown>, args?.where, {
            facilities: matchRoomFacilitiesFilter,
          })
        );
        const sorted = sortRows(
          filtered as unknown as Array<Record<string, unknown>>,
          args?.orderBy
        ) as unknown as Room[];
        return sorted.map((room) =>
          hydrateRoom(room, args?.include, args?.select)
        );
      },

      async findUnique(args: {
        where: { id?: number; roomNumber?: string; slug?: string };
        include?: Record<string, unknown>;
        select?: Record<string, boolean>;
      }) {
        const found = store.rooms.find((r) => {
          if (args.where.id !== undefined) return r.id === args.where.id;
          if (args.where.roomNumber !== undefined)
            return r.roomNumber === args.where.roomNumber;
          if (args.where.slug !== undefined) return r.slug === args.where.slug;
          return false;
        });
        if (!found) return null;
        return hydrateRoom(found, args.include, args.select);
      },

      async count(args?: { where?: Record<string, unknown> }) {
        return store.rooms.filter((r) =>
          matchRecord(r as unknown as Record<string, unknown>, args?.where)
        ).length;
      },

      async create(args: {
        data: {
          roomNumber: string;
          name: string;
          slug: string;
          description?: string | null;
          capacity: number;
          pricePerNight: number;
          status?: Room["status"];
        };
      }) {
        return { ...createRoomRecord(args.data) };
      },

      async update(args: {
        where: { id: number };
        data: Partial<Omit<Room, "pricePerNight">> & { pricePerNight?: number };
      }) {
        const idx = store.rooms.findIndex((r) => r.id === args.where.id);
        if (idx === -1) throw new Error("Room not found");
        const { pricePerNight, ...rest } = args.data;
        store.rooms[idx] = {
          ...store.rooms[idx],
          ...rest,
          ...(pricePerNight !== undefined
            ? {
                pricePerNight:
                  pricePerNight as unknown as Room["pricePerNight"],
              }
            : {}),
          updatedAt: new Date(),
        };
        return { ...store.rooms[idx] };
      },

      async delete(args: { where: { id: number } }) {
        const idx = store.rooms.findIndex((r) => r.id === args.where.id);
        if (idx === -1) throw new Error("Room not found");
        const [removed] = store.rooms.splice(idx, 1);
        for (let i = store.roomImages.length - 1; i >= 0; i--) {
          if (store.roomImages[i].roomId === removed.id) {
            store.roomImages.splice(i, 1);
          }
        }
        for (let i = store.roomFacilities.length - 1; i >= 0; i--) {
          if (store.roomFacilities[i].roomId === removed.id) {
            store.roomFacilities.splice(i, 1);
          }
        }
        return { ...removed };
      },

      async upsert(args: {
        where: { roomNumber: string };
        update: {
          name: string;
          slug: string;
          description: string | null;
          capacity: number;
          pricePerNight: number;
          status: Room["status"];
        };
        create: {
          roomNumber: string;
          name: string;
          slug: string;
          description: string | null;
          capacity: number;
          pricePerNight: number;
          status: Room["status"];
        };
      }) {
        const idx = store.rooms.findIndex(
          (r) => r.roomNumber === args.where.roomNumber
        );
        if (idx !== -1) {
          store.rooms[idx] = {
            ...store.rooms[idx],
            name: args.update.name,
            slug: args.update.slug,
            description: args.update.description,
            capacity: args.update.capacity,
            pricePerNight:
              args.update.pricePerNight as unknown as Room["pricePerNight"],
            status: args.update.status,
            updatedAt: new Date(),
          };
          return { ...store.rooms[idx] };
        }
        return { ...createRoomRecord(args.create) };
      },
    },

    roomImage: {
      async findMany(args?: {
        where?: Record<string, unknown>;
        orderBy?:
          | Record<string, "asc" | "desc">
          | Array<Record<string, "asc" | "desc">>;
      }) {
        const filtered = store.roomImages.filter((img) =>
          matchRecord(img as unknown as Record<string, unknown>, args?.where)
        );
        return sortRows(
          filtered as unknown as Array<Record<string, unknown>>,
          args?.orderBy
        );
      },

      async findUnique(args: { where: { id: number } }) {
        const found = store.roomImages.find((img) => img.id === args.where.id);
        return found ? { ...found } : null;
      },

      async update(args: {
        where: { id: number };
        data: Partial<RoomImage>;
      }) {
        const idx = store.roomImages.findIndex((img) => img.id === args.where.id);
        if (idx === -1) throw new Error("RoomImage not found");
        store.roomImages[idx] = { ...store.roomImages[idx], ...args.data };
        return { ...store.roomImages[idx] };
      },

      async updateMany(args: {
        where?: Record<string, unknown>;
        data: Partial<RoomImage>;
      }) {
        let count = 0;
        for (let i = 0; i < store.roomImages.length; i++) {
          if (
            matchRecord(
              store.roomImages[i] as unknown as Record<string, unknown>,
              args.where
            )
          ) {
            store.roomImages[i] = { ...store.roomImages[i], ...args.data };
            count++;
          }
        }
        return { count };
      },

      async delete(args: { where: { id: number } }) {
        const idx = store.roomImages.findIndex((img) => img.id === args.where.id);
        if (idx === -1) throw new Error("RoomImage not found");
        const [removed] = store.roomImages.splice(idx, 1);
        return { ...removed };
      },

      async deleteMany(args: { where: { roomId: number } }) {
        let count = 0;
        for (let i = store.roomImages.length - 1; i >= 0; i--) {
          if (store.roomImages[i].roomId === args.where.roomId) {
            store.roomImages.splice(i, 1);
            count++;
          }
        }
        return { count };
      },

      async create(args: {
        data: {
          roomId: number;
          imageUrl: string;
          storagePath: string | null;
          isPrimary: boolean;
          sortOrder: number;
          version?: number;
          fileSize?: number;
        };
      }) {
        const created: RoomImage = {
          id: seq.roomImage++,
          roomId: args.data.roomId,
          imageUrl: args.data.imageUrl,
          storagePath: args.data.storagePath,
          isPrimary: args.data.isPrimary,
          sortOrder: args.data.sortOrder,
          version: args.data.version ?? 1,
          fileSize: args.data.fileSize ?? 0,
          createdAt: new Date(),
        };
        store.roomImages.push(created);
        return { ...created };
      },
    },

    roomFacility: {
      async findMany(args?: { where?: Record<string, unknown> }) {
        return store.roomFacilities
          .filter((rf) =>
            matchRecord(rf as unknown as Record<string, unknown>, args?.where)
          )
          .map((rf) => ({ ...rf }));
      },

      async deleteMany(args: { where: { roomId: number } }) {
        let count = 0;
        for (let i = store.roomFacilities.length - 1; i >= 0; i--) {
          if (store.roomFacilities[i].roomId === args.where.roomId) {
            store.roomFacilities.splice(i, 1);
            count++;
          }
        }
        return { count };
      },

      async create(args: { data: { roomId: number; facilityId: number } }) {
        const created: RoomFacility = {
          id: seq.roomFacility++,
          roomId: args.data.roomId,
          facilityId: args.data.facilityId,
        };
        store.roomFacilities.push(created);
        return { ...created };
      },
    },

    hostelSetting: {
      async findMany() {
        return store.hostelSettings.map((s) => ({ ...s }));
      },

      async findUnique(args: { where: { id: number } }) {
        const found = store.hostelSettings.find((s) => s.id === args.where.id);
        return found ? { ...found } : null;
      },

      async upsert(args: {
        where: { id: number };
        update: {
          hostelName: string;
          address: string;
          phone: string;
          email: string;
          description: string | null;
          checkinTime: string;
          checkoutTime: string;
          policies: string | null;
        };
        create: {
          id: number;
          hostelName: string;
          address: string;
          phone: string;
          email: string;
          description: string | null;
          checkinTime: string;
          checkoutTime: string;
          policies: string | null;
        };
      }) {
        const idx = store.hostelSettings.findIndex(
          (s) => s.id === args.where.id
        );
        if (idx !== -1) {
          store.hostelSettings[idx] = {
            ...store.hostelSettings[idx],
            ...args.update,
            updatedAt: new Date(),
          };
          return { ...store.hostelSettings[idx] };
        }
        const created: HostelSetting = {
          ...args.create,
          updatedAt: new Date(),
        };
        store.hostelSettings.push(created);
        return { ...created };
      },
    },

    hostelFaq: {
      async findUnique(args: { where: { id: number } }) {
        const found = store.hostelFaqs.find((f) => f.id === args.where.id);
        return found ? { ...found } : null;
      },

      async findFirst(args: { where: Record<string, unknown> }) {
        const found = store.hostelFaqs.find((faq) =>
          matchRecord(faq as unknown as Record<string, unknown>, args.where)
        );
        return found ? { ...found } : null;
      },

      async findMany(args?: {
        where?: Record<string, unknown>;
        orderBy?:
          | Record<string, "asc" | "desc">
          | Array<Record<string, "asc" | "desc">>;
      }) {
        const filtered = store.hostelFaqs.filter((faq) =>
          matchRecord(faq as unknown as Record<string, unknown>, args?.where)
        );
        return sortRows(
          filtered as unknown as Array<Record<string, unknown>>,
          args?.orderBy
        );
      },

      async delete(args: { where: { id: number } }) {
        const idx = store.hostelFaqs.findIndex((f) => f.id === args.where.id);
        if (idx === -1) throw new Error("HostelFaq not found");
        const [removed] = store.hostelFaqs.splice(idx, 1);
        return { ...removed };
      },

      async update(args: { where: { id: number }; data: Partial<HostelFaq> }) {
        const idx = store.hostelFaqs.findIndex((f) => f.id === args.where.id);
        if (idx === -1) throw new Error("HostelFaq not found");
        store.hostelFaqs[idx] = {
          ...store.hostelFaqs[idx],
          ...args.data,
          updatedAt: new Date(),
        };
        return { ...store.hostelFaqs[idx] };
      },

      async create(args: {
        data: {
          category: string;
          question: string;
          answer: string;
          isActive: boolean;
          sortOrder: number;
        };
      }) {
        const now = new Date();
        const created: HostelFaq = {
          id: seq.hostelFaq++,
          ...args.data,
          createdAt: now,
          updatedAt: now,
        };
        store.hostelFaqs.push(created);
        return { ...created };
      },
    },

    reservation: {
      async count(args?: { where?: Record<string, unknown> }) {
        return store.reservations.filter((resv) =>
          matchRecord(resv as unknown as Record<string, unknown>, args?.where)
        ).length;
      },

      async findMany(args?: {
        where?: Record<string, unknown>;
        include?: Record<string, unknown>;
        select?: Record<string, boolean>;
        orderBy?: Record<string, "asc" | "desc">;
      }) {
        const filtered = store.reservations.filter((resv) =>
          matchRecord(resv as unknown as Record<string, unknown>, args?.where)
        );
        const sorted = sortRows(
          filtered as unknown as Array<Record<string, unknown>>,
          args?.orderBy
        ) as unknown as Reservation[];
        return sorted.map((row) =>
          hydrateReservation(row, args?.include, args?.select)
        );
      },

      async findFirst(args?: {
        where?: Record<string, unknown>;
        include?: Record<string, unknown>;
        select?: Record<string, boolean>;
      }) {
        const found = store.reservations.find((resv) =>
          matchRecord(resv as unknown as Record<string, unknown>, args?.where)
        );
        return found
          ? hydrateReservation(found, args?.include, args?.select)
          : null;
      },

      async findUnique(args: {
        where: { id?: number; bookingCode?: string };
        include?: Record<string, unknown>;
        select?: Record<string, boolean>;
      }) {
        const found = store.reservations.find((r) => {
          if (args.where.id !== undefined) return r.id === args.where.id;
          if (args.where.bookingCode !== undefined)
            return r.bookingCode === args.where.bookingCode;
          return false;
        });
        return found
          ? hydrateReservation(found, args.include, args.select)
          : null;
      },

      async create(args: { data: ReservationCreateData }) {
        return { ...createReservationRecord(args.data) };
      },

      async update(args: {
        where: { id?: number; bookingCode?: string };
        data: Partial<Reservation>;
      }) {
        const idx = store.reservations.findIndex((r) => {
          if (args.where.id !== undefined) return r.id === args.where.id;
          if (args.where.bookingCode !== undefined)
            return r.bookingCode === args.where.bookingCode;
          return false;
        });
        if (idx === -1) throw new Error("Reservation not found");
        store.reservations[idx] = {
          ...store.reservations[idx],
          ...args.data,
          updatedAt: new Date(),
        };
        return { ...store.reservations[idx] };
      },

      async updateMany(args: {
        where?: Record<string, unknown>;
        data: Partial<Reservation>;
      }) {
        let count = 0;
        for (let i = 0; i < store.reservations.length; i++) {
          if (
            matchRecord(
              store.reservations[i] as unknown as Record<string, unknown>,
              args.where
            )
          ) {
            store.reservations[i] = {
              ...store.reservations[i],
              ...args.data,
              updatedAt: new Date(),
            };
            count++;
          }
        }
        return { count };
      },

      async upsert(args: {
        where: { bookingCode: string };
        update: Omit<ReservationCreateData, "bookingCode">;
        create: ReservationCreateData;
      }) {
        const idx = store.reservations.findIndex(
          (r) => r.bookingCode === args.where.bookingCode
        );
        if (idx !== -1) {
          store.reservations[idx] = {
            ...store.reservations[idx],
            userId: args.update.userId,
            roomId: args.update.roomId,
            checkIn: args.update.checkIn,
            checkOut: args.update.checkOut,
            guestCount: args.update.guestCount,
            totalNights: args.update.totalNights,
            roomPrice:
              args.update.roomPrice as unknown as Reservation["roomPrice"],
            totalPrice:
              args.update.totalPrice as unknown as Reservation["totalPrice"],
            status: args.update.status,
            identityNumber: args.update.identityNumber ?? null,
            notes: args.update.notes,
            expiresAt: args.update.expiresAt,
            checkedInAt: args.update.checkedInAt ?? null,
            checkedOutAt: args.update.checkedOutAt ?? null,
            updatedAt: new Date(),
          };
          return { ...store.reservations[idx] };
        }
        return { ...createReservationRecord(args.create) };
      },
    },

    payment: {
      async findMany(args?: {
        where?: Record<string, unknown>;
        orderBy?:
          | Record<string, "asc" | "desc">
          | Array<Record<string, "asc" | "desc">>;
      }) {
        const filtered = store.payments.filter((p) =>
          matchRecord(p as unknown as Record<string, unknown>, args?.where)
        );
        return sortRows(
          filtered as unknown as Array<Record<string, unknown>>,
          args?.orderBy
        );
      },

      async findUnique(args: {
        where: { id?: number; orderId?: string };
        include?: { reservation?: boolean | { select?: Record<string, boolean> } };
      }) {
        const found = store.payments.find((p) => {
          if (args.where.id !== undefined) return p.id === args.where.id;
          if (args.where.orderId !== undefined)
            return p.orderId === args.where.orderId;
          return false;
        });
        if (!found) return null;
        const result: Record<string, unknown> = { ...found };
        if (args.include?.reservation) {
          const resv = store.reservations.find(
            (r) => r.id === found.reservationId
          );
          if (resv) {
            const sel =
              typeof args.include.reservation === "object"
                ? args.include.reservation.select
                : undefined;
            result.reservation = applySelect(
              resv as unknown as Record<string, unknown>,
              sel
            );
          } else {
            result.reservation = null;
          }
        }
        return result;
      },

      async create(args: {
        data: {
          reservationId: number;
          provider?: string;
          orderId: string;
          transactionId?: string | null;
          amount: number;
          paymentMethod?: string | null;
          status?: Payment["status"];
          snapToken?: string | null;
          paymentUrl?: string | null;
          rawPayload?: unknown;
          expiredAt?: Date | null;
          paidAt?: Date | null;
        };
      }) {
        const now = new Date();
        const created = {
          id: seq.payment++,
          reservationId: args.data.reservationId,
          provider: args.data.provider ?? "midtrans",
          orderId: args.data.orderId,
          transactionId: args.data.transactionId ?? null,
          amount: args.data.amount as unknown as Payment["amount"],
          paymentMethod: args.data.paymentMethod ?? null,
          status: args.data.status ?? "pending",
          snapToken: args.data.snapToken ?? null,
          paymentUrl: args.data.paymentUrl ?? null,
          rawPayload: (args.data.rawPayload ?? null) as Payment["rawPayload"],
          expiredAt: args.data.expiredAt ?? null,
          paidAt: args.data.paidAt ?? null,
          createdAt: now,
          updatedAt: now,
        } satisfies Payment;
        store.payments.push(created);
        return { ...created };
      },

      async update(args: {
        where: { id?: number; orderId?: string };
        data: Partial<Payment>;
      }) {
        const idx = store.payments.findIndex((p) => {
          if (args.where.id !== undefined) return p.id === args.where.id;
          if (args.where.orderId !== undefined)
            return p.orderId === args.where.orderId;
          return false;
        });
        if (idx === -1) throw new Error("Payment not found");
        store.payments[idx] = {
          ...store.payments[idx],
          ...args.data,
          updatedAt: new Date(),
        };
        return { ...store.payments[idx] };
      },

      async updateMany(args: {
        where?: Record<string, unknown>;
        data: Partial<Payment>;
      }) {
        let count = 0;
        for (let i = 0; i < store.payments.length; i++) {
          if (
            matchRecord(
              store.payments[i] as unknown as Record<string, unknown>,
              args.where
            )
          ) {
            store.payments[i] = {
              ...store.payments[i],
              ...args.data,
              updatedAt: new Date(),
            };
            count++;
          }
        }
        return { count };
      },

      async upsert(args: {
        where: { orderId: string };
        update: {
          reservationId: number;
          provider: string;
          transactionId: string | null;
          amount: number;
          paymentMethod: string | null;
          status: Payment["status"];
          snapToken: string | null;
          paymentUrl: string | null;
          expiredAt: Date | null;
          paidAt: Date | null;
        };
        create: {
          reservationId: number;
          provider: string;
          orderId: string;
          transactionId: string | null;
          amount: number;
          paymentMethod: string | null;
          status: Payment["status"];
          snapToken: string | null;
          paymentUrl: string | null;
          expiredAt: Date | null;
          paidAt: Date | null;
        };
      }) {
        const idx = store.payments.findIndex(
          (p) => p.orderId === args.where.orderId
        );
        if (idx !== -1) {
          store.payments[idx] = {
            ...store.payments[idx],
            reservationId: args.update.reservationId,
            provider: args.update.provider,
            transactionId: args.update.transactionId,
            amount: args.update.amount as unknown as Payment["amount"],
            paymentMethod: args.update.paymentMethod,
            status: args.update.status,
            snapToken: args.update.snapToken,
            paymentUrl: args.update.paymentUrl,
            expiredAt: args.update.expiredAt,
            paidAt: args.update.paidAt,
            updatedAt: new Date(),
          };
          return { ...store.payments[idx] };
        }
        const now = new Date();
        const created = {
          id: seq.payment++,
          reservationId: args.create.reservationId,
          provider: args.create.provider,
          orderId: args.create.orderId,
          transactionId: args.create.transactionId,
          amount: args.create.amount as unknown as Payment["amount"],
          paymentMethod: args.create.paymentMethod,
          status: args.create.status,
          snapToken: args.create.snapToken,
          paymentUrl: args.create.paymentUrl,
          rawPayload: null,
          expiredAt: args.create.expiredAt,
          paidAt: args.create.paidAt,
          createdAt: now,
          updatedAt: now,
        } satisfies Payment;
        store.payments.push(created);
        return { ...created };
      },
    },

    chatSession: {
      async findUnique(args: { where: { id?: number; guestToken?: string } }) {
        const found = store.chatSessions.find((s) => {
          if (args.where.id !== undefined) return s.id === args.where.id;
          if (args.where.guestToken !== undefined)
            return s.guestToken === args.where.guestToken;
          return false;
        });
        return found ? { ...found } : null;
      },

      async create(args: {
        data: {
          guestToken: string;
          userId?: number | null;
          title?: string | null;
        };
      }) {
        const now = new Date();
        const created: ChatSession = {
          id: seq.chatSession++,
          guestToken: args.data.guestToken,
          userId: args.data.userId ?? null,
          title: args.data.title ?? null,
          createdAt: now,
          updatedAt: now,
        };
        store.chatSessions.push(created);
        return { ...created };
      },

      async update(args: {
        where: { id: number };
        data: Partial<Pick<ChatSession, "userId" | "title">>;
      }) {
        const idx = store.chatSessions.findIndex((s) => s.id === args.where.id);
        if (idx === -1) throw new Error("ChatSession not found");
        store.chatSessions[idx] = {
          ...store.chatSessions[idx],
          ...args.data,
          updatedAt: new Date(),
        };
        return { ...store.chatSessions[idx] };
      },
    },

    chatMessage: {
      async findMany(args?: {
        where?: Record<string, unknown>;
        orderBy?:
          | Record<string, "asc" | "desc">
          | Array<Record<string, "asc" | "desc">>;
      }) {
        const filtered = store.chatMessages.filter((m) =>
          matchRecord(m as unknown as Record<string, unknown>, args?.where)
        );
        return sortRows(
          filtered as unknown as Array<Record<string, unknown>>,
          args?.orderBy
        );
      },

      async create(args: {
        data: {
          sessionId: number;
          sender: ChatMessage["sender"];
          message: string;
          recommendedRoomsJson?: unknown;
        };
      }) {
        const created: ChatMessage = {
          id: seq.chatMessage++,
          sessionId: args.data.sessionId,
          sender: args.data.sender,
          message: args.data.message,
          recommendedRoomsJson: (args.data.recommendedRoomsJson ??
            null) as ChatMessage["recommendedRoomsJson"],
          createdAt: new Date(),
        };
        store.chatMessages.push(created);
        return { ...created };
      },
    },

    passwordResetToken: {
      async findUnique(args: {
        where: { id?: number; tokenHash?: string };
        select?: Record<string, boolean>;
      }) {
        const found = store.passwordResetTokens.find((t) => {
          if (args.where.id !== undefined) return t.id === args.where.id;
          if (args.where.tokenHash !== undefined)
            return t.tokenHash === args.where.tokenHash;
          return false;
        });
        if (!found) return null;
        return applySelect(
          found as unknown as Record<string, unknown>,
          args.select
        );
      },

      async findMany(args?: { where?: Record<string, unknown> }) {
        return store.passwordResetTokens
          .filter((t) =>
            matchRecord(t as unknown as Record<string, unknown>, args?.where)
          )
          .map((t) => ({ ...t }));
      },

      async create(args: {
        data: {
          userId: number;
          tokenHash: string;
          expiresAt: Date;
          usedAt?: Date | null;
        };
      }) {
        const created: PasswordResetToken = {
          id: seq.passwordResetToken++,
          userId: args.data.userId,
          tokenHash: args.data.tokenHash,
          expiresAt: args.data.expiresAt,
          usedAt: args.data.usedAt ?? null,
          createdAt: new Date(),
        };
        store.passwordResetTokens.push(created);
        return { ...created };
      },

      async update(args: {
        where: { id?: number; tokenHash?: string };
        data: Partial<PasswordResetToken>;
      }) {
        const idx = store.passwordResetTokens.findIndex((t) => {
          if (args.where.id !== undefined) return t.id === args.where.id;
          if (args.where.tokenHash !== undefined)
            return t.tokenHash === args.where.tokenHash;
          return false;
        });
        if (idx === -1) throw new Error("PasswordResetToken not found");
        store.passwordResetTokens[idx] = {
          ...store.passwordResetTokens[idx],
          ...args.data,
        };
        return { ...store.passwordResetTokens[idx] };
      },

      async updateMany(args: {
        where?: Record<string, unknown>;
        data: Partial<PasswordResetToken>;
      }) {
        let count = 0;
        for (let i = 0; i < store.passwordResetTokens.length; i++) {
          const row = store.passwordResetTokens[i];
          if (
            matchRecord(row as unknown as Record<string, unknown>, args.where)
          ) {
            store.passwordResetTokens[i] = { ...row, ...args.data };
            count++;
          }
        }
        return { count };
      },
    },

    review: {
      async findUnique(args: {
        where: { id?: number; reservationId?: number };
        select?: Record<string, boolean>;
      }) {
        const found = store.reviews.find((r) => {
          if (args.where.id !== undefined) return r.id === args.where.id;
          if (args.where.reservationId !== undefined)
            return r.reservationId === args.where.reservationId;
          return false;
        });
        if (!found) return null;
        return applySelect(
          found as unknown as Record<string, unknown>,
          args.select
        );
      },

      async findMany(args?: {
        where?: Record<string, unknown>;
        select?: Record<string, boolean>;
        include?: {
          user?: boolean | { select?: Record<string, boolean> };
          room?: boolean | { select?: Record<string, boolean> };
          reservation?: boolean | { select?: Record<string, boolean> };
        };
        orderBy?:
          | Record<string, "asc" | "desc">
          | Array<Record<string, "asc" | "desc">>;
      }) {
        const filtered = store.reviews.filter((r) =>
          matchRecord(r as unknown as Record<string, unknown>, args?.where)
        );
        const sorted = sortRows(
          filtered as unknown as Array<Record<string, unknown>>,
          args?.orderBy
        ) as unknown as Review[];

        return sorted.map((rev) => {
          if (args?.select) {
            return applySelect(
              rev as unknown as Record<string, unknown>,
              args.select
            );
          }
          const result: Record<string, unknown> = { ...rev };
          if (args?.include?.user) {
            const u = store.users.find((x) => x.id === rev.userId) ?? null;
            const sel =
              typeof args.include.user === "object"
                ? args.include.user.select
                : undefined;
            result.user = u
              ? applySelect(u as unknown as Record<string, unknown>, sel)
              : null;
          }
          if (args?.include?.room) {
            const rm = store.rooms.find((x) => x.id === rev.roomId) ?? null;
            const sel =
              typeof args.include.room === "object"
                ? args.include.room.select
                : undefined;
            result.room = rm
              ? applySelect(rm as unknown as Record<string, unknown>, sel)
              : null;
          }
          if (args?.include?.reservation) {
            const rsv =
              store.reservations.find((x) => x.id === rev.reservationId) ??
              null;
            const sel =
              typeof args.include.reservation === "object"
                ? args.include.reservation.select
                : undefined;
            result.reservation = rsv
              ? applySelect(rsv as unknown as Record<string, unknown>, sel)
              : null;
          }
          return result;
        });
      },

      async create(args: {
        data: {
          reservationId: number;
          userId: number;
          roomId: number;
          rating: number;
          comment?: string | null;
          isVisible?: boolean;
        };
      }) {
        const now = new Date();
        const created: Review = {
          id: seq.review++,
          reservationId: args.data.reservationId,
          userId: args.data.userId,
          roomId: args.data.roomId,
          rating: args.data.rating,
          comment: args.data.comment ?? null,
          isVisible: args.data.isVisible ?? true,
          createdAt: now,
          updatedAt: now,
        };
        store.reviews.push(created);
        return { ...created };
      },

      async update(args: {
        where: { id?: number; reservationId?: number };
        data: Partial<Review>;
      }) {
        const idx = store.reviews.findIndex((r) => {
          if (args.where.id !== undefined) return r.id === args.where.id;
          if (args.where.reservationId !== undefined)
            return r.reservationId === args.where.reservationId;
          return false;
        });
        if (idx === -1) throw new Error("Review not found");
        store.reviews[idx] = {
          ...store.reviews[idx],
          ...args.data,
          updatedAt: new Date(),
        };
        return { ...store.reviews[idx] };
      },

      async upsert(args: {
        where: { reservationId: number };
        update: Partial<Review>;
        create: {
          reservationId: number;
          userId: number;
          roomId: number;
          rating: number;
          comment?: string | null;
          isVisible?: boolean;
        };
      }) {
        const idx = store.reviews.findIndex(
          (r) => r.reservationId === args.where.reservationId
        );
        if (idx !== -1) {
          store.reviews[idx] = {
            ...store.reviews[idx],
            ...args.update,
            updatedAt: new Date(),
          };
          return { ...store.reviews[idx] };
        }
        const now = new Date();
        const created: Review = {
          id: seq.review++,
          reservationId: args.create.reservationId,
          userId: args.create.userId,
          roomId: args.create.roomId,
          rating: args.create.rating,
          comment: args.create.comment ?? null,
          isVisible: args.create.isVisible ?? true,
          createdAt: now,
          updatedAt: now,
        };
        store.reviews.push(created);
        return { ...created };
      },

      async delete(args: { where: { id: number } }) {
        const idx = store.reviews.findIndex((r) => r.id === args.where.id);
        if (idx === -1) throw new Error("Review not found");
        const [removed] = store.reviews.splice(idx, 1);
        return { ...removed };
      },
    },

    async $queryRaw(strings: TemplateStringsArray, ...values: unknown[]) {
      const sql = strings.join(" ").toLowerCase();
      if (sql.includes("from rooms") && sql.includes("for update")) {
        const roomId = Number(values[0]);
        const room = store.rooms.find((r) => r.id === roomId);
        return room ? [{ id: room.id, status: room.status }] : [];
      }
      return [];
    },

    async $transaction<T>(
      arg: ((tx: MockPrismaClient) => Promise<T>) | Array<Promise<unknown>>,
      _options?: unknown
    ): Promise<T | unknown[]> {
      if (typeof arg === "function") {
        return arg(client as unknown as MockPrismaClient);
      }
      return Promise.all(arg);
    },

    async $disconnect(): Promise<void> {
      return;
    },

    ...createEnterpriseDelegates(
      store,
      matchRecord as unknown as Parameters<typeof createEnterpriseDelegates>[1],
      sortRows as unknown as Parameters<typeof createEnterpriseDelegates>[2],
      applySelect
    ),
  };

  return client as unknown as MockPrismaClient;
}
