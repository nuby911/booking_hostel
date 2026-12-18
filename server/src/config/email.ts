import type { PrismaClient } from "@prisma/client";
import nodemailer, { type Transporter } from "nodemailer";
import { env, getClientOrigins } from "./env";
import { formatUtcDate } from "../utils/date";

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailSendResult {
  delivered: boolean;
  provider: "smtp" | "resend" | "dev_console";
  messageId?: string;
}

export interface EmailGateway {
  isConfigured(): boolean;
  sendEmail(payload: EmailPayload): Promise<EmailSendResult>;
}

const RESEND_ENDPOINT = "https://api.resend.com/emails";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatRupiahId(amount: number): string {
  return `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(amount))}`;
}

function formatDateId(dateStr: string): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  if (!year || !month || !day) return dateStr;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function formatPaymentMethodLabel(method: string | null | undefined): string {
  if (!method) return "Pembayaran Online";
  const map: Record<string, string> = {
    bank_transfer: "Transfer Bank",
    echannel: "Mandiri Bill",
    qris: "QRIS",
    gopay: "GoPay",
    shopeepay: "ShopeePay",
    credit_card: "Kartu Kredit",
    cstore: "Gerai Retail",
    bca_va: "BCA VA",
    bni_va: "BNI VA",
    bri_va: "BRI VA",
    permata_va: "Permata VA",
  };
  return map[method.toLowerCase()] ?? method.replace(/_/g, " ").toUpperCase();
}

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:24px;background-color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0A0A0A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#FFFFFF;border:1px solid #E5E7EB;border-radius:12px;">
    <tr>
      <td style="padding:24px 28px;border-bottom:1px solid #E5E7EB;">
        <span style="font-size:18px;font-weight:700;letter-spacing:-0.02em;color:#0A0A0A;">HOSTELIA</span>
        <span style="display:inline-block;width:8px;height:8px;border-radius:999px;background-color:#2563EB;margin-left:6px;vertical-align:middle;"></span>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        ${bodyHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:18px 28px;border-top:1px solid #E5E7EB;background-color:#F8FAFC;font-size:12px;color:#525252;">
        Email ini dikirim secara otomatis oleh sistem HOSTELIA. Mohon tidak membalas langsung email ini.
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildPasswordResetEmail(params: {
  name: string;
  resetUrl: string;
  expiresMinutes: number;
}): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(params.name);
  const safeUrl = escapeHtml(params.resetUrl);
  const subject = "Reset Password Akun HOSTELIA";

  const html = wrapEmailLayout(
    subject,
    `
      <h1 style="margin:0 0 12px;font-size:20px;line-height:28px;color:#0A0A0A;">Reset Password</h1>
      <p style="margin:0 0 14px;font-size:14px;line-height:22px;color:#525252;">
        Halo <strong style="color:#0A0A0A;">${safeName}</strong>, kami menerima permintaan untuk mengatur ulang password akun HOSTELIA Anda.
      </p>
      <p style="margin:0 0 22px;font-size:14px;line-height:22px;color:#525252;">
        Klik tombol di bawah ini untuk membuat password baru. Tautan berlaku selama <strong style="color:#0A0A0A;">${params.expiresMinutes} menit</strong> dan hanya dapat digunakan satu kali.
      </p>
      <p style="margin:0 0 24px;">
        <a href="${safeUrl}" style="display:inline-block;padding:12px 22px;background-color:#2563EB;color:#FFFFFF;font-size:14px;font-weight:600;text-decoration:none;border-radius:8px;">
          Atur Password Baru
        </a>
      </p>
      <p style="margin:0 0 8px;font-size:12px;line-height:18px;color:#525252;">
        Jika tombol tidak berfungsi, salin tautan berikut ke browser Anda:
      </p>
      <p style="margin:0 0 16px;font-size:12px;line-height:18px;word-break:break-all;color:#2563EB;">
        ${safeUrl}
      </p>
      <p style="margin:0;font-size:12px;line-height:18px;color:#525252;">
        Jika Anda tidak merasa meminta reset password, abaikan email ini. Password akun Anda tetap aman.
      </p>
    `
  );

  const text = [
    `Halo ${params.name},`,
    "",
    "Kami menerima permintaan reset password untuk akun HOSTELIA Anda.",
    `Buka tautan berikut dalam ${params.expiresMinutes} menit (hanya berlaku 1 kali):`,
    params.resetUrl,
    "",
    "Jika Anda tidak meminta reset password, abaikan email ini.",
  ].join("\n");

  return { subject, html, text };
}

