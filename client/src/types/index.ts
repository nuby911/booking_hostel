export type UserRole = "admin" | "guest";

export type RoomStatus = "active" | "maintenance";

export type ReservationStatus =
  | "pending_payment"
  | "confirmed"
  | "checked_in"
  | "completed"
  | "cancelled"
  | "expired";

export type PaymentStatus =
  | "pending"
  | "paid"
  | "failed"
  | "expired"
  | "refunded";

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  twoFactorEnabled?: boolean;
  emailVerified?: boolean;
  createdAt?: string;
}

export interface AuthResponse {
  token: string;
  user: User;
  requiresTwoFactor?: false;
}

export interface TwoFactorChallengeResponse {
  requiresTwoFactor: true;
  challengeToken: string;
  devOtpCode?: string;
}

export interface Facility {
  id: number;
  name: string;
  icon: string;
}

export interface RoomImage {
  id: number;
  imageUrl: string;
  isPrimary: boolean;
  sortOrder: number;
}

export interface Room {
  id: number;
  roomNumber: string;
  name: string;
  slug: string;
  capacity: number;
  pricePerNight: number;
  status: RoomStatus;
  primaryImage: string | null;
  images: RoomImage[];
  facilities: Facility[];
  available: boolean;
  averageRating?: number | null;
  reviewCount?: number;
}

export interface RoomDetail {
  id: number;
  roomNumber: string;
  name: string;
  slug: string;
  description: string | null;
  capacity: number;
  pricePerNight: number;
  status: RoomStatus;
  primaryImage: string | null;
  images: RoomImage[];
  facilities: Facility[];
  averageRating?: number | null;
  reviewCount?: number;
}

export interface RoomAvailability {
  available: boolean;
  totalNights: number;
  pricePerNight: number;
  totalPrice: number;
}

export interface RoomCalendarRange {
  checkIn: string;
  checkOut: string;
}

export interface RoomCalendar {
  roomId: number;
  roomStatus: RoomStatus;
  month: string;
  bookedDates: string[];
  bookedRanges: RoomCalendarRange[];
}

export interface RoomFilterParams {
  checkIn?: string;
  checkOut?: string;
  guests?: number;
  minPrice?: number;
  maxPrice?: number;
  facilities?: number[];
  sort?: "price_asc" | "price_desc" | "capacity_desc";
}

export interface HostelSetting {
  id: number;
  hostelName: string;
  address: string;
  phone: string;
  email: string;
  description: string | null;
  checkinTime: string;
  checkoutTime: string;
  policies: string | null;
}

export interface HostelFaq {
  id: number;
  category: string;
  question: string;
  answer: string;
  isActive: boolean;
  sortOrder: number;
}

export interface HostelInfo {
  settings: HostelSetting | null;
  faqs: HostelFaq[];
}

export interface ApiFieldError {
  field: string;
  message: string;
}

export interface ApiMeta {
  page: number;
  limit: number;
  total: number;
}

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: ApiMeta;
  errors?: ApiFieldError[];
}

