import bcrypt from "bcryptjs";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { runSeed } from "../prisma/seed-data";
import { createApp } from "../src/app";
import { parseUtcDate } from "../src/utils/date";
import { createMockPrisma, type MockPrismaClient } from "./helpers/mock-prisma";

const fastHash = (plain: string) => bcrypt.hash(plain, 4);

describe("Public Health, Facilities, Hostel Info & Rooms API", () => {
  let mockPrisma: MockPrismaClient;
  let app: ReturnType<typeof createApp>;
  let maintenanceRoomId: number;
  let room201Id: number;
  let guestUserId: number;

  beforeEach(async () => {
    mockPrisma = createMockPrisma();
    await runSeed(mockPrisma, fastHash, new Date("2026-12-04T12:00:00.000Z"));

    // Add a 7th maintenance room fixture
    const maintenanceRoom = await mockPrisma.room.create({
      data: {
        roomNumber: "999",
        name: "Maintenance Suite",
        slug: "maintenance-suite",
        description: "Sedang dalam perbaikan berkala",
        capacity: 2,
        pricePerNight: 200000 as unknown as number,
        status: "maintenance",
      },
    });
    maintenanceRoomId = maintenanceRoom.id;

    // Add 1 inactive FAQ to verify /api/hostel/info returns only active FAQs
    await mockPrisma.hostelFaq.create({
      data: {
        category: "Internal",
        question: "FAQ Nonaktif",
        answer: "Tidak boleh tampil ke publik",
        isActive: false,
        sortOrder: 99,
      },
    });

    const room201 = mockPrisma.__store.rooms.find(
      (r) => r.roomNumber === "201"
    )!;
    room201Id = room201.id;
    guestUserId = mockPrisma.__store.users.find(
      (u) => u.email === "nadia.putri@example.com"
    )!.id;

    app = createApp(mockPrisma);
  });

  it("GET /api/health returns 200 with ok status", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe("ok");
    expect(typeof res.body.data.timestamp).toBe("string");
  });

  it("GET /api/facilities returns 8 seeded facilities ordered by id asc", async () => {
    const res = await request(app).get("/api/facilities");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(8);
    expect(res.body.data[0]).toEqual({
      id: 1,
      name: "Wi-Fi",
      icon: "wifi",
    });
    const ids = res.body.data.map((f: { id: number }) => f.id);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
  });

  it("GET /api/hostel/info returns HOSTELIA settings and 8 active FAQs ordered by sortOrder asc", async () => {
    const res = await request(app).get("/api/hostel/info");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.settings).toMatchObject({
      id: 1,
      hostelName: "HOSTELIA",
      checkinTime: "14:00",
      checkoutTime: "12:00",
    });
    expect(res.body.data.faqs).toHaveLength(8);
    expect(
      res.body.data.faqs.every((f: { isActive: boolean }) => f.isActive)
    ).toBe(true);
    const sortOrders = res.body.data.faqs.map(
      (f: { sortOrder: number }) => f.sortOrder
    );
    expect(sortOrders).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("returns 404 envelope on unknown /api/unknown-route", async () => {
    const res = await request(app).get("/api/unknown-route");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      message: "Endpoint tidak ditemukan",
    });
  });

  describe("GET /api/rooms", () => {
    it("returns active rooms sorted by roomNumber asc (excluding maintenance room) with numeric pricePerNight, primaryImage, images, facilities, and available: true", async () => {
      const res = await request(app).get("/api/rooms");
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(6);

      const roomNumbers = res.body.data.map(
        (r: { roomNumber: string }) => r.roomNumber
      );
      expect(roomNumbers).toEqual(["101", "102", "201", "202", "301", "302"]);
      expect(roomNumbers).not.toContain("999");

      for (const room of res.body.data) {
        expect(typeof room.pricePerNight).toBe("number");
        expect(typeof room.primaryImage).toBe("string");
        expect(Array.isArray(room.images)).toBe(true);
        expect(room.images.length).toBeGreaterThanOrEqual(2);
        expect(Array.isArray(room.facilities)).toBe(true);
        expect(room.available).toBe(true);
        expect(room.status).toBe("active");
      }
    });

    it("treats empty query params (?facilities=&checkIn=&checkOut=&maxPrice=) as unset and returns 200", async () => {
      const res = await request(app).get(
        "/api/rooms?facilities=&checkIn=&checkOut=&maxPrice=&minPrice=&guests=&sort="
      );
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(6);
    });

    it("filters by guests, minPrice, maxPrice, facilities (AND semantics + duplicate IDs), and sorts correctly", async () => {
      // guests >= 2 -> 201, 202, 301, 302 (4 rooms)
      const guestsRes = await request(app).get("/api/rooms?guests=2");
      expect(guestsRes.status).toBe(200);
      expect(
        guestsRes.body.data.map((r: { roomNumber: string }) => r.roomNumber)
      ).toEqual(["201", "202", "301", "302"]);

      // minPrice=200000 & maxPrice=300000 -> 201 (220k), 202 (260k)
      const priceRes = await request(app).get(
        "/api/rooms?minPrice=200000&maxPrice=300000"
      );
      expect(priceRes.status).toBe(200);
      expect(
        priceRes.body.data.map((r: { roomNumber: string }) => r.roomNumber)
      ).toEqual(["201", "202"]);

      // facilities=4,7 (Smart TV + Balkon) -> only 301 and 302 have both
      const smartTvId = mockPrisma.__store.facilities.find(
        (f) => f.name === "Smart TV"
      )!.id;
      const balkonId = mockPrisma.__store.facilities.find(
        (f) => f.name === "Balkon"
      )!.id;

      const facRes = await request(app).get(
        `/api/rooms?facilities=${smartTvId},${balkonId}`
      );
      expect(facRes.status).toBe(200);
      expect(
        facRes.body.data.map((r: { roomNumber: string }) => r.roomNumber)
      ).toEqual(["301", "302"]);

      // duplicate facilities=1,1 behaves identically to facilities=1
      const dupFacRes = await request(app).get("/api/rooms?facilities=1,1");
      expect(dupFacRes.status).toBe(200);
      expect(dupFacRes.body.data).toHaveLength(6);

      // sort=price_asc
      const ascRes = await request(app).get("/api/rooms?sort=price_asc");
      expect(ascRes.status).toBe(200);
      expect(
        ascRes.body.data.map((r: { pricePerNight: number }) => r.pricePerNight)
      ).toEqual([150000, 175000, 220000, 260000, 320000, 450000]);

      // sort=price_desc
      const descRes = await request(app).get("/api/rooms?sort=price_desc");
      expect(descRes.status).toBe(200);
      expect(
        descRes.body.data.map((r: { pricePerNight: number }) => r.pricePerNight)
      ).toEqual([450000, 320000, 260000, 220000, 175000, 150000]);

      // sort=capacity_desc -> capacity desc, tie-broken by pricePerNight asc
      const capRes = await request(app).get("/api/rooms?sort=capacity_desc");
      expect(capRes.status).toBe(200);
      expect(
        capRes.body.data.map((r: { roomNumber: string }) => r.roomNumber)
      ).toEqual(["302", "201", "202", "301", "101", "102"]);
    });

    it("enforces date overlap rules and blocking reservation statuses", async () => {
      // Room 201 confirmed 2026-06-10..2026-06-12
      await mockPrisma.reservation.create({
        data: {
          bookingCode: "HST-TEST-CONFIRMED",
          userId: guestUserId,
          roomId: room201Id,
          checkIn: parseUtcDate("2026-06-10"),
          checkOut: parseUtcDate("2026-06-12"),
          guestCount: 2,
          totalNights: 2,
          roomPrice: 220000 as unknown as number,
          totalPrice: 440000 as unknown as number,
          status: "confirmed",
          identityNumber: null,
          notes: null,
          expiresAt: new Date("2026-06-09T00:00:00.000Z"),
          checkedInAt: null,
          checkedOutAt: null,
        },
      });

      const findRoom201 = (rows: Array<{ id: number; available: boolean }>) =>
        rows.find((r) => r.id === room201Id)!;

      // Overlapping tail: 2026-06-11..2026-06-13 -> false
      const overlap1 = await request(app).get(
        "/api/rooms?checkIn=2026-06-11&checkOut=2026-06-13"
      );
      expect(overlap1.status).toBe(200);
      expect(findRoom201(overlap1.body.data).available).toBe(false);

      // Overlapping head: 2026-06-09..2026-06-11 -> false
      const overlap2 = await request(app).get(
        "/api/rooms?checkIn=2026-06-09&checkOut=2026-06-11"
      );
      expect(overlap2.status).toBe(200);
      expect(findRoom201(overlap2.body.data).available).toBe(false);

      // Same-day turnover after: 2026-06-12..2026-06-14 -> true
      const turnoverAfter = await request(app).get(
        "/api/rooms?checkIn=2026-06-12&checkOut=2026-06-14"
      );
      expect(turnoverAfter.status).toBe(200);
      expect(findRoom201(turnoverAfter.body.data).available).toBe(true);

      // Same-day turnover before: 2026-06-08..2026-06-10 -> true
      const turnoverBefore = await request(app).get(
        "/api/rooms?checkIn=2026-06-08&checkOut=2026-06-10"
      );
      expect(turnoverBefore.status).toBe(200);
      expect(findRoom201(turnoverBefore.body.data).available).toBe(true);

      // checked_in blocks (2026-07-01..2026-07-03)
      await mockPrisma.reservation.create({
        data: {
          bookingCode: "HST-TEST-CHECKEDIN",
          userId: guestUserId,
          roomId: room201Id,
          checkIn: parseUtcDate("2026-07-01"),
          checkOut: parseUtcDate("2026-07-03"),
          guestCount: 2,
          totalNights: 2,
          roomPrice: 220000 as unknown as number,
          totalPrice: 440000 as unknown as number,
          status: "checked_in",
          identityNumber: "3273010101010001",
          notes: null,
          expiresAt: new Date("2026-06-30T00:00:00.000Z"),
          checkedInAt: new Date("2026-07-01T14:00:00.000Z"),
          checkedOutAt: null,
        },
      });
      const checkedInRes = await request(app).get(
        "/api/rooms?checkIn=2026-07-01&checkOut=2026-07-02"
      );
      expect(findRoom201(checkedInRes.body.data).available).toBe(false);

      // active pending_payment (expiresAt > now) blocks (2026-08-01..2026-08-03)
      await mockPrisma.reservation.create({
        data: {
          bookingCode: "HST-TEST-PENDING-ACTIVE",
          userId: guestUserId,
          roomId: room201Id,
          checkIn: parseUtcDate("2026-08-01"),
          checkOut: parseUtcDate("2026-08-03"),
          guestCount: 2,
          totalNights: 2,
          roomPrice: 220000 as unknown as number,
          totalPrice: 440000 as unknown as number,
          status: "pending_payment",
          identityNumber: null,
          notes: null,
          expiresAt: new Date(Date.now() + 20 * 60 * 1000),
          checkedInAt: null,
          checkedOutAt: null,
        },
      });
      const activePendingRes = await request(app).get(
        "/api/rooms?checkIn=2026-08-01&checkOut=2026-08-02"
      );
      expect(findRoom201(activePendingRes.body.data).available).toBe(false);

      // expired pending_payment (expiresAt < now) does NOT block (2026-09-01..2026-09-03)
      await mockPrisma.reservation.create({
        data: {
          bookingCode: "HST-TEST-PENDING-EXPIRED",
          userId: guestUserId,
          roomId: room201Id,
          checkIn: parseUtcDate("2026-09-01"),
          checkOut: parseUtcDate("2026-09-03"),
          guestCount: 2,
          totalNights: 2,
          roomPrice: 220000 as unknown as number,
          totalPrice: 440000 as unknown as number,
          status: "pending_payment",
          identityNumber: null,
          notes: null,
          expiresAt: new Date(Date.now() - 10 * 60 * 1000),
          checkedInAt: null,
          checkedOutAt: null,
        },
      });
      const expiredPendingRes = await request(app).get(
        "/api/rooms?checkIn=2026-09-01&checkOut=2026-09-02"
      );
      expect(findRoom201(expiredPendingRes.body.data).available).toBe(true);

      // cancelled does NOT block (2026-10-01..2026-10-03)
      await mockPrisma.reservation.create({
        data: {
          bookingCode: "HST-TEST-CANCELLED",
          userId: guestUserId,
          roomId: room201Id,
          checkIn: parseUtcDate("2026-10-01"),
          checkOut: parseUtcDate("2026-10-03"),
          guestCount: 2,
          totalNights: 2,
          roomPrice: 220000 as unknown as number,
          totalPrice: 440000 as unknown as number,
          status: "cancelled",
          identityNumber: null,
          notes: null,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
          checkedInAt: null,
          checkedOutAt: null,
        },
      });
      const cancelledRes = await request(app).get(
        "/api/rooms?checkIn=2026-10-01&checkOut=2026-10-02"
      );
      expect(findRoom201(cancelledRes.body.data).available).toBe(true);
    });

    it("returns 400 on invalid query combinations", async () => {
      const onlyCheckIn = await request(app).get(
        "/api/rooms?checkIn=2026-06-10"
      );
      expect(onlyCheckIn.status).toBe(400);
      expect(onlyCheckIn.body.success).toBe(false);

      const checkOutBefore = await request(app).get(
        "/api/rooms?checkIn=2026-06-12&checkOut=2026-06-10"
      );
      expect(checkOutBefore.status).toBe(400);

      const sameDayStay = await request(app).get(
        "/api/rooms?checkIn=2026-06-10&checkOut=2026-06-10"
      );
      expect(sameDayStay.status).toBe(400);

      const invalidCalendar = await request(app).get(
        "/api/rooms?checkIn=2026-02-30&checkOut=2026-03-02"
      );
      expect(invalidCalendar.status).toBe(400);

      const minGreaterMax = await request(app).get(
        "/api/rooms?minPrice=300000&maxPrice=200000"
      );
      expect(minGreaterMax.status).toBe(400);

      const badFacilities = await request(app).get(
        "/api/rooms?facilities=abc"
      );
      expect(badFacilities.status).toBe(400);
    });
  });

  describe("GET /api/rooms/:id", () => {
    it("returns 200 with full room detail", async () => {
      const res = await request(app).get(`/api/rooms/${room201Id}`);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toMatchObject({
        id: room201Id,
        roomNumber: "201",
        name: "Standard Double",
        slug: "standard-double",
        capacity: 2,
        pricePerNight: 220000,
        status: "active",
      });
      expect(typeof res.body.data.description).toBe("string");
      expect(typeof res.body.data.primaryImage).toBe("string");
      expect(res.body.data.images.length).toBeGreaterThanOrEqual(2);
      expect(res.body.data.facilities.length).toBeGreaterThan(0);
    });

    it("returns 400 on non-integer id and 404 on missing id", async () => {
      const badRes = await request(app).get("/api/rooms/not-a-number");
      expect(badRes.status).toBe(400);
      expect(badRes.body.success).toBe(false);

      const missingRes = await request(app).get("/api/rooms/99999");
      expect(missingRes.status).toBe(404);
      expect(missingRes.body.success).toBe(false);
    });
  });

  describe("GET /api/rooms/:id/availability", () => {
    it("returns 200 with nights/price breakdown and honors overlap + maintenance status", async () => {
      await mockPrisma.reservation.create({
        data: {
          bookingCode: "HST-AVAIL-201",
          userId: guestUserId,
          roomId: room201Id,
          checkIn: parseUtcDate("2026-06-10"),
          checkOut: parseUtcDate("2026-06-12"),
          guestCount: 2,
          totalNights: 2,
          roomPrice: 220000 as unknown as number,
          totalPrice: 440000 as unknown as number,
          status: "confirmed",
          identityNumber: null,
          notes: null,
          expiresAt: new Date("2026-06-09T00:00:00.000Z"),
          checkedInAt: null,
          checkedOutAt: null,
        },
      });

      // Turnover available
      const availRes = await request(app).get(
        `/api/rooms/${room201Id}/availability?checkIn=2026-06-12&checkOut=2026-06-15`
      );
      expect(availRes.status).toBe(200);
      expect(availRes.body).toEqual({
        success: true,
        message: "OK",
        data: {
          available: true,
          totalNights: 3,
          pricePerNight: 220000,
          totalPrice: 660000,
        },
      });

      // Overlap unavailable
      const conflictRes = await request(app).get(
        `/api/rooms/${room201Id}/availability?checkIn=2026-06-11&checkOut=2026-06-13`
      );
      expect(conflictRes.status).toBe(200);
      expect(conflictRes.body.data).toEqual({
        available: false,
        totalNights: 2,
        pricePerNight: 220000,
        totalPrice: 440000,
      });

      // Maintenance room returns available: false
      const maintRes = await request(app).get(
        `/api/rooms/${maintenanceRoomId}/availability?checkIn=2026-06-12&checkOut=2026-06-14`
      );
      expect(maintRes.status).toBe(200);
      expect(maintRes.body.data).toEqual({
        available: false,
        totalNights: 2,
        pricePerNight: 200000,
        totalPrice: 400000,
      });
    });

    it("returns 400 on missing/invalid dates and 404 on missing room", async () => {
      const missingDates = await request(app).get(
        `/api/rooms/${room201Id}/availability`
      );
      expect(missingDates.status).toBe(400);

      const badDate = await request(app).get(
        `/api/rooms/${room201Id}/availability?checkIn=2026-02-30&checkOut=2026-03-02`
      );
      expect(badDate.status).toBe(400);

      const invertedDates = await request(app).get(
        `/api/rooms/${room201Id}/availability?checkIn=2026-06-12&checkOut=2026-06-10`
      );
      expect(invertedDates.status).toBe(400);

      const missingRoom = await request(app).get(
        "/api/rooms/99999/availability?checkIn=2026-06-12&checkOut=2026-06-14"
      );
      expect(missingRoom.status).toBe(404);
    });
  });

  describe("GET /api/rooms/:id/calendar", () => {
    it("returns occupied nights (check-out exclusive) only for blocking reservations", async () => {
      const futureExpiry = new Date(Date.now() + 30 * 60 * 1000);
      const pastExpiry = new Date(Date.now() - 30 * 60 * 1000);

      // Blocking: confirmed (2027-06-05 -> 2027-06-07 => nights 05, 06)
      await mockPrisma.reservation.create({
        data: {
          bookingCode: "HST-CAL-CONF",
          userId: guestUserId,
          roomId: room201Id,
          checkIn: parseUtcDate("2027-06-05"),
          checkOut: parseUtcDate("2027-06-07"),
          guestCount: 2,
          totalNights: 2,
          roomPrice: 220000 as unknown as number,
          totalPrice: 440000 as unknown as number,
          status: "confirmed",
          identityNumber: null,
          notes: null,
          expiresAt: pastExpiry,
          checkedInAt: null,
          checkedOutAt: null,
        },
      });

      // Blocking: checked_in (2027-06-10 -> 2027-06-12 => nights 10, 11)
      await mockPrisma.reservation.create({
        data: {
          bookingCode: "HST-CAL-IN",
          userId: guestUserId,
          roomId: room201Id,
          checkIn: parseUtcDate("2027-06-10"),
          checkOut: parseUtcDate("2027-06-12"),
          guestCount: 2,
          totalNights: 2,
          roomPrice: 220000 as unknown as number,
          totalPrice: 440000 as unknown as number,
          status: "checked_in",
          identityNumber: "3174010101010001",
          notes: null,
          expiresAt: pastExpiry,
          checkedInAt: new Date(),
          checkedOutAt: null,
        },
      });

      // Blocking: active pending_payment (2027-06-15 -> 2027-06-16 => night 15)
      await mockPrisma.reservation.create({
        data: {
          bookingCode: "HST-CAL-PEND-ACTIVE",
          userId: guestUserId,
          roomId: room201Id,
          checkIn: parseUtcDate("2027-06-15"),
          checkOut: parseUtcDate("2027-06-16"),
          guestCount: 1,
          totalNights: 1,
          roomPrice: 220000 as unknown as number,
          totalPrice: 220000 as unknown as number,
          status: "pending_payment",
          identityNumber: null,
          notes: null,
          expiresAt: futureExpiry,
          checkedInAt: null,
          checkedOutAt: null,
        },
      });

      // Non-blocking: expired pending_payment, cancelled, completed
      await mockPrisma.reservation.create({
        data: {
          bookingCode: "HST-CAL-PEND-EXP",
          userId: guestUserId,
          roomId: room201Id,
          checkIn: parseUtcDate("2027-06-18"),
          checkOut: parseUtcDate("2027-06-20"),
          guestCount: 1,
          totalNights: 2,
          roomPrice: 220000 as unknown as number,
          totalPrice: 440000 as unknown as number,
          status: "pending_payment",
          identityNumber: null,
          notes: null,
          expiresAt: pastExpiry,
          checkedInAt: null,
          checkedOutAt: null,
        },
      });

      await mockPrisma.reservation.create({
        data: {
          bookingCode: "HST-CAL-CANCEL",
          userId: guestUserId,
          roomId: room201Id,
          checkIn: parseUtcDate("2027-06-21"),
          checkOut: parseUtcDate("2027-06-23"),
          guestCount: 1,
          totalNights: 2,
          roomPrice: 220000 as unknown as number,
          totalPrice: 440000 as unknown as number,
          status: "cancelled",
          identityNumber: null,
          notes: null,
          expiresAt: pastExpiry,
          checkedInAt: null,
          checkedOutAt: null,
        },
      });

      await mockPrisma.reservation.create({
        data: {
          bookingCode: "HST-CAL-DONE",
          userId: guestUserId,
          roomId: room201Id,
          checkIn: parseUtcDate("2027-06-24"),
          checkOut: parseUtcDate("2027-06-26"),
          guestCount: 1,
          totalNights: 2,
          roomPrice: 220000 as unknown as number,
          totalPrice: 440000 as unknown as number,
          status: "completed",
          identityNumber: null,
          notes: null,
          expiresAt: pastExpiry,
          checkedInAt: null,
          checkedOutAt: null,
        },
      });

      const res = await request(app).get(
        `/api/rooms/${room201Id}/calendar?month=2027-06`
      );
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        message: "OK",
        data: {
          roomId: room201Id,
          roomStatus: "active",
          month: "2027-06",
          bookedDates: [
            "2027-06-05",
            "2027-06-06",
            "2027-06-10",
            "2027-06-11",
            "2027-06-15",
          ],
          bookedRanges: [
            { checkIn: "2027-06-05", checkOut: "2027-06-07" },
            { checkIn: "2027-06-10", checkOut: "2027-06-12" },
            { checkIn: "2027-06-15", checkOut: "2027-06-16" },
          ],
        },
      });
    });

    it("clamps cross-month reservations to dates within the requested month", async () => {
      await mockPrisma.reservation.create({
        data: {
          bookingCode: "HST-CAL-CROSS",
          userId: guestUserId,
          roomId: room201Id,
          checkIn: parseUtcDate("2027-07-30"),
          checkOut: parseUtcDate("2027-08-03"),
          guestCount: 2,
          totalNights: 4,
          roomPrice: 220000 as unknown as number,
          totalPrice: 880000 as unknown as number,
          status: "confirmed",
          identityNumber: null,
          notes: null,
          expiresAt: new Date("2027-07-29T00:00:00.000Z"),
          checkedInAt: null,
          checkedOutAt: null,
        },
      });

      const julRes = await request(app).get(
        `/api/rooms/${room201Id}/calendar?month=2027-07`
      );
      expect(julRes.status).toBe(200);
      expect(julRes.body.data.bookedDates).toEqual(["2027-07-30", "2027-07-31"]);
      expect(julRes.body.data.bookedRanges).toEqual([
        { checkIn: "2027-07-30", checkOut: "2027-08-03" },
      ]);

      const augRes = await request(app).get(
        `/api/rooms/${room201Id}/calendar?month=2027-08`
      );
      expect(augRes.status).toBe(200);
      expect(augRes.body.data.bookedDates).toEqual(["2027-08-01", "2027-08-02"]);
      expect(augRes.body.data.bookedRanges).toEqual([
        { checkIn: "2027-07-30", checkOut: "2027-08-03" },
      ]);
    });

    it("returns 400 for invalid month format and 404 for unknown room", async () => {
      const badMonth1 = await request(app).get(
        `/api/rooms/${room201Id}/calendar?month=2026-13`
      );
      expect(badMonth1.status).toBe(400);

      const badMonth2 = await request(app).get(
        `/api/rooms/${room201Id}/calendar?month=abc`
      );
      expect(badMonth2.status).toBe(400);

      const missingRoom = await request(app).get(
        "/api/rooms/99999/calendar?month=2026-12"
      );
      expect(missingRoom.status).toBe(404);
    });
  });
});
