import bcrypt from "bcryptjs";
import type {
  PaymentStatus,
  ReservationStatus,
  RoomStatus,
  UserRole,
} from "@prisma/client";

export type HashPasswordFn = (plain: string) => Promise<string>;

export interface SeedUserInput {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: UserRole;
}

export interface SeedFacilityInput {
  name: string;
  icon: string;
}

export interface SeedRoomImageInput {
  imageUrl: string;
  storagePath: string | null;
  isPrimary: boolean;
  sortOrder: number;
}

export interface SeedRoomInput {
  roomNumber: string;
  name: string;
  slug: string;
  description: string;
  capacity: number;
  pricePerNight: number;
  status: RoomStatus;
  images: SeedRoomImageInput[];
  facilityNames: string[];
}

export interface SeedHostelSettingInput {
  id: number;
  hostelName: string;
  address: string;
  phone: string;
  email: string;
  description: string;
  checkinTime: string;
  checkoutTime: string;
  policies: string;
}

export interface SeedHostelFaqInput {
  category: string;
  question: string;
  answer: string;
  isActive: boolean;
  sortOrder: number;
}

export interface SeedReservationInput {
  bookingCode: string;
  userEmail: string;
  roomNumber: string;
  checkIn: Date;
  checkOut: Date;
  guestCount: number;
  totalNights: number;
  roomPrice: number;
  totalPrice: number;
  status: ReservationStatus;
  identityNumber: string | null;
  notes: string | null;
  expiresAt: Date;
  checkedInAt: Date | null;
  checkedOutAt: Date | null;
  payment: {
    provider: string;
    orderId: string;
    transactionId: string | null;
    amount: number;
    paymentMethod: string | null;
    status: PaymentStatus;
    snapToken: string | null;
    paymentUrl: string | null;
    expiredAt: Date | null;
    paidAt: Date | null;
  };
}

export interface SeedPrismaClient {
  user: {
    upsert: (args: {
      where: { email: string };
      update: {
        name: string;
        phone: string | null;
        role: UserRole;
        passwordHash: string;
      };
      create: {
        name: string;
        email: string;
        phone: string | null;
        role: UserRole;
        passwordHash: string;
      };
    }) => Promise<{ id: number; email: string }>;
  };
  facility: {
    upsert: (args: {
      where: { name: string };
      update: { icon: string };
      create: { name: string; icon: string };
    }) => Promise<{ id: number; name: string }>;
  };
  room: {
    upsert: (args: {
      where: { roomNumber: string };
      update: {
        name: string;
        slug: string;
        description: string | null;
        capacity: number;
        pricePerNight: number;
        status: RoomStatus;
      };
      create: {
        roomNumber: string;
        name: string;
        slug: string;
        description: string | null;
        capacity: number;
        pricePerNight: number;
        status: RoomStatus;
      };
    }) => Promise<{ id: number; roomNumber: string; pricePerNight: unknown }>;
  };
  roomImage: {
    deleteMany: (args: { where: { roomId: number } }) => Promise<unknown>;
    create: (args: {
      data: {
        roomId: number;
        imageUrl: string;
        storagePath: string | null;
        isPrimary: boolean;
        sortOrder: number;
      };
    }) => Promise<unknown>;
  };
  roomFacility: {
    deleteMany: (args: { where: { roomId: number } }) => Promise<unknown>;
    create: (args: {
      data: {
        roomId: number;
        facilityId: number;
      };
    }) => Promise<unknown>;
  };
  hostelSetting: {
    upsert: (args: {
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
    }) => Promise<unknown>;
  };
  hostelFaq: {
    findFirst: (args: {
      where: { question: string };
    }) => Promise<{ id: number } | null>;
    update: (args: {
      where: { id: number };
      data: {
        category: string;
        answer: string;
        isActive: boolean;
        sortOrder: number;
      };
    }) => Promise<unknown>;
    create: (args: {
      data: {
        category: string;
        question: string;
        answer: string;
        isActive: boolean;
        sortOrder: number;
      };
    }) => Promise<unknown>;
  };
  reservation: {
    upsert: (args: {
      where: { bookingCode: string };
      update: {
        userId: number;
        roomId: number;
        checkIn: Date;
        checkOut: Date;
        guestCount: number;
        totalNights: number;
        roomPrice: number;
        totalPrice: number;
        status: ReservationStatus;
        identityNumber: string | null;
        notes: string | null;
        expiresAt: Date;
        checkedInAt: Date | null;
        checkedOutAt: Date | null;
      };
      create: {
        bookingCode: string;
        userId: number;
        roomId: number;
        checkIn: Date;
        checkOut: Date;
        guestCount: number;
        totalNights: number;
        roomPrice: number;
        totalPrice: number;
        status: ReservationStatus;
        identityNumber: string | null;
        notes: string | null;
        expiresAt: Date;
        checkedInAt: Date | null;
        checkedOutAt: Date | null;
      };
    }) => Promise<{ id: number; bookingCode: string }>;
  };
  payment: {
    upsert: (args: {
      where: { orderId: string };
      update: {
        reservationId: number;
        provider: string;
        transactionId: string | null;
        amount: number;
        paymentMethod: string | null;
        status: PaymentStatus;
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
        status: PaymentStatus;
        snapToken: string | null;
        paymentUrl: string | null;
        expiredAt: Date | null;
        paidAt: Date | null;
      };
    }) => Promise<unknown>;
  };
  review: {
    upsert: (args: {
      where: { reservationId: number };
      update: {
        userId: number;
        roomId: number;
        rating: number;
        comment: string | null;
        isVisible: boolean;
      };
      create: {
        reservationId: number;
        userId: number;
        roomId: number;
        rating: number;
        comment: string | null;
        isVisible: boolean;
      };
    }) => Promise<unknown>;
  };
}

