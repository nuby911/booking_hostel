import crypto from "node:crypto";

export function generateBookingCode(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const day = String(now.getUTCDate()).padStart(2, "0");
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `HST-${year}${month}${day}-${suffix}`;
}

export function generateOrderId(bookingCode: string, attempt: number): string {
  return `PAY-${bookingCode}-${attempt}`;
}