export function buildPasswordChangedEmail(params: {
  name: string;
  loginUrl: string;
}): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(params.name);
  const safeUrl = escapeHtml(params.loginUrl);
  const subject = "Password Akun HOSTELIA Berhasil Diperbarui";

  const html = wrapEmailLayout(
    subject,
    `
      <h1 style="margin:0 0 12px;font-size:20px;line-height:28px;color:#0A0A0A;">Password Diperbarui</h1>
      <p style="margin:0 0 18px;font-size:14px;line-height:22px;color:#525252;">
        Halo <strong style="color:#0A0A0A;">${safeName}</strong>, password akun HOSTELIA Anda telah berhasil diubah. Anda sekarang dapat masuk menggunakan password baru.
      </p>
      <p style="margin:0 0 18px;">
        <a href="${safeUrl}" style="display:inline-block;padding:12px 22px;background-color:#2563EB;color:#FFFFFF;font-size:14px;font-weight:600;text-decoration:none;border-radius:8px;">
          Masuk ke HOSTELIA
        </a>
      </p>
      <p style="margin:0;font-size:12px;line-height:18px;color:#525252;">
        Jika Anda tidak melakukan perubahan ini, segera hubungi tim HOSTELIA.
      </p>
    `
  );

  const text = [
    `Halo ${params.name},`,
    "",
    "Password akun HOSTELIA Anda telah berhasil diperbarui.",
    `Masuk di: ${params.loginUrl}`,
    "",
    "Jika Anda tidak melakukan perubahan ini, segera hubungi tim HOSTELIA.",
  ].join("\n");

  return { subject, html, text };
}