export const SEED_USERS: SeedUserInput[] = [
  {
    name: "Admin HOSTELIA",
    email: "admin@hostelia.id",
    phone: "081100000001",
    password: "AdminHostelia123!",
    role: "admin",
  },
  {
    name: "Nadia Putri",
    email: "nadia.putri@example.com",
    phone: "081234567890",
    password: "GuestHostelia123!",
    role: "guest",
  },
  {
    name: "Dimas Pratama",
    email: "dimas.pratama@example.com",
    phone: "081398765432",
    password: "GuestHostelia123!",
    role: "guest",
  },
];

export const SEED_FACILITIES: SeedFacilityInput[] = [
  { name: "Wi-Fi", icon: "wifi" },
  { name: "AC", icon: "wind" },
  { name: "Kamar Mandi Dalam", icon: "bath" },
  { name: "Smart TV", icon: "tv" },
  { name: "Meja Kerja", icon: "laptop" },
  { name: "Air Hangat", icon: "droplets" },
  { name: "Balkon", icon: "sun" },
  { name: "Lemari", icon: "archive" },
];

export const SEED_ROOMS: SeedRoomInput[] = [
  {
    roomNumber: "101",
    name: "Standard Single",
    slug: "standard-single",
    description:
      "Kamar privat ringkas dan tenang untuk pelancong solo dengan pencahayaan alami dan kamar mandi dalam.",
    capacity: 1,
    pricePerNight: 150000,
    status: "active",
    images: [
      {
        imageUrl:
          "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=1200&q=80",
        storagePath: null,
        isPrimary: true,
        sortOrder: 0,
      },
      {
        imageUrl:
          "https://images.unsplash.com/photo-1595576508898-0ad5c879a061?auto=format&fit=crop&w=1200&q=80",
        storagePath: null,
        isPrimary: false,
        sortOrder: 1,
      },
    ],
    facilityNames: ["Wi-Fi", "AC", "Kamar Mandi Dalam", "Lemari"],
  },
  {
    roomNumber: "102",
    name: "Compact Solo",
    slug: "compact-solo",
    description:
      "Kamar privat nyaman untuk satu tamu yang membutuhkan meja kerja fokus dan akses internet cepat.",
    capacity: 1,
    pricePerNight: 175000,
    status: "active",
    images: [
      {
        imageUrl:
          "https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1200&q=80",
        storagePath: null,
        isPrimary: true,
        sortOrder: 0,
      },
      {
        imageUrl:
          "https://images.unsplash.com/photo-1540518614846-7eded433c457?auto=format&fit=crop&w=1200&q=80",
        storagePath: null,
        isPrimary: false,
        sortOrder: 1,
      },
    ],
    facilityNames: [
      "Wi-Fi",
      "AC",
      "Kamar Mandi Dalam",
      "Meja Kerja",
      "Air Hangat",
    ],
  },
  {
    roomNumber: "201",
    name: "Standard Double",
    slug: "standard-double",
    description:
      "Kamar privat berkapasitas dua orang dengan tempat tidur double yang bersih dan fasilitas lengkap.",
    capacity: 2,
    pricePerNight: 220000,
    status: "active",
    images: [
      {
        imageUrl:
          "https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1200&q=80",
        storagePath: null,
        isPrimary: true,
        sortOrder: 0,
      },
      {
        imageUrl:
          "https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1200&q=80",
        storagePath: null,
        isPrimary: false,
        sortOrder: 1,
      },
      {
        imageUrl:
          "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1200&q=80",
        storagePath: null,
        isPrimary: false,
        sortOrder: 2,
      },
    ],
    facilityNames: [
      "Wi-Fi",
      "AC",
      "Kamar Mandi Dalam",
      "Smart TV",
      "Air Hangat",
      "Lemari",
    ],
  },
  {
    roomNumber: "202",
    name: "Superior Twin",
    slug: "superior-twin",
    description:
      "Kamar privat dengan dua tempat tidur terpisah, ruang gerak lega, serta meja kerja nyaman.",
    capacity: 2,
    pricePerNight: 260000,
    status: "active",
    images: [
      {
        imageUrl:
          "https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1200&q=80",
        storagePath: null,
        isPrimary: true,
        sortOrder: 0,
      },
      {
        imageUrl:
          "https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1200&q=80",
        storagePath: null,
        isPrimary: false,
        sortOrder: 1,
      },
    ],
    facilityNames: [
      "Wi-Fi",
      "AC",
      "Kamar Mandi Dalam",
      "Smart TV",
      "Meja Kerja",
      "Air Hangat",
      "Lemari",
    ],
  },
  {
    roomNumber: "301",
    name: "Deluxe Queen",
    slug: "deluxe-queen",
    description:
      "Kamar privat lantai atas dengan tempat tidur queen, balkon pribadi, dan suasana tenang.",
    capacity: 2,
    pricePerNight: 320000,
    status: "active",
    images: [
      {
        imageUrl:
          "https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1200&q=80",
        storagePath: null,
        isPrimary: true,
        sortOrder: 0,
      },
      {
        imageUrl:
          "https://images.unsplash.com/photo-1591088398332-8a7791972843?auto=format&fit=crop&w=1200&q=80",
        storagePath: null,
        isPrimary: false,
        sortOrder: 1,
      },
      {
        imageUrl:
          "https://images.unsplash.com/photo-1560185007-cde436f6a4d0?auto=format&fit=crop&w=1200&q=80",
        storagePath: null,
        isPrimary: false,
        sortOrder: 2,
      },
    ],
    facilityNames: [
      "Wi-Fi",
      "AC",
      "Kamar Mandi Dalam",
      "Smart TV",
      "Meja Kerja",
      "Air Hangat",
      "Balkon",
      "Lemari",
    ],
  },
  {
    roomNumber: "302",
    name: "Family Private",
    slug: "family-private",
    description:
      "Kamar privat luas berkapasitas hingga empat tamu dengan balkon, ruang duduk, dan kamar mandi air hangat.",
    capacity: 4,
    pricePerNight: 450000,
    status: "active",
    images: [
      {
        imageUrl:
          "https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?auto=format&fit=crop&w=1200&q=80",
        storagePath: null,
        isPrimary: true,
        sortOrder: 0,
      },
      {
        imageUrl:
          "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1200&q=80",
        storagePath: null,
        isPrimary: false,
        sortOrder: 1,
      },
      {
        imageUrl:
          "https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=1200&q=80",
        storagePath: null,
        isPrimary: false,
        sortOrder: 2,
      },
    ],
    facilityNames: [
      "Wi-Fi",
      "AC",
      "Kamar Mandi Dalam",
      "Smart TV",
      "Meja Kerja",
      "Air Hangat",
      "Balkon",
      "Lemari",
    ],
  },
];

