import type { Page } from "@playwright/test";

export interface MockFacility {
  id: number;
  name: string;
  icon: string;
}

export interface MockRoomImage {
  id: number;
  imageUrl: string;
  isPrimary: boolean;
  sortOrder: number;
}

export interface MockRoom {
  id: number;
  roomNumber: string;
  name: string;
  slug: string;
  description: string;
  capacity: number;
  pricePerNight: number;
  status: "active" | "maintenance";
  primaryImage: string;
  images: MockRoomImage[];
  facilities: MockFacility[];
  available: boolean;
}

export interface MockUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: "guest" | "admin";
  createdAt: string;
}

export const MOCK_FACILITIES: MockFacility[] = [
  { id: 1, name: "Wi-Fi", icon: "wifi" },
  { id: 2, name: "AC", icon: "wind" },
  { id: 3, name: "Kamar Mandi Dalam", icon: "bath" },
  { id: 4, name: "Smart TV", icon: "tv" },
  { id: 5, name: "Meja Kerja", icon: "laptop" },
  { id: 6, name: "Air Hangat", icon: "droplets" },
  { id: 7, name: "Balkon", icon: "sun" },
  { id: 8, name: "Lemari", icon: "archive" },
];

export const MOCK_ROOMS: MockRoom[] = [
  {
    id: 1,
    roomNumber: "101",
    name: "Standard Single",
    slug: "standard-single",
    description:
      "Kamar privat ringkas dan tenang untuk pelancong solo dengan pencahayaan alami dan kamar mandi dalam.",
    capacity: 1,
    pricePerNight: 150000,
    status: "active",
    primaryImage:
      "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=1200&q=80",
    images: [
      {
        id: 1,
        imageUrl:
          "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=1200&q=80",
        isPrimary: true,
        sortOrder: 0,
      },
      {
        id: 2,
        imageUrl:
          "https://images.unsplash.com/photo-1595576508898-0ad5c879a061?auto=format&fit=crop&w=1200&q=80",
        isPrimary: false,
        sortOrder: 1,
      },
    ],
    facilities: [
      MOCK_FACILITIES[0],
      MOCK_FACILITIES[1],
      MOCK_FACILITIES[2],
      MOCK_FACILITIES[7],
    ],
    available: true,
  },
  {
    id: 2,
    roomNumber: "102",
    name: "Compact Solo",
    slug: "compact-solo",
    description:
      "Kamar privat nyaman untuk satu tamu yang membutuhkan meja kerja fokus dan akses internet cepat.",
    capacity: 1,
    pricePerNight: 175000,
    status: "active",
    primaryImage:
      "https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1200&q=80",
    images: [
      {
        id: 3,
        imageUrl:
          "https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1200&q=80",
        isPrimary: true,
        sortOrder: 0,
      },
      {
        id: 4,
        imageUrl:
          "https://images.unsplash.com/photo-1540518614846-7eded433c457?auto=format&fit=crop&w=1200&q=80",
        isPrimary: false,
        sortOrder: 1,
      },
    ],
    facilities: [
      MOCK_FACILITIES[0],
      MOCK_FACILITIES[1],
      MOCK_FACILITIES[2],
      MOCK_FACILITIES[4],
      MOCK_FACILITIES[5],
    ],
    available: true,
  },
  {
    id: 3,
    roomNumber: "201",
    name: "Standard Double",
    slug: "standard-double",
    description:
      "Kamar privat berkapasitas dua orang dengan tempat tidur double yang bersih dan fasilitas lengkap.",
    capacity: 2,
    pricePerNight: 220000,
    status: "active",
    primaryImage:
      "https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1200&q=80",
    images: [
      {
        id: 5,
        imageUrl:
          "https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1200&q=80",
        isPrimary: true,
        sortOrder: 0,
      },
      {
        id: 6,
        imageUrl:
          "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1200&q=80",
        isPrimary: false,
        sortOrder: 1,
      },
      {
        id: 7,
        imageUrl:
          "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1200&q=80",
        isPrimary: false,
        sortOrder: 2,
      },
    ],
    facilities: [
      MOCK_FACILITIES[0],
      MOCK_FACILITIES[1],
      MOCK_FACILITIES[2],
      MOCK_FACILITIES[3],
      MOCK_FACILITIES[5],
      MOCK_FACILITIES[7],
    ],
    available: true,
    averageRating: 5,
    reviewCount: 1,
  },
  {
    id: 4,
    roomNumber: "202",
    name: "Superior Twin",
    slug: "superior-twin",
    description:
      "Kamar privat dengan dua tempat tidur terpisah, ruang gerak lega, serta meja kerja nyaman.",
    capacity: 2,
    pricePerNight: 260000,
    status: "active",
    primaryImage:
      "https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1200&q=80",
    images: [
      {
        id: 8,
        imageUrl:
          "https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1200&q=80",
        isPrimary: true,
        sortOrder: 0,
      },
      {
        id: 9,
        imageUrl:
          "https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1200&q=80",
        isPrimary: false,
        sortOrder: 1,
      },
    ],
    facilities: [
      MOCK_FACILITIES[0],
      MOCK_FACILITIES[1],
      MOCK_FACILITIES[2],
      MOCK_FACILITIES[3],
      MOCK_FACILITIES[4],
      MOCK_FACILITIES[5],
      MOCK_FACILITIES[7],
    ],
    available: true,
    averageRating: 5,
    reviewCount: 1,
  },
  {
    id: 5,
    roomNumber: "301",
    name: "Deluxe Queen",
    slug: "deluxe-queen",
    description:
      "Kamar privat lantai atas dengan tempat tidur queen, balkon pribadi, dan suasana tenang.",
    capacity: 2,
    pricePerNight: 320000,
    status: "active",
    primaryImage:
      "https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1200&q=80",
    images: [
      {
        id: 10,
        imageUrl:
          "https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1200&q=80",
        isPrimary: true,
        sortOrder: 0,
      },
      {
        id: 11,
        imageUrl:
          "https://images.unsplash.com/photo-1591088398332-8a7791972843?auto=format&fit=crop&w=1200&q=80",
        isPrimary: false,
        sortOrder: 1,
      },
    ],
    facilities: MOCK_FACILITIES,
    available: true,
  },
  {
    id: 6,
    roomNumber: "302",
    name: "Family Private",
    slug: "family-private",
    description:
      "Kamar privat luas berkapasitas hingga empat tamu dengan balkon, ruang duduk, dan kamar mandi air hangat.",
    capacity: 4,
    pricePerNight: 450000,
    status: "active",
    primaryImage:
      "https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?auto=format&fit=crop&w=1200&q=80",
    images: [
      {
        id: 12,
        imageUrl:
          "https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?auto=format&fit=crop&w=1200&q=80",
        isPrimary: true,
        sortOrder: 0,
      },
      {
        id: 13,
        imageUrl:
          "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1200&q=80",
        isPrimary: false,
        sortOrder: 1,
      },
    ],
    facilities: MOCK_FACILITIES,
    available: true,
  },
];

