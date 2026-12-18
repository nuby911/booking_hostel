import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { installMockApi } from "./fixtures/mock-api";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
] as const;

const CORE_ROUTES = [
  { path: "/", waitText: "HOSTELIA" },
  { path: "/rooms", waitText: "Standard Single" },
  { path: "/rooms/3", waitText: "Standard Double" },
  { path: "/login", waitText: "Belum punya akun?" },
  { path: "/register", waitText: "Sudah punya akun?" },
] as const;

function attachErrorListeners(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(String(err));
  });

  return { consoleErrors, pageErrors };
}

async function assertNoHorizontalOverflow(page: Page, routeLabel: string) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    overflow.scrollWidth,
    `Horizontal overflow detected on ${routeLabel}: scrollWidth=${overflow.scrollWidth}, innerWidth=${overflow.innerWidth}`
  ).toBeLessThanOrEqual(overflow.innerWidth);
}

async function assertNoComputedGradients(page: Page, routeLabel: string) {
  const gradientViolations = await page.evaluate(() => {
    const violations: string[] = [];
    const all = Array.from(document.querySelectorAll<HTMLElement>("*"));
    for (const el of all) {
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const bg = style.backgroundImage;
      if (bg && bg !== "none" && /gradient\(/i.test(bg)) {
        violations.push(`${el.tagName}.${el.className}: ${bg}`);
      }
    }
    return violations;
  });
  expect(
    gradientViolations,
    `Computed CSS gradient violation on ${routeLabel}`
  ).toEqual([]);
}

test.describe("HOSTELIA E2E & Style Compliance", () => {
  for (const vp of VIEWPORTS) {
    test.describe(`${vp.name} (${vp.width}x${vp.height})`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height } });

      test("renders all 5 core routes with zero console/page errors, zero horizontal overflow, and zero computed gradients", async ({
        page,
      }) => {
        await installMockApi(page);
        const { consoleErrors, pageErrors } = attachErrorListeners(page);

        for (const route of CORE_ROUTES) {
          await page.goto(route.path, { waitUntil: "networkidle" });
          await expect(page.getByText(route.waitText).first()).toBeVisible();
          await assertNoHorizontalOverflow(page, `${vp.name} ${route.path}`);
          await assertNoComputedGradients(page, `${vp.name} ${route.path}`);
        }

        expect(consoleErrors).toEqual([]);
        expect(pageErrors).toEqual([]);
      });
    });
  }

  test("enforces tokens.css variables, all 8 motion.css rules, reduced-motion, zero gradients in compiled CSS, and button colors", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await installMockApi(page);
    await page.goto("/rooms", { waitUntil: "networkidle" });
    await expect(page.getByText("Standard Double")).toBeVisible();

    // 1. tokens.css CSS variables (normalize 3-hex CSS minification like #fff -> #ffffff)
    const tokens = await page.evaluate(() => {
      const normalizeHex = (val: string) => {
        const v = val.trim().toLowerCase();
        return /^#[0-9a-f]{3}$/.test(v)
          ? `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`
          : v;
      };
      const styles = getComputedStyle(document.documentElement);
      return {
        bg: normalizeHex(styles.getPropertyValue("--color-bg")),
        textPrimary: normalizeHex(
          styles.getPropertyValue("--color-text-primary")
        ),
        action: normalizeHex(styles.getPropertyValue("--color-action")),
      };
    });
    expect(tokens).toEqual({
      bg: "#ffffff",
      textPrimary: "#0a0a0a",
      action: "#2563eb",
    });

    // 2. All 8 motion.css classes + @media (prefers-reduced-motion: reduce) in loaded stylesheets
    const cssInspection = await page.evaluate(() => {
      const selectors: string[] = [];
      const mediaTexts: string[] = [];

      const walkRules = (rules: CSSRuleList) => {
        for (const rule of Array.from(rules)) {
          if (rule instanceof CSSStyleRule) {
            selectors.push(rule.selectorText);
          } else if (rule instanceof CSSMediaRule) {
            mediaTexts.push(rule.conditionText || rule.media.mediaText);
            walkRules(rule.cssRules);
          }
        }
      };

      for (const sheet of Array.from(document.styleSheets)) {
        try {
          if (sheet.cssRules) {
            walkRules(sheet.cssRules);
          }
        } catch {
          // ignore cross-origin stylesheets if any
        }
      }

      return {
        joinedSelectors: selectors.join("\n"),
        joinedMedia: mediaTexts.join("\n"),
      };
    });

    const requiredMotionSelectors = [
      ".hero-slide",
      ".room-card",
      ".btn-tactile",
      ".gallery-main-img",
      ".tab-indicator",
      ".ai-drawer-enter",
      ".skeleton-flat",
      ".reveal-once",
    ];

    for (const selector of requiredMotionSelectors) {
      expect(
        cssInspection.joinedSelectors,
        `Missing motion.css selector ${selector}`
      ).toContain(selector);
    }
    expect(cssInspection.joinedMedia).toContain("prefers-reduced-motion: reduce");

    // 3. Zero gradients in compiled CSS bundles under client/dist/assets/*.css
    const distAssetsDir = path.resolve(__dirname, "../dist/assets");
    expect(fs.existsSync(distAssetsDir)).toBe(true);
    const cssFiles = fs
      .readdirSync(distAssetsDir)
      .filter((f) => f.endsWith(".css"));
    expect(cssFiles.length).toBeGreaterThan(0);

    for (const cssFile of cssFiles) {
      const content = fs.readFileSync(
        path.join(distAssetsDir, cssFile),
        "utf-8"
      );
      expect(content).not.toMatch(/linear-gradient\s*\(/i);
      expect(content).not.toMatch(/radial-gradient\s*\(/i);
      expect(content).not.toMatch(/conic-gradient\s*\(/i);
    }

    // 4. Primary solid & secondary outline button computed colors
    const primaryButton = page.locator("a:has-text('Pesan')").first();
    const primaryColors = await primaryButton.evaluate((el) => {
      const s = getComputedStyle(el);
      return { backgroundColor: s.backgroundColor, color: s.color };
    });
    expect(primaryColors).toEqual({
      backgroundColor: "rgb(37, 99, 235)",
      color: "rgb(255, 255, 255)",
    });

    const outlineDetailButton = page.locator("a:has-text('Detail')").first();
    const outlineDetailColor = await outlineDetailButton.evaluate(
      (el) => getComputedStyle(el).color
    );
    expect(outlineDetailColor).toBe("rgb(37, 99, 235)");

    const outlineNavLogin = page
      .locator("header a:has-text('Masuk')")
      .first();
    const outlineNavLoginColor = await outlineNavLogin.evaluate(
      (el) => getComputedStyle(el).color
    );
    expect(outlineNavLoginColor).toBe("rgb(37, 99, 235)");

    const solidNavRegister = page
      .locator("header a:has-text('Daftar')")
      .first();
    const solidNavRegisterColors = await solidNavRegister.evaluate((el) => {
      const s = getComputedStyle(el);
      return { backgroundColor: s.backgroundColor, color: s.color };
    });
    expect(solidNavRegisterColors).toEqual({
      backgroundColor: "rgb(37, 99, 235)",
      color: "rgb(255, 255, 255)",
    });
  });

  test("Beranda search bar navigates to /rooms with query params", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await installMockApi(page);

    await page.goto("/", { waitUntil: "networkidle" });
    await page.fill("#hero-checkin", "2026-12-10");
    await page.fill("#hero-checkout", "2026-12-12");
    await page.getByRole("button", { name: "Tamu" }).click();
    await page.getByRole("option", { name: "3 Tamu" }).click();
    await expect(page.locator("#hero-guests")).toHaveValue("3");
    await page.getByRole("button", { name: "Tamu" }).click();
    await page.getByRole("option", { name: "2 Tamu" }).click();
    await expect(page.locator("#hero-guests")).toHaveValue("2");
    await page.locator("section[aria-label='Hero'] button[type='submit']").click();

    await expect(page).toHaveURL(/\/rooms\?checkIn=2026-12-10&checkOut=2026-12-12&guests=2/);
    await expect(page.getByText("4 Kamar")).toBeVisible();
  });

  test("Katalog Kamar supports facility chip filter, sort, mini-preview image cycling, and Detail navigation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await installMockApi(page);

    await page.goto("/rooms", { waitUntil: "networkidle" });
    await expect(page.getByText("6 Kamar")).toBeVisible();

    // Mini-preview image cycling on Standard Double card
    const nextPhotoBtn = page.getByRole("button", {
      name: "Foto berikutnya untuk Standard Double",
    });
    const doubleImg = page.locator("img[alt^='Standard Double — Foto']");
    const initialSrc = await doubleImg.getAttribute("src");
    await nextPhotoBtn.click();
    const nextSrc = await doubleImg.getAttribute("src");
    expect(nextSrc).not.toBe(initialSrc);

    // Filter by Balkon facility + sort price_desc
    const desktopForm = page.locator("form.hidden.lg\\:block");
    await desktopForm.getByRole("button", { name: "Balkon" }).click();
    await desktopForm.locator("#filter-sort").selectOption("price_desc");
    await desktopForm.getByRole("button", { name: "Cari" }).click();

    await expect(page).toHaveURL(/facilities=7/);
    await expect(page).toHaveURL(/sort=price_desc/);
    await expect(page.getByText("2 Kamar")).toBeVisible();

    const titles = await page.locator(".room-card h3").allTextContents();
    expect(titles).toEqual(["Family Private", "Deluxe Queen"]);

    // Navigate to Detail
    await page
      .locator(".room-card")
      .first()
      .getByRole("link", { name: "Detail" })
      .click();
    await expect(page).toHaveURL(/\/rooms\/6$/);
    await expect(page.getByRole("heading", { name: "Family Private" })).toBeVisible();
  });

  test("Detail Kamar gallery, lightbox Escape close, BookingBox price breakdown, and Pesan auth flow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const mockState = await installMockApi(page);

    await page.goto("/rooms/3?checkIn=2026-12-10&checkOut=2026-12-12&guests=2", {
      waitUntil: "networkidle",
    });

    await expect(page.getByRole("heading", { name: "Standard Double" })).toBeVisible();

    // Thumbnail click updates main gallery image
    const mainImg = page.locator("img.gallery-main-img").first();
    const initialSrc = await mainImg.getAttribute("src");
    await page.getByRole("button", { name: "Lihat foto 2" }).click();
    await expect(mainImg).not.toHaveAttribute("src", initialSrc!);

    // Main photo click opens Lightbox; Escape closes it
    await page
      .getByRole("button", { name: "Perbesar foto Standard Double" })
      .click();
    const dialog = page.getByRole("dialog", { name: "Galeri Standard Double" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // BookingBox displays nights & tabular-nums price breakdown
    const bookingBox = page.locator("#booking-box");
    await expect(bookingBox.getByText("2 malam × Rp 220.000")).toBeVisible();
    await expect(bookingBox.getByText("Rp 440.000").first()).toBeVisible();

    // Unauthenticated Pesan redirects to /login
    await bookingBox.getByRole("button", { name: "Pesan" }).click();
    await expect(page).toHaveURL(/\/login$/);

    // Log in and return to /rooms/3
    await page.fill("#login-email", "nadia.putri@example.com");
    await page.fill("#login-password", "GuestHostelia123!");
    await page.locator("form button[type='submit']").click();

    await expect(page).toHaveURL(/\/rooms\/3/);
    expect(mockState.currentUser?.email).toBe("nadia.putri@example.com");

    // Authenticated Pesan shows inline notice
    await bookingBox.getByRole("button", { name: "Pesan" }).click();
    await expect(
      bookingBox.getByText("Pemesanan online segera tersedia")
    ).toBeVisible();
  });

  test("Auth journeys: /profile ProtectedRoute guard, /login, /profile update & logout, and /register", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await installMockApi(page);

    // 1. Unauthenticated /profile redirects to /login
    await page.goto("/profile", { waitUntil: "networkidle" });
    await expect(page).toHaveURL(/\/login$/);

    // 2. Login via /login updates navbar and grants access to /profile
    await page.fill("#login-email", "nadia.putri@example.com");
    await page.fill("#login-password", "GuestHostelia123!");
    await page.locator("form button[type='submit']").click();

    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.locator("header").getByText("Nadia Putri")).toBeVisible();

    // 3. Update profile on /profile
    await page.fill("#profile-name", "Nadia Updated");
    await page.fill("#profile-phone", "08999999999");
    await page.getByRole("button", { name: "Simpan" }).click();
    await expect(page.getByText("Profil diperbarui")).toBeVisible();
    await expect(page.locator("header").getByText("Nadia Updated")).toBeVisible();

    // 4. Logout clears session and shows Masuk/Daftar again
    await page.locator("form").getByRole("button", { name: "Keluar" }).click();
    await expect(page).toHaveURL(/\/(login)?$/);
    await expect(page.locator("header").getByRole("link", { name: "Masuk" })).toBeVisible();
    await expect(page.locator("header").getByRole("link", { name: "Daftar" })).toBeVisible();
    const storedTokenAfterLogout = await page.evaluate(() =>
      window.localStorage.getItem("hostelia_token")
    );
    expect(storedTokenAfterLogout).toBeNull();

    // 5. Register via /register creates session and updates navbar
    await page.goto("/register", { waitUntil: "networkidle" });
    await page.fill("#register-name", "Budi Santoso");
    await page.fill("#register-email", "budi@example.com");
    await page.fill("#register-phone", "08123450000");
    await page.fill("#register-password", "Password123!");
    await page.locator("form button[type='submit']").click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("header").getByText("Budi Santoso")).toBeVisible();
  });

  test("Detail Kamar visual availability calendar marks booked dates and syncs BookingBox", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await installMockApi(page);

    await page.goto(
      "/rooms/3?checkIn=2026-12-10&checkOut=2026-12-12&guests=2",
      { waitUntil: "networkidle" }
    );

    const calendar = page.locator("section[aria-label='Ketersediaan']");
    await expect(calendar.getByRole("heading", { name: "Ketersediaan" })).toBeVisible();
    await expect(calendar.getByText("Desember 2026")).toBeVisible();

    await expect(calendar.locator("button[data-date='2026-12-15']")).toBeDisabled();
    await expect(calendar.locator("button[data-date='2026-12-16']")).toBeDisabled();

    await calendar.locator("button[data-date='2026-12-20']").click();
    await calendar.locator("button[data-date='2026-12-23']").click();

    await expect(page.locator("#booking-checkin")).toHaveValue("2026-12-20");
    await expect(page.locator("#booking-checkout")).toHaveValue("2026-12-23");
  });

  test("Forgot password and reset password flow works end-to-end", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await installMockApi(page);

    await page.goto("/login", { waitUntil: "networkidle" });
    await page.getByRole("link", { name: "Lupa password?" }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);

    await page.fill("#forgot-email", "nadia.putri@example.com");
    await page.getByRole("button", { name: "Kirim Tautan" }).click();
    await expect(
      page.getByText("Jika email terdaftar, tautan reset password telah dikirim.")
    ).toBeVisible();

    await page.goto("/reset-password?token=valid-mock-token-123456", {
      waitUntil: "networkidle",
    });
    await page.fill("#reset-password", "PasswordBaru123!");
    await page.fill("#reset-confirm-password", "PasswordBaru123!");
    await page.getByRole("button", { name: "Simpan Password" }).click();

    await expect(
      page.getByText("Password berhasil diperbarui.")
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Masuk" }).first()
    ).toBeVisible();
  });

  test("Detail Kamar renders verified guest reviews section", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await installMockApi(page);

    await page.goto("/rooms/3", { waitUntil: "networkidle" });

    const reviewsSection = page.locator("section[aria-label='Ulasan']");
    await expect(
      reviewsSection.getByRole("heading", { name: "Ulasan" })
    ).toBeVisible();
    await expect(reviewsSection.getByText("5.0")).toBeVisible();
    await expect(reviewsSection.getByText("Dimas Pratama")).toBeVisible();
    await expect(
      reviewsSection.getByText(
        "Check-in mudah, kasur nyaman, kamar mandi dalam bersih."
      )
    ).toBeVisible();
  });
});
