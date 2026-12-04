import { expect, test } from "@playwright/test";
import { installMockApi } from "./fixtures/mock-api";

test.describe("HOSTELIA Gate 2 Adversarial & Boundary Probes", () => {
  test("invalid room ID routes (/rooms/abc, /rooms/99999) render clean fallback without crashing", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await installMockApi(page);

    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(String(err)));

    await page.goto("/rooms/abc", { waitUntil: "networkidle" });
    await expect(page.getByText("Kamar tidak ditemukan")).toBeVisible();
    await expect(page.getByRole("button", { name: "Kembali" })).toBeVisible();

    await page.goto("/rooms/99999", { waitUntil: "networkidle" });
    await expect(page.getByText("Kamar tidak ditemukan")).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "Kembali" }).click();
    await expect(page).toHaveURL(/\/rooms$/);

    expect(pageErrors).toEqual([]);
  });

  test("Detail Kamar pre-populates BookingBox and queries availability from query params", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await installMockApi(page);

    const availabilityQueries: string[] = [];
    page.on("request", (req) => {
      const url = new URL(req.url());
      if (url.pathname === "/api/rooms/3/availability") {
        availabilityQueries.push(url.search);
      }
    });

    await page.goto(
      "/rooms/3?checkIn=2026-06-10&checkOut=2026-06-12&guests=2",
      { waitUntil: "networkidle" }
    );

    await expect(page.locator("#booking-checkin")).toHaveValue("2026-06-10");
    await expect(page.locator("#booking-checkout")).toHaveValue("2026-06-12");
    await expect(page.locator("#booking-guests")).toHaveValue("2");

    expect(
      availabilityQueries.some(
        (qs) => qs.includes("checkIn=2026-06-10") && qs.includes("checkOut=2026-06-12")
      )
    ).toBe(true);

    const bookingBox = page.locator("#booking-box");
    await expect(bookingBox.getByText("2 malam × Rp 220.000")).toBeVisible();
    await expect(bookingBox.getByText("Rp 440.000").first()).toBeVisible();
  });

  test("MobileBottomNav does not overlap Footer content when scrolled to bottom at 390x844", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installMockApi(page);

    for (const routePath of ["/", "/rooms", "/rooms/3", "/login", "/register"]) {
      await page.goto(routePath, { waitUntil: "networkidle" });
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight)
      );

      const rects = await page.evaluate(() => {
        const nav = document.querySelector('nav[aria-label="Navigasi bawah"]');
        const footer = document.querySelector("footer");
        const navRect = nav?.getBoundingClientRect();
        const footerRect = footer?.getBoundingClientRect();
        return {
          navTop: navRect ? navRect.top : null,
          footerBottom: footerRect ? footerRect.bottom : null,
        };
      });

      expect(rects.navTop).not.toBeNull();
      expect(rects.footerBottom).not.toBeNull();
      expect(
        rects.footerBottom!,
        `MobileBottomNav overlaps Footer on ${routePath} at 390x844 (footerBottom=${rects.footerBottom}, navTop=${rects.navTop})`
      ).toBeLessThanOrEqual(rects.navTop!);
    }
  });
});