export function buildBookingETicketEmail(params: {
  guestName: string;
  bookingCode: string;
  roomNumber: string;
  roomName: string;
  checkIn: string;
  checkOut: string;
  totalNights: number;
  guestCount: number;
  totalPrice: number;
  paymentMethod: string | null;
  invoiceUrl: string;
  hostelName: string;
  hostelAddress: string;
  hostelPhone: string;
  checkinTime: string;
  checkoutTime: string;
}): { subject: string; html: string; text: string } {
  const safeGuestName = escapeHtml(params.guestName);
  const safeBookingCode = escapeHtml(params.bookingCode);
  const safeRoom = escapeHtml(`#${params.roomNumber} — ${params.roomName}`);
  const safeCheckIn = escapeHtml(formatDateId(params.checkIn));
  const safeCheckOut = escapeHtml(formatDateId(params.checkOut));
  const safePaymentMethod = escapeHtml(
    formatPaymentMethodLabel(params.paymentMethod)
  );
  const safeTotal = escapeHtml(formatRupiahId(params.totalPrice));
  const safeInvoiceUrl = escapeHtml(params.invoiceUrl);
  const safeHostelName = escapeHtml(params.hostelName);
  const safeHostelAddress = escapeHtml(params.hostelAddress);
  const safeHostelPhone = escapeHtml(params.hostelPhone);
  const safeCheckinTime = escapeHtml(params.checkinTime);
  const safeCheckoutTime = escapeHtml(params.checkoutTime);

  const subject = `E-Tiket & Invoice HOSTELIA — ${params.bookingCode}`;

  const html = wrapEmailLayout(
    subject,
    `
      <p style="margin:0 0 6px;font-size:12px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#15803D;">
        Pembayaran Lunas
      </p>
      <h1 style="margin:0 0 12px;font-size:20px;line-height:28px;color:#0A0A0A;">E-Tiket Reservasi Anda</h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:22px;color:#525252;">
        Halo <strong style="color:#0A0A0A;">${safeGuestName}</strong>, pembayaran reservasi Anda di <strong style="color:#0A0A0A;">${safeHostelName}</strong> telah kami terima. Tunjukkan kode booking berikut saat check-in.
      </p>

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 20px;border:1px solid #E5E7EB;border-radius:8px;background-color:#F8FAFC;">
        <tr>
          <td style="padding:14px 16px;border-bottom:1px solid #E5E7EB;font-size:12px;color:#525252;">Kode Booking</td>
          <td style="padding:14px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;font-weight:700;color:#0A0A0A;text-align:right;">${safeBookingCode}</td>
        </tr>
        <tr>
          <td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:13px;color:#525252;">Kamar</td>
          <td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:13px;font-weight:600;color:#0A0A0A;text-align:right;">${safeRoom}</td>
        </tr>
        <tr>
          <td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:13px;color:#525252;">Check-in</td>
          <td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:13px;color:#0A0A0A;text-align:right;">${safeCheckIn} (${safeCheckinTime})</td>
        </tr>
        <tr>
          <td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:13px;color:#525252;">Check-out</td>
          <td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:13px;color:#0A0A0A;text-align:right;">${safeCheckOut} (${safeCheckoutTime})</td>
        </tr>
        <tr>
          <td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:13px;color:#525252;">Durasi &amp; Tamu</td>
          <td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:13px;color:#0A0A0A;text-align:right;">${params.totalNights} malam · ${params.guestCount} tamu</td>
        </tr>
        <tr>
          <td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:13px;color:#525252;">Metode Bayar</td>
          <td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:13px;color:#0A0A0A;text-align:right;">${safePaymentMethod}</td>
        </tr>
        <tr>
          <td style="padding:12px 16px;font-size:14px;font-weight:700;color:#0A0A0A;">Total Dibayar</td>
          <td style="padding:12px 16px;font-size:15px;font-weight:700;color:#2563EB;text-align:right;">${safeTotal}</td>
        </tr>
      </table>

      <p style="margin:0 0 20px;">
        <a href="${safeInvoiceUrl}" style="display:inline-block;padding:12px 22px;background-color:#2563EB;color:#FFFFFF;font-size:14px;font-weight:600;text-decoration:none;border-radius:8px;">
          Lihat &amp; Cetak Invoice
        </a>
      </p>

      <p style="margin:0;font-size:12px;line-height:18px;color:#525252;">
        <strong style="color:#0A0A0A;">Lokasi:</strong> ${safeHostelAddress}<br />
        <strong style="color:#0A0A0A;">Kontak:</strong> ${safeHostelPhone}
      </p>
    `
  );

  const text = [
    `E-TIKET RESERVASI ${params.hostelName}`,
    "Status: PEMBAYARAN LUNAS",
    "",
    `Halo ${params.guestName},`,
    `Kode Booking : ${params.bookingCode}`,
    `Kamar        : #${params.roomNumber} - ${params.roomName}`,
    `Check-in     : ${formatDateId(params.checkIn)} (${params.checkinTime})`,
    `Check-out    : ${formatDateId(params.checkOut)} (${params.checkoutTime})`,
    `Durasi/Tamu  : ${params.totalNights} malam / ${params.guestCount} tamu`,
    `Metode Bayar : ${formatPaymentMethodLabel(params.paymentMethod)}`,
    `Total Bayar  : ${formatRupiahId(params.totalPrice)}`,
    "",
    `Lihat & cetak invoice: ${params.invoiceUrl}`,
    `Lokasi: ${params.hostelAddress} (${params.hostelPhone})`,
  ].join("\n");

  return { subject, html, text };
}