export interface PaymentSummary {
  id: number;
  provider: string;
  orderId: string;
  transactionId: string | null;
  amount: number;
  paymentMethod: string | null;
  status: PaymentStatus;
  snapToken: string | null;
  paymentUrl: string | null;
  expiredAt: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface ReservationRoomSummary {
  id: number;
  roomNumber: string;
  name: string;
  slug: string;
  capacity: number;
  pricePerNight: number;
  primaryImage: string | null;
}

export interface ReservationCore {
  id: number;
  bookingCode: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  totalNights: number;
  roomPrice: number;
  totalPrice: number;
  status: ReservationStatus;
  identityNumber: string | null;
  notes: string | null;
  expiresAt: string;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  createdAt: string;
}

export interface ReservationReviewSummary {
  id: number;
  rating: number;
  comment: string | null;
}

export interface ReservationItem extends ReservationCore {
  room: ReservationRoomSummary;
  latestPayment: PaymentSummary | null;
  review?: ReservationReviewSummary | null;
}

export interface ReservationDetail {
  reservation: ReservationCore;
  room: ReservationRoomSummary;
  user: {
    id: number;
    name: string;
    email: string;
    phone: string | null;
  };
  payments: PaymentSummary[];
  latestPayment: PaymentSummary | null;
  hostelSettings: {
    hostelName: string;
    address: string;
    phone: string;
    email: string;
    checkinTime: string;
    checkoutTime: string;
    policies: string | null;
  } | null;
}

export interface CreateReservationPayload {
  roomId: number;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  notes?: string;
  promoCode?: string;
  idempotencyKey?: string;
}

export interface CreateReservationResponse {
  reservation: ReservationCore;
  payment: {
    id: number;
    orderId: string;
    amount: number;
    status: PaymentStatus;
    snapToken: string | null;
    paymentUrl: string | null;
    expiredAt: string | null;
  };
}

export interface SyncPaymentResponse {
  orderId: string;
  bookingCode: string;
  paymentStatus: PaymentStatus;
  reservationStatus: ReservationStatus;
  paymentMethod: string | null;
  transactionId: string | null;
  paidAt: string | null;
  idempotent?: boolean;
}

export interface AdminDashboardData {
  kpi: {
    totalRooms: number;
    activeRooms: number;
    occupiedToday: number;
    activeReservations: number;
    monthlyRevenue: number;
  };
  revenueChart: Array<{
    month: string;
    label: string;
    revenue: number;
    bookings: number;
  }>;
  recentReservations: Array<{
    id: number;
    bookingCode: string;
    guestName: string;
    roomName: string;
    roomNumber: string;
    checkIn: string;
    checkOut: string;
    totalNights: number;
    totalPrice: number;
    status: ReservationStatus;
    createdAt: string;
  }>;
}

export interface AdminRoomImage extends RoomImage {
  storagePath: string | null;
}

export interface AdminRoomItem {
  id: number;
  roomNumber: string;
  name: string;
  slug: string;
  description: string | null;
  capacity: number;
  pricePerNight: number;
  status: RoomStatus;
  primaryImage: string | null;
  images: AdminRoomImage[];
  facilities: Facility[];
  reservationCount: number;
  createdAt: string;
}

export interface AdminReservationItem {
  id: number;
  bookingCode: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  totalNights: number;
  roomPrice: number;
  totalPrice: number;
  status: ReservationStatus;
  identityNumber: string | null;
  notes: string | null;
  expiresAt: string;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  createdAt: string;
  user: {
    id: number;
    name: string;
    email: string;
    phone: string | null;
  };
  room: {
    id: number;
    roomNumber: string;
    name: string;
  };
  paymentStatus: PaymentStatus | null;
  orderId: string | null;
}

export interface AdminPaymentItem {
  id: number;
  orderId: string;
  transactionId: string | null;
  provider: string;
  amount: number;
  paymentMethod: string | null;
  status: PaymentStatus;
  paidAt: string | null;
  expiredAt: string | null;
  createdAt: string;
  bookingCode: string;
  guestName: string;
  roomName: string;
  roomNumber: string;
}

export interface AdminReportData {
  summary: {
    from: string;
    to: string;
    totalRevenue: number;
    paidTransactions: number;
    totalReservations: number;
    completedReservations: number;
    cancelledReservations: number;
    occupiedRoomNights: number;
    occupancyRate: number;
  };
  transactions: Array<{
    orderId: string;
    bookingCode: string;
    guestName: string;
    roomName: string;
    roomNumber: string;
    checkIn: string;
    checkOut: string;
    totalNights: number;
    paymentMethod: string | null;
    amount: number;
    paidAt: string;
  }>;
}

export interface RecommendedRoomCard {
  id: number;
  name: string;
  roomNumber: string;
  capacity: number;
  pricePerNight: number;
  primaryImage: string | null;
  checkIn?: string;
  checkOut?: string;
  facilities: string[];
}

export interface ChatMessageItem {
  id: number | string;
  sender: "user" | "assistant";
  message: string;
  recommendedRooms: RecommendedRoomCard[];
  createdAt: string;
}

export interface AiChatResponse {
  sessionToken: string;
  reply: string;
  recommendedRooms: RecommendedRoomCard[];
}

export interface AiSessionHistoryResponse {
  sessionToken: string;
  messages: ChatMessageItem[];
}

export interface RoomReviewItem {
  id: number;
  rating: number;
  comment: string | null;
  guestName: string;
  createdAt: string;
}

export interface RoomReviewsResponse {
  roomId: number;
  averageRating: number | null;
  reviewCount: number;
  distribution: {
    1: number;
    2: number;
    3: number;
    4: number;
    5: number;
  };
  reviews: RoomReviewItem[];
}

export interface CreateReviewPayload {
  reservationId: number;
  rating: number;
  comment?: string;
}

export interface AdminReviewItem {
  id: number;
  rating: number;
  comment: string | null;
  isVisible: boolean;
  createdAt: string;
  guest: {
    id: number;
    name: string;
    email: string;
  };
  room: {
    id: number;
    roomNumber: string;
    name: string;
  };
  bookingCode: string;
}

export interface PromoValidationResult {
  promoId: number;
  code: string;
  name: string;
  discountType: string;
  discountValue: number;
  discountAmount: number;
  finalTotal: number;
}

export interface UserNotificationItem {
  id: number;
  category: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsResponse {
  unreadCount: number;
  items: UserNotificationItem[];
}

export interface NotificationPreferences {
  userId: number;
  enableBooking: boolean;
  enableSecurity: boolean;
  enablePromo: boolean;
  enableReport: boolean;
}

export interface UserSessionItem {
  id: number;
  deviceName: string;
  ipAddress: string | null;
  isTrusted: boolean;
  isCurrent: boolean;
  lastActiveAt: string;
  expiresAt: string;
  createdAt: string;
}

export interface LoginHistoryItem {
  id: number;
  email: string;
  ipAddress: string | null;
  userAgent: string | null;
  success: boolean;
  reason: string | null;
  createdAt: string;
}

export interface ApiKeyItem {
  id: number;
  name: string;
  keyPrefix: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  rawKey?: string;
}