export const SEED_HOSTEL_SETTING: SeedHostelSettingInput = {
  id: 1,
  hostelName: "HOSTELIA",
  address: "Jl. Diponegoro No. 48, Bandung",
  phone: "022-87654321",
  email: "halo@hostelia.id",
  description:
    "Hostel khusus kamar privat yang bersih, tenang, dan mudah diakses di pusat kota Bandung.",
  checkinTime: "14:00",
  checkoutTime: "12:00",
  policies:
    "Check-in mulai pukul 14:00 WIB dan check-out maksimal pukul 12:00 WIB. Tamu wajib menunjukkan identitas resmi (KTP/SIM/Paspor) saat check-in. Dilarang merokok di dalam kamar dan tidak diperkenankan membawa hewan peliharaan.",
};

export const SEED_HOSTEL_FAQS: SeedHostelFaqInput[] = [
  {
    category: "Check-in & Check-out",
    question: "Jam berapa waktu check-in dan check-out di HOSTELIA?",
    answer:
      "Waktu check-in standar dimulai pukul 14:00 WIB dan waktu check-out maksimal pukul 12:00 WIB.",
    isActive: true,
    sortOrder: 1,
  },
  {
    category: "Check-in & Check-out",
    question: "Apakah tersedia layanan early check-in atau late check-out?",
    answer:
      "Early check-in dan late check-out dapat diajukan sesuai ketersediaan kamar pada hari kedatangan atau kepulangan dengan konfirmasi ke resepsionis.",
    isActive: true,
    sortOrder: 2,
  },
  {
    category: "Fasilitas",
    question: "Apakah tersedia area parkir untuk motor dan mobil?",
    answer:
      "Ya, HOSTELIA menyediakan area parkir gratis untuk motor dan mobil di halaman hostel dengan pengawasan CCTV 24 jam.",
    isActive: true,
    sortOrder: 3,
  },
  {
    category: "Fasilitas",
    question: "Bagaimana kualitas dan kecepatan koneksi Wi-Fi di kamar?",
    answer:
      "Seluruh kamar privat dilengkapi akses Wi-Fi fiber berkecepatan hingga 100 Mbps yang stabil untuk bekerja jarak jauh maupun streaming.",
    isActive: true,
    sortOrder: 4,
  },
  {
    category: "Reservasi & Pembatalan",
    question: "Bagaimana kebijakan pembatalan reservasi?",
    answer:
      "Reservasi dengan status menunggu pembayaran dapat dibatalkan kapan saja sebelum batas waktu pembayaran berakhir. Untuk reservasi terkonfirmasi, silakan hubungi staf hostel.",
    isActive: true,
    sortOrder: 5,
  },
  {
    category: "Pembayaran",
    question: "Metode pembayaran apa saja yang didukung di HOSTELIA?",
    answer:
      "Pembayaran diproses secara otomatis melalui Midtrans (QRIS, Virtual Account bank, kartu kredit/debit, dan e-wallet) dengan batas waktu 30 menit.",
    isActive: true,
    sortOrder: 6,
  },
  {
    category: "Kebijakan",
    question: "Apakah diperbolehkan merokok atau membawa hewan peliharaan?",
    answer:
      "Seluruh kamar adalah area bebas rokok. Merokok hanya diperbolehkan di area terbuka tertentu. Hewan peliharaan tidak diperkenankan masuk ke area hostel.",
    isActive: true,
    sortOrder: 7,
  },
  {
    category: "Check-in & Check-out",
    question: "Dokumen identitas apa yang diperlukan saat check-in?",
    answer:
      "Setiap tamu wajib menunjukkan kartu identitas resmi yang masih berlaku (KTP, SIM, atau Paspor) saat proses check-in di resepsionis.",
    isActive: true,
    sortOrder: 8,
  },
];