export function createEmailGateway(): EmailGateway {
  let cachedTransporter: Transporter | null = null;

  const hasSmtp = (): boolean =>
    Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);

  const getSmtpTransporter = (): Transporter => {
    if (!cachedTransporter) {
      cachedTransporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth: {
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
        },
      });
    }
    return cachedTransporter;
  };

  return {
    isConfigured(): boolean {
      return hasSmtp() || Boolean(env.RESEND_API_KEY);
    },

    async sendEmail(payload: EmailPayload): Promise<EmailSendResult> {
      if (env.NODE_ENV === "test") {
        return {
          delivered: false,
          provider: "dev_console",
        };
      }

      if (hasSmtp()) {
        const from = env.EMAIL_FROM.includes("onboarding@resend.dev")
          ? `HOSTELIA <${env.SMTP_USER}>`
          : env.EMAIL_FROM;
        const info = await getSmtpTransporter().sendMail({
          from,
          to: payload.to,
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
        });
        return {
          delivered: true,
          provider: "smtp",
          messageId: info.messageId,
        };
      }

      const apiKey = env.RESEND_API_KEY;
      const from = env.EMAIL_FROM;

      if (!apiKey) {
        console.info(
          `[EMAIL:DEV] To: ${payload.to} | Subject: ${payload.subject}\n${payload.text}`
        );
        return {
          delivered: false,
          provider: "dev_console",
        };
      }

      const response = await fetch(RESEND_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [payload.to],
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
        }),
      });

      const body = (await response.json().catch(() => null)) as
        | { id?: string; message?: string }
        | null;

      if (!response.ok) {
        throw new Error(
          body?.message ||
            `Gagal mengirim email melalui Resend (HTTP ${response.status})`
        );
      }

      return {
        delivered: true,
        provider: "resend",
        messageId: body?.id,
      };
    },
  };
}

export async function sendReservationETicketEmail(
  prisma: PrismaClient,
  emailGateway: EmailGateway,
  reservationId: number,
  paymentMethodOverride?: string | null
): Promise<{ sentTo: string; result: EmailSendResult } | null> {
  const [reservation, hostelSetting] = await Promise.all([
    prisma.reservation.findUnique({
      where: { id: reservationId },
      include: {
        user: true,
        room: true,
        payments: true,
      },
    }),
    prisma.hostelSetting.findUnique({ where: { id: 1 } }),
  ]);

  if (!reservation || !reservation.user || !reservation.room) {
    return null;
  }

  const paidPayment =
    reservation.payments?.find((p) => p.status === "paid") ??
    reservation.payments?.[0] ??
    null;

  const primaryOrigin =
    getClientOrigins()[0]?.replace(/\/$/, "") ?? "http://localhost:5180";
  const invoiceUrl = `${primaryOrigin}/invoice/${encodeURIComponent(
    reservation.bookingCode
  )}`;

  const template = buildBookingETicketEmail({
    guestName: reservation.user.name,
    bookingCode: reservation.bookingCode,
    roomNumber: reservation.room.roomNumber,
    roomName: reservation.room.name,
    checkIn: formatUtcDate(reservation.checkIn),
    checkOut: formatUtcDate(reservation.checkOut),
    totalNights: reservation.totalNights,
    guestCount: reservation.guestCount,
    totalPrice: Number(reservation.totalPrice),
    paymentMethod: paymentMethodOverride ?? paidPayment?.paymentMethod ?? null,
    invoiceUrl,
    hostelName: hostelSetting?.hostelName ?? "HOSTELIA",
    hostelAddress: hostelSetting?.address ?? "Jl. Diponegoro No. 48, Bandung",
    hostelPhone: hostelSetting?.phone ?? "022-87654321",
    checkinTime: hostelSetting?.checkinTime ?? "14:00",
    checkoutTime: hostelSetting?.checkoutTime ?? "12:00",
  });

  const result = await emailGateway.sendEmail({
    to: reservation.user.email,
    ...template,
  });

  return {
    sentTo: reservation.user.email,
    result,
  };
}