// 1x1 neutral PNG so external image URLs never trigger network failures in offline/CI tests
const ONE_BY_ONE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64"
);

function diffNightsUtc(checkIn: string, checkOut: string): number {
  const [y1, m1, d1] = checkIn.split("-").map(Number);
  const [y2, m2, d2] = checkOut.split("-").map(Number);
  return Math.round(
    (Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000
  );
}

export interface MockApiState {
  currentUser: MockUser | null;
  token: string;
}

export async function installMockApi(
  page: Page,
  initialUser: MockUser | null = null
): Promise<MockApiState> {
  const state: MockApiState = {
    currentUser: initialUser,
    token: "mock-jwt-token-hostelia",
  };

  await page.route("https://images.unsplash.com/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: ONE_BY_ONE_PNG,
    });
  });

  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const pathname = url.pathname;
    const method = req.method().toUpperCase();

    if (pathname === "/api/health" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "OK",
          data: { status: "ok", timestamp: "2026-12-04T12:00:00.000Z" },
        }),
      });
    }

    if (pathname === "/api/facilities" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "OK",
          data: MOCK_FACILITIES,
        }),
      });
    }

    if (pathname === "/api/hostel/info" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "OK",
          data: {
            settings: {
              id: 1,
              hostelName: "HOSTELIA",
              address: "Jl. Diponegoro No. 48, Bandung",
              phone: "022-87654321",
              email: "halo@hostelia.id",
              description: "Hostel khusus kamar privat yang bersih dan tenang.",
              checkinTime: "14:00",
              checkoutTime: "12:00",
              policies: "Wajib membawa KTP/SIM/Paspor.",
            },
            faqs: [],
          },
        }),
      });
    }

    if (pathname === "/api/rooms" && method === "GET") {
      let filtered = [...MOCK_ROOMS];
      const guestsParam = url.searchParams.get("guests");
      const minPriceParam = url.searchParams.get("minPrice");
      const maxPriceParam = url.searchParams.get("maxPrice");
      const facilitiesParam = url.searchParams.get("facilities");
      const sortParam = url.searchParams.get("sort");

      if (guestsParam) {
        const g = Number(guestsParam);
        if (Number.isInteger(g) && g >= 1) {
          filtered = filtered.filter((r) => r.capacity >= g);
        }
      }
      if (minPriceParam) {
        const min = Number(minPriceParam);
        if (Number.isFinite(min)) {
          filtered = filtered.filter((r) => r.pricePerNight >= min);
        }
      }
      if (maxPriceParam) {
        const max = Number(maxPriceParam);
        if (Number.isFinite(max)) {
          filtered = filtered.filter((r) => r.pricePerNight <= max);
        }
      }
      if (facilitiesParam) {
        const reqIds = facilitiesParam
          .split(",")
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isInteger(n) && n > 0);
        if (reqIds.length > 0) {
          filtered = filtered.filter((r) =>
            reqIds.every((id) => r.facilities.some((f) => f.id === id))
          );
        }
      }

      if (sortParam === "price_asc") {
        filtered.sort((a, b) => a.pricePerNight - b.pricePerNight);
      } else if (sortParam === "price_desc") {
        filtered.sort((a, b) => b.pricePerNight - a.pricePerNight);
      } else if (sortParam === "capacity_desc") {
        filtered.sort(
          (a, b) =>
            b.capacity - a.capacity || a.pricePerNight - b.pricePerNight
        );
      } else {
        filtered.sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));
      }

      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "OK",
          data: filtered,
        }),
      });
    }

    const availMatch = /^\/api\/rooms\/(\d+)\/availability$/.exec(pathname);
    if (availMatch && method === "GET") {
      const roomId = Number(availMatch[1]);
      const room = MOCK_ROOMS.find((r) => r.id === roomId);
      if (!room) {
        return route.fulfill({
          status: 404,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            message: "Kamar tidak ditemukan",
          }),
        });
      }
      const checkIn = url.searchParams.get("checkIn") ?? "";
      const checkOut = url.searchParams.get("checkOut") ?? "";
      const totalNights = diffNightsUtc(checkIn, checkOut);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "OK",
          data: {
            available: room.status === "active",
            totalNights,
            pricePerNight: room.pricePerNight,
            totalPrice: totalNights * room.pricePerNight,
          },
        }),
      });
    }

    const calMatch = /^\/api\/rooms\/(\d+)\/calendar$/.exec(pathname);
    if (calMatch && method === "GET") {
      const roomId = Number(calMatch[1]);
      const room = MOCK_ROOMS.find((r) => r.id === roomId);
      if (!room) {
        return route.fulfill({
          status: 404,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            message: "Kamar tidak ditemukan",
          }),
        });
      }
      const now = new Date();
      const defaultMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
      const month = url.searchParams.get("month") || defaultMonth;
      const bookedDates =
        roomId === 3 ? [`${month}-15`, `${month}-16`] : [];
      const bookedRanges =
        roomId === 3
          ? [{ checkIn: `${month}-15`, checkOut: `${month}-17` }]
          : [];
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "OK",
          data: {
            roomId: room.id,
            roomStatus: room.status,
            month,
            bookedDates,
            bookedRanges,
          },
        }),
      });
    }

    const detailMatch = /^\/api\/rooms\/(\d+)$/.exec(pathname);
    if (detailMatch && method === "GET") {
      const roomId = Number(detailMatch[1]);
      const room = MOCK_ROOMS.find((r) => r.id === roomId);
      if (!room) {
        return route.fulfill({
          status: 404,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            message: "Kamar tidak ditemukan",
          }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "OK",
          data: room,
        }),
      });
    }

    if (pathname === "/api/auth/login" && method === "POST") {
      const body = req.postDataJSON() as { email: string; password: string };
      if (
        body.email.toLowerCase() === "nadia.putri@example.com" &&
        body.password === "GuestHostelia123!"
      ) {
        state.currentUser = {
          id: 2,
          name: "Nadia Putri",
          email: "nadia.putri@example.com",
          phone: "081234567890",
          role: "guest",
          createdAt: "2026-12-04T00:00:00.000Z",
        };
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            message: "Login berhasil",
            data: {
              token: state.token,
              user: state.currentUser,
            },
          }),
        });
      }
      return route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          message: "Email atau password salah",
        }),
      });
    }

    if (pathname === "/api/auth/register" && method === "POST") {
      const body = req.postDataJSON() as {
        name: string;
        email: string;
        phone?: string | null;
      };
      state.currentUser = {
        id: 10,
        name: body.name,
        email: body.email.toLowerCase(),
        phone: body.phone ?? null,
        role: "guest",
        createdAt: "2026-12-04T00:00:00.000Z",
      };
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "Registrasi berhasil",
          data: {
            token: state.token,
            user: state.currentUser,
          },
        }),
      });
    }

    if (pathname === "/api/auth/me" && method === "GET") {
      const auth = req.headers()["authorization"];
      if (!auth || !auth.startsWith("Bearer ") || !state.currentUser) {
        return route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            message: "Autentikasi diperlukan",
          }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "OK",
          data: state.currentUser,
        }),
      });
    }

    if (pathname === "/api/auth/me" && method === "PATCH") {
      const auth = req.headers()["authorization"];
      if (!auth || !auth.startsWith("Bearer ") || !state.currentUser) {
        return route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            message: "Autentikasi diperlukan",
          }),
        });
      }
      const body = req.postDataJSON() as {
        name?: string;
        phone?: string | null;
      };
      state.currentUser = {
        ...state.currentUser,
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
      };
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "Profil diperbarui",
          data: state.currentUser,
        }),
      });
    }

    if (pathname === "/api/auth/forgot-password" && method === "POST") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "Jika email terdaftar, tautan reset password telah dikirim.",
          data: {
            devResetUrl: "/reset-password?token=valid-mock-token-123456",
          },
        }),
      });
    }

    if (pathname === "/api/auth/reset-password/verify" && method === "GET") {
      const token = url.searchParams.get("token") ?? "";
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "OK",
          data: { valid: token === "valid-mock-token-123456" },
        }),
      });
    }

    if (pathname === "/api/auth/reset-password" && method === "POST") {
      const body = req.postDataJSON() as { token?: string; newPassword?: string };
      if (body.token !== "valid-mock-token-123456") {
        return route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            message: "Tautan reset password tidak valid atau sudah kedaluwarsa",
          }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "Password berhasil diperbarui",
          data: { reset: true },
        }),
      });
    }

    const resendMatch = /^\/api\/reservations\/([^/]+)\/resend-email$/.exec(
      pathname
    );
    if (resendMatch && method === "POST") {
      if (!state.currentUser) {
        return route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            message: "Autentikasi diperlukan",
          }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "E-tiket dikirim",
          data: {
            sentTo: state.currentUser.email,
            delivered: true,
            provider: "resend",
          },
        }),
      });
    }

    const roomReviewsMatch = /^\/api\/reviews\/room\/(\d+)$/.exec(pathname);
    if (roomReviewsMatch && method === "GET") {
      const roomId = Number(roomReviewsMatch[1]);
      const room = MOCK_ROOMS.find((r) => r.id === roomId);
      if (!room) {
        return route.fulfill({
          status: 404,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            message: "Kamar tidak ditemukan",
          }),
        });
      }
      const isRoom3 = roomId === 3;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "OK",
          data: {
            roomId,
            averageRating: isRoom3 ? 5 : null,
            reviewCount: isRoom3 ? 1 : 0,
            distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: isRoom3 ? 1 : 0 },
            reviews: isRoom3
              ? [
                  {
                    id: 1,
                    rating: 5,
                    comment:
                      "Check-in mudah, kasur nyaman, kamar mandi dalam bersih.",
                    guestName: "Dimas Pratama",
                    createdAt: "2026-10-06T08:00:00.000Z",
                  },
                ]
              : [],
          },
        }),
      });
    }

    if (pathname === "/api/reviews" && method === "POST") {
      if (!state.currentUser) {
        return route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            message: "Autentikasi diperlukan",
          }),
        });
      }
      const body = req.postDataJSON() as {
        reservationId: number;
        rating: number;
        comment?: string;
      };
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "Ulasan terkirim",
          data: {
            id: 99,
            reservationId: body.reservationId,
            roomId: 3,
            rating: body.rating,
            comment: body.comment ?? null,
            createdAt: new Date().toISOString(),
          },
        }),
      });
    }

    return route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({
        success: false,
        message: "Endpoint tidak ditemukan",
      }),
    });
  });

  return state;
}