export const SEED_REVIEWS: Array<{
  bookingCode: string;
  rating: number;
  comment: string;
}> = [
  {
    bookingCode: "HST-20260915-A101",
    rating: 5,
    comment:
      "Kamar sangat bersih, Wi-Fi kencang untuk kerja, dan suasana tenang.",
  },
  {
    bookingCode: "HST-20261002-B201",
    rating: 5,
    comment:
      "Check-in mudah, kasur nyaman, kamar mandi dalam bersih dan air hangat lancar.",
  },
  {
    bookingCode: "HST-20261105-D302",
    rating: 4,
    comment:
      "Ruangan luas cocok untuk keluarga, lokasi strategis dekat pusat kota.",
  },
];

function addUtcDays(baseDate: Date, offsetDays: number): Date {
  return new Date(
    Date.UTC(
      baseDate.getUTCFullYear(),
      baseDate.getUTCMonth(),
      baseDate.getUTCDate() + offsetDays
    )
  );
}

export function buildSeedReservations(
  now: Date = new Date()
): SeedReservationInput[] {
  const roomPriceByNumber = new Map(
    SEED_ROOMS.map((room) => [room.roomNumber, room.pricePerNight])
  );
  const priceOf = (roomNumber: string) => roomPriceByNumber.get(roomNumber)!;

  return [
    {
      bookingCode: "HST-20260915-A101",
      userEmail: "nadia.putri@example.com",
      roomNumber: "101",
      checkIn: addUtcDays(now, -75),
      checkOut: addUtcDays(now, -73),
      guestCount: 1,
      totalNights: 2,
      roomPrice: priceOf("101"),
      totalPrice: priceOf("101") * 2,
      status: "completed",
      identityNumber: "3273011205980001",
      notes: "Tiba sore pukul 16.00 WIB",
      expiresAt: new Date(addUtcDays(now, -76).getTime() + 30 * 60 * 1000),
      checkedInAt: new Date(
        addUtcDays(now, -75).getTime() + 14 * 60 * 60 * 1000
      ),
      checkedOutAt: new Date(
        addUtcDays(now, -73).getTime() + 11 * 60 * 60 * 1000
      ),
      payment: {
        provider: "midtrans",
        orderId: "PAY-HST-20260915-A101-1",
        transactionId: "MID-TX-20260915-001",
        amount: priceOf("101") * 2,
        paymentMethod: "qris",
        status: "paid",
        snapToken: "snap-seed-20260915-001",
        paymentUrl:
          "https://app.sandbox.midtrans.com/snap/v4/redirection/seed-001",
        expiredAt: new Date(addUtcDays(now, -76).getTime() + 30 * 60 * 1000),
        paidAt: new Date(addUtcDays(now, -76).getTime() + 10 * 60 * 1000),
      },
    },
    {
      bookingCode: "HST-20261002-B201",
      userEmail: "dimas.pratama@example.com",
      roomNumber: "201",
      checkIn: addUtcDays(now, -58),
      checkOut: addUtcDays(now, -55),
      guestCount: 2,
      totalNights: 3,
      roomPrice: priceOf("201"),
      totalPrice: priceOf("201") * 3,
      status: "completed",
      identityNumber: "3273022408950002",
      notes: null,
      expiresAt: new Date(addUtcDays(now, -59).getTime() + 30 * 60 * 1000),
      checkedInAt: new Date(
        addUtcDays(now, -58).getTime() + 15 * 60 * 60 * 1000
      ),
      checkedOutAt: new Date(
        addUtcDays(now, -55).getTime() + 11 * 60 * 60 * 1000
      ),
      payment: {
        provider: "midtrans",
        orderId: "PAY-HST-20261002-B201-1",
        transactionId: "MID-TX-20261002-002",
        amount: priceOf("201") * 3,
        paymentMethod: "bca_va",
        status: "paid",
        snapToken: "snap-seed-20261002-002",
        paymentUrl:
          "https://app.sandbox.midtrans.com/snap/v4/redirection/seed-002",
        expiredAt: new Date(addUtcDays(now, -59).getTime() + 30 * 60 * 1000),
        paidAt: new Date(addUtcDays(now, -59).getTime() + 12 * 60 * 1000),
      },
    },
    {
      bookingCode: "HST-20261018-C301",
      userEmail: "nadia.putri@example.com",
      roomNumber: "301",
      checkIn: addUtcDays(now, -42),
      checkOut: addUtcDays(now, -40),
      guestCount: 2,
      totalNights: 2,
      roomPrice: priceOf("301"),
      totalPrice: priceOf("301") * 2,
      status: "completed",
      identityNumber: "3273011205980001",
      notes: "Mohon handuk tambahan",
      expiresAt: new Date(addUtcDays(now, -43).getTime() + 30 * 60 * 1000),
      checkedInAt: new Date(
        addUtcDays(now, -42).getTime() + 14 * 60 * 60 * 1000
      ),
      checkedOutAt: new Date(
        addUtcDays(now, -40).getTime() + 10 * 60 * 60 * 1000
      ),
      payment: {
        provider: "midtrans",
        orderId: "PAY-HST-20261018-C301-1",
        transactionId: "MID-TX-20261018-003",
        amount: priceOf("301") * 2,
        paymentMethod: "gopay",
        status: "paid",
        snapToken: "snap-seed-20261018-003",
        paymentUrl:
          "https://app.sandbox.midtrans.com/snap/v4/redirection/seed-003",
        expiredAt: new Date(addUtcDays(now, -43).getTime() + 30 * 60 * 1000),
        paidAt: new Date(addUtcDays(now, -43).getTime() + 8 * 60 * 1000),
      },
    },
    {
      bookingCode: "HST-20261105-D302",
      userEmail: "dimas.pratama@example.com",
      roomNumber: "302",
      checkIn: addUtcDays(now, -25),
      checkOut: addUtcDays(now, -23),
      guestCount: 4,
      totalNights: 2,
      roomPrice: priceOf("302"),
      totalPrice: priceOf("302") * 2,
      status: "completed",
      identityNumber: "3273022408950002",
      notes: "Perjalanan keluarga akhir pekan",
      expiresAt: new Date(addUtcDays(now, -26).getTime() + 30 * 60 * 1000),
      checkedInAt: new Date(
        addUtcDays(now, -25).getTime() + 14 * 60 * 60 * 1000
      ),
      checkedOutAt: new Date(
        addUtcDays(now, -23).getTime() + 12 * 60 * 60 * 1000
      ),
      payment: {
        provider: "midtrans",
        orderId: "PAY-HST-20261105-D302-1",
        transactionId: "MID-TX-20261105-004",
        amount: priceOf("302") * 2,
        paymentMethod: "bni_va",
        status: "paid",
        snapToken: "snap-seed-20261105-004",
        paymentUrl:
          "https://app.sandbox.midtrans.com/snap/v4/redirection/seed-004",
        expiredAt: new Date(addUtcDays(now, -26).getTime() + 30 * 60 * 1000),
        paidAt: new Date(addUtcDays(now, -26).getTime() + 15 * 60 * 1000),
      },
    },
    {
      bookingCode: "HST-20261115-E102",
      userEmail: "nadia.putri@example.com",
      roomNumber: "102",
      checkIn: addUtcDays(now, -18),
      checkOut: addUtcDays(now, -16),
      guestCount: 1,
      totalNights: 2,
      roomPrice: priceOf("102"),
      totalPrice: priceOf("102") * 2,
      status: "cancelled",
      identityNumber: null,
      notes: "Reschedule perjalanan",
      expiresAt: new Date(addUtcDays(now, -19).getTime() + 30 * 60 * 1000),
      checkedInAt: null,
      checkedOutAt: null,
      payment: {
        provider: "midtrans",
        orderId: "PAY-HST-20261115-E102-1",
        transactionId: "MID-TX-20261115-005",
        amount: priceOf("102") * 2,
        paymentMethod: "qris",
        status: "expired",
        snapToken: "snap-seed-20261115-005",
        paymentUrl:
          "https://app.sandbox.midtrans.com/snap/v4/redirection/seed-005",
        expiredAt: new Date(addUtcDays(now, -19).getTime() + 30 * 60 * 1000),
        paidAt: null,
      },
    },
    {
      bookingCode: "HST-20261124-F202",
      userEmail: "dimas.pratama@example.com",
      roomNumber: "202",
      checkIn: addUtcDays(now, -10),
      checkOut: addUtcDays(now, -8),
      guestCount: 2,
      totalNights: 2,
      roomPrice: priceOf("202"),
      totalPrice: priceOf("202") * 2,
      status: "completed",
      identityNumber: "3273022408950002",
      notes: null,
      expiresAt: new Date(addUtcDays(now, -11).getTime() + 30 * 60 * 1000),
      checkedInAt: new Date(
        addUtcDays(now, -10).getTime() + 14 * 60 * 60 * 1000
      ),
      checkedOutAt: new Date(
        addUtcDays(now, -8).getTime() + 11 * 60 * 60 * 1000
      ),
      payment: {
        provider: "midtrans",
        orderId: "PAY-HST-20261124-F202-1",
        transactionId: "MID-TX-20261124-006",
        amount: priceOf("202") * 2,
        paymentMethod: "mandiri_va",
        status: "paid",
        snapToken: "snap-seed-20261124-006",
        paymentUrl:
          "https://app.sandbox.midtrans.com/snap/v4/redirection/seed-006",
        expiredAt: new Date(addUtcDays(now, -11).getTime() + 30 * 60 * 1000),
        paidAt: new Date(addUtcDays(now, -11).getTime() + 7 * 60 * 1000),
      },
    },
    {
      bookingCode: "HST-20261204-G201",
      userEmail: "nadia.putri@example.com",
      roomNumber: "201",
      checkIn: addUtcDays(now, -1),
      checkOut: addUtcDays(now, 1),
      guestCount: 2,
      totalNights: 2,
      roomPrice: priceOf("201"),
      totalPrice: priceOf("201") * 2,
      status: "checked_in",
      identityNumber: "3273011205980001",
      notes: "Sedang menginap",
      expiresAt: new Date(addUtcDays(now, -2).getTime() + 30 * 60 * 1000),
      checkedInAt: new Date(
        addUtcDays(now, -1).getTime() + 14 * 60 * 60 * 1000
      ),
      checkedOutAt: null,
      payment: {
        provider: "midtrans",
        orderId: "PAY-HST-20261204-G201-1",
        transactionId: "MID-TX-20261204-007",
        amount: priceOf("201") * 2,
        paymentMethod: "qris",
        status: "paid",
        snapToken: "snap-seed-20261204-007",
        paymentUrl:
          "https://app.sandbox.midtrans.com/snap/v4/redirection/seed-007",
        expiredAt: new Date(addUtcDays(now, -2).getTime() + 30 * 60 * 1000),
        paidAt: new Date(addUtcDays(now, -2).getTime() + 5 * 60 * 1000),
      },
    },
    {
      bookingCode: "HST-20261208-H102",
      userEmail: "dimas.pratama@example.com",
      roomNumber: "102",
      checkIn: addUtcDays(now, 4),
      checkOut: addUtcDays(now, 6),
      guestCount: 1,
      totalNights: 2,
      roomPrice: priceOf("102"),
      totalPrice: priceOf("102") * 2,
      status: "confirmed",
      identityNumber: null,
      notes: "Kunjungan kerja di Bandung",
      expiresAt: new Date(now.getTime() - 60 * 60 * 1000),
      checkedInAt: null,
      checkedOutAt: null,
      payment: {
        provider: "midtrans",
        orderId: "PAY-HST-20261208-H102-1",
        transactionId: "MID-TX-20261208-008",
        amount: priceOf("102") * 2,
        paymentMethod: "bca_va",
        status: "paid",
        snapToken: "snap-seed-20261208-008",
        paymentUrl:
          "https://app.sandbox.midtrans.com/snap/v4/redirection/seed-008",
        expiredAt: new Date(now.getTime() - 60 * 60 * 1000),
        paidAt: new Date(now.getTime() - 80 * 60 * 1000),
      },
    },
    {
      bookingCode: "HST-20261212-J302",
      userEmail: "nadia.putri@example.com",
      roomNumber: "302",
      checkIn: addUtcDays(now, 8),
      checkOut: addUtcDays(now, 10),
      guestCount: 3,
      totalNights: 2,
      roomPrice: priceOf("302"),
      totalPrice: priceOf("302") * 2,
      status: "pending_payment",
      identityNumber: null,
      notes: "Menunggu konfirmasi pembayaran",
      expiresAt: new Date(now.getTime() + 25 * 60 * 1000),
      checkedInAt: null,
      checkedOutAt: null,
      payment: {
        provider: "midtrans",
        orderId: "PAY-HST-20261212-J302-1",
        transactionId: null,
        amount: priceOf("302") * 2,
        paymentMethod: null,
        status: "pending",
        snapToken: "snap-seed-20261212-009",
        paymentUrl:
          "https://app.sandbox.midtrans.com/snap/v4/redirection/seed-009",
        expiredAt: new Date(now.getTime() + 25 * 60 * 1000),
        paidAt: null,
      },
    },
  ];
}

