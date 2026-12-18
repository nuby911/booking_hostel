import bcrypt from "bcryptjs";
import { describe, expect, it } from "vitest";
import {
  SEED_FACILITIES,
  SEED_HOSTEL_FAQS,
  SEED_HOSTEL_SETTING,
  SEED_ROOMS,
  SEED_USERS,
  runSeed,
} from "../prisma/seed-data";
import { createMockPrisma } from "./helpers/mock-prisma";

describe("Seed Data & Idempotency (runSeed)", () => {
  it("seeds exact initial counts, valid bcrypt hashes, relations, and stays idempotent on repeat runs", async () => {
    const mockPrisma = createMockPrisma();
    const fixedNow = new Date("2026-12-04T12:00:00.000Z");

    const firstSummary = await runSeed(mockPrisma, undefined, fixedNow);

    expect(firstSummary).toEqual({
      users: 3,
      facilities: 8,
      rooms: 6,
      faqs: 8,
      reservations: 9,
      reviews: 3,
    });

    // 1. Users: 1 admin + 2 guests, bcrypt hashes match expected seed passwords
    const store = mockPrisma.__store;
    expect(store.users).toHaveLength(3);
    expect(store.users.filter((u) => u.role === "admin")).toHaveLength(1);
    expect(store.users.filter((u) => u.role === "guest")).toHaveLength(2);

    const adminUser = store.users.find((u) => u.email === "admin@hostelia.id");
    expect(adminUser).toBeDefined();
    expect(adminUser?.role).toBe("admin");

    for (const seedUser of SEED_USERS) {
      const dbUser = store.users.find((u) => u.email === seedUser.email);
      expect(dbUser).toBeDefined();
      expect(dbUser!.passwordHash).toMatch(/^\$2[ab]\$/);
      expect(await bcrypt.compare(seedUser.password, dbUser!.passwordHash)).toBe(
        true
      );
    }

    // 2. Facilities: 8 master facilities
    expect(store.facilities).toHaveLength(8);
    expect(store.facilities.map((f) => f.name)).toEqual(
      SEED_FACILITIES.map((f) => f.name)
    );

    // 3. Rooms: 6 active private rooms with 2-3 images (isPrimary on sortOrder: 0) & facility mappings
    expect(store.rooms).toHaveLength(6);
    expect(store.rooms.map((r) => r.roomNumber)).toEqual([
      "101",
      "102",
      "201",
      "202",
      "301",
      "302",
    ]);
    expect(store.rooms.every((r) => r.status === "active")).toBe(true);

    const expectedTotalImages = SEED_ROOMS.reduce(
      (sum, room) => sum + room.images.length,
      0
    );
    const expectedTotalRoomFacilities = SEED_ROOMS.reduce(
      (sum, room) => sum + room.facilityNames.length,
      0
    );

    expect(store.roomImages).toHaveLength(expectedTotalImages);
    expect(store.roomFacilities).toHaveLength(expectedTotalRoomFacilities);

    for (const room of store.rooms) {
      const imgs = store.roomImages.filter((img) => img.roomId === room.id);
      expect(imgs.length).toBeGreaterThanOrEqual(2);
      expect(imgs.length).toBeLessThanOrEqual(3);

      const primaryImgs = imgs.filter((img) => img.isPrimary);
      expect(primaryImgs).toHaveLength(1);
      expect(primaryImgs[0].sortOrder).toBe(0);

      const rfs = store.roomFacilities.filter((rf) => rf.roomId === room.id);
      const seedRoom = SEED_ROOMS.find((r) => r.roomNumber === room.roomNumber)!;
      expect(rfs).toHaveLength(seedRoom.facilityNames.length);
    }

    // 4. HostelSetting id = 1
    expect(store.hostelSettings).toHaveLength(1);
    expect(store.hostelSettings[0]).toMatchObject({
      id: 1,
      hostelName: SEED_HOSTEL_SETTING.hostelName,
      checkinTime: "14:00",
      checkoutTime: "12:00",
    });

    // 5. HostelFaqs: 8 active FAQs
    expect(store.hostelFaqs).toHaveLength(8);
    expect(store.hostelFaqs.every((faq) => faq.isActive)).toBe(true);
    expect(store.hostelFaqs.map((faq) => faq.question)).toEqual(
      SEED_HOSTEL_FAQS.map((faq) => faq.question)
    );

    // 6. Reservations & Payments: 9 each
    expect(store.reservations).toHaveLength(9);
    expect(store.payments).toHaveLength(9);
    for (const payment of store.payments) {
      const matchingResv = store.reservations.find(
        (r) => r.id === payment.reservationId
      );
      expect(matchingResv).toBeDefined();
      expect(Number(payment.amount)).toBe(Number(matchingResv!.totalPrice));
    }

    // Snapshot IDs before second run to verify upsert idempotency
    const userIdsBefore = store.users.map((u) => u.id);
    const roomIdsBefore = store.rooms.map((r) => r.id);
    const facilityIdsBefore = store.facilities.map((f) => f.id);
    const faqIdsBefore = store.hostelFaqs.map((f) => f.id);
    const reservationIdsBefore = store.reservations.map((r) => r.id);
    const paymentIdsBefore = store.payments.map((p) => p.id);
    const reviewIdsBefore = store.reviews.map((r) => r.id);
    expect(store.reviews).toHaveLength(3);

    // Run seed a second time
    const secondSummary = await runSeed(mockPrisma, undefined, fixedNow);
    expect(secondSummary).toEqual(firstSummary);

    // Zero duplicate records on second run
    expect(store.users).toHaveLength(3);
    expect(store.facilities).toHaveLength(8);
    expect(store.rooms).toHaveLength(6);
    expect(store.roomImages).toHaveLength(expectedTotalImages);
    expect(store.roomFacilities).toHaveLength(expectedTotalRoomFacilities);
    expect(store.hostelSettings).toHaveLength(1);
    expect(store.hostelFaqs).toHaveLength(8);
    expect(store.reservations).toHaveLength(9);
    expect(store.payments).toHaveLength(9);
    expect(store.reviews).toHaveLength(3);

    expect(store.users.map((u) => u.id)).toEqual(userIdsBefore);
    expect(store.rooms.map((r) => r.id)).toEqual(roomIdsBefore);
    expect(store.facilities.map((f) => f.id)).toEqual(facilityIdsBefore);
    expect(store.hostelFaqs.map((f) => f.id)).toEqual(faqIdsBefore);
    expect(store.reservations.map((r) => r.id)).toEqual(reservationIdsBefore);
    expect(store.payments.map((p) => p.id)).toEqual(paymentIdsBefore);
    expect(store.reviews.map((r) => r.id)).toEqual(reviewIdsBefore);
  });
});