const defaultHashPassword: HashPasswordFn = (plain) => bcrypt.hash(plain, 10);

export async function runSeed(
  prisma: SeedPrismaClient,
  hashPasswordFn: HashPasswordFn = defaultHashPassword,
  now: Date = new Date()
) {
  // 1. Upsert Users
  const userIdsByEmail = new Map<string, number>();
  for (const userInput of SEED_USERS) {
    const passwordHash = await hashPasswordFn(userInput.password);
    const user = await prisma.user.upsert({
      where: { email: userInput.email },
      update: {
        name: userInput.name,
        phone: userInput.phone,
        role: userInput.role,
        passwordHash,
      },
      create: {
        name: userInput.name,
        email: userInput.email,
        phone: userInput.phone,
        passwordHash,
        role: userInput.role,
      },
    });
    userIdsByEmail.set(userInput.email, user.id);
  }

  // 2. Upsert Facilities
  const facilityIdsByName = new Map<string, number>();
  for (const facilityInput of SEED_FACILITIES) {
    const facility = await prisma.facility.upsert({
      where: { name: facilityInput.name },
      update: {
        icon: facilityInput.icon,
      },
      create: {
        name: facilityInput.name,
        icon: facilityInput.icon,
      },
    });
    facilityIdsByName.set(facilityInput.name, facility.id);
  }

  // 3. Upsert Rooms + Idempotent RoomImages & RoomFacilities
  const roomIdsByNumber = new Map<string, number>();
  for (const roomInput of SEED_ROOMS) {
    const room = await prisma.room.upsert({
      where: { roomNumber: roomInput.roomNumber },
      update: {
        name: roomInput.name,
        slug: roomInput.slug,
        description: roomInput.description,
        capacity: roomInput.capacity,
        pricePerNight: roomInput.pricePerNight,
        status: roomInput.status,
      },
      create: {
        roomNumber: roomInput.roomNumber,
        name: roomInput.name,
        slug: roomInput.slug,
        description: roomInput.description,
        capacity: roomInput.capacity,
        pricePerNight: roomInput.pricePerNight,
        status: roomInput.status,
      },
    });
    roomIdsByNumber.set(roomInput.roomNumber, room.id);

    await prisma.roomImage.deleteMany({ where: { roomId: room.id } });
    for (const image of roomInput.images) {
      await prisma.roomImage.create({
        data: {
          roomId: room.id,
          imageUrl: image.imageUrl,
          storagePath: image.storagePath,
          isPrimary: image.isPrimary,
          sortOrder: image.sortOrder,
        },
      });
    }

    await prisma.roomFacility.deleteMany({ where: { roomId: room.id } });
    for (const facilityName of roomInput.facilityNames) {
      const facilityId = facilityIdsByName.get(facilityName);
      if (facilityId !== undefined) {
        await prisma.roomFacility.create({
          data: {
            roomId: room.id,
            facilityId,
          },
        });
      }
    }
  }

  // 4. Upsert HostelSetting (id = 1)
  await prisma.hostelSetting.upsert({
    where: { id: SEED_HOSTEL_SETTING.id },
    update: {
      hostelName: SEED_HOSTEL_SETTING.hostelName,
      address: SEED_HOSTEL_SETTING.address,
      phone: SEED_HOSTEL_SETTING.phone,
      email: SEED_HOSTEL_SETTING.email,
      description: SEED_HOSTEL_SETTING.description,
      checkinTime: SEED_HOSTEL_SETTING.checkinTime,
      checkoutTime: SEED_HOSTEL_SETTING.checkoutTime,
      policies: SEED_HOSTEL_SETTING.policies,
    },
    create: { ...SEED_HOSTEL_SETTING },
  });

  // 5. Upsert HostelFaqs idempotently by question
  for (const faq of SEED_HOSTEL_FAQS) {
    const existing = await prisma.hostelFaq.findFirst({
      where: { question: faq.question },
    });
    if (existing) {
      await prisma.hostelFaq.update({
        where: { id: existing.id },
        data: {
          category: faq.category,
          answer: faq.answer,
          isActive: faq.isActive,
          sortOrder: faq.sortOrder,
        },
      });
    } else {
      await prisma.hostelFaq.create({
        data: { ...faq },
      });
    }
  }

  // 6. Upsert Historical Reservations & Payments
  const reservations = buildSeedReservations(now);
  const reservationMetaByCode = new Map<
    string,
    { id: number; userId: number; roomId: number }
  >();
  for (const item of reservations) {
    const userId = userIdsByEmail.get(item.userEmail);
    const roomId = roomIdsByNumber.get(item.roomNumber);

    if (userId === undefined || roomId === undefined) {
      throw new Error(
        `Missing user or room reference for seed reservation ${item.bookingCode}`
      );
    }

    const reservation = await prisma.reservation.upsert({
      where: { bookingCode: item.bookingCode },
      update: {
        userId,
        roomId,
        checkIn: item.checkIn,
        checkOut: item.checkOut,
        guestCount: item.guestCount,
        totalNights: item.totalNights,
        roomPrice: item.roomPrice,
        totalPrice: item.totalPrice,
        status: item.status,
        identityNumber: item.identityNumber,
        notes: item.notes,
        expiresAt: item.expiresAt,
        checkedInAt: item.checkedInAt,
        checkedOutAt: item.checkedOutAt,
      },
      create: {
        bookingCode: item.bookingCode,
        userId,
        roomId,
        checkIn: item.checkIn,
        checkOut: item.checkOut,
        guestCount: item.guestCount,
        totalNights: item.totalNights,
        roomPrice: item.roomPrice,
        totalPrice: item.totalPrice,
        status: item.status,
        identityNumber: item.identityNumber,
        notes: item.notes,
        expiresAt: item.expiresAt,
        checkedInAt: item.checkedInAt,
        checkedOutAt: item.checkedOutAt,
      },
    });

    await prisma.payment.upsert({
      where: { orderId: item.payment.orderId },
      update: {
        reservationId: reservation.id,
        provider: item.payment.provider,
        transactionId: item.payment.transactionId,
        amount: item.payment.amount,
        paymentMethod: item.payment.paymentMethod,
        status: item.payment.status,
        snapToken: item.payment.snapToken,
        paymentUrl: item.payment.paymentUrl,
        expiredAt: item.payment.expiredAt,
        paidAt: item.payment.paidAt,
      },
      create: {
        reservationId: reservation.id,
        provider: item.payment.provider,
        orderId: item.payment.orderId,
        transactionId: item.payment.transactionId,
        amount: item.payment.amount,
        paymentMethod: item.payment.paymentMethod,
        status: item.payment.status,
        snapToken: item.payment.snapToken,
        paymentUrl: item.payment.paymentUrl,
        expiredAt: item.payment.expiredAt,
        paidAt: item.payment.paidAt,
      },
    });

    reservationMetaByCode.set(item.bookingCode, {
      id: reservation.id,
      userId,
      roomId,
    });
  }

  // 7. Upsert Verified Guest Reviews (leave HST-20261018-C301 unreviewed for live demo)
  for (const seedReview of SEED_REVIEWS) {
    const meta = reservationMetaByCode.get(seedReview.bookingCode);
    if (!meta) {
      throw new Error(
        `Missing reservation reference for seed review ${seedReview.bookingCode}`
      );
    }

    await prisma.review.upsert({
      where: { reservationId: meta.id },
      update: {
        userId: meta.userId,
        roomId: meta.roomId,
        rating: seedReview.rating,
        comment: seedReview.comment,
        isVisible: true,
      },
      create: {
        reservationId: meta.id,
        userId: meta.userId,
        roomId: meta.roomId,
        rating: seedReview.rating,
        comment: seedReview.comment,
        isVisible: true,
      },
    });
  }

  return {
    users: SEED_USERS.length,
    facilities: SEED_FACILITIES.length,
    rooms: SEED_ROOMS.length,
    faqs: SEED_HOSTEL_FAQS.length,
    reservations: reservations.length,
    reviews: SEED_REVIEWS.length,
  };
}
