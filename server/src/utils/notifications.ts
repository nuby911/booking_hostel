import type { PrismaClient } from "@prisma/client";

export type NotificationCategory = "booking" | "security" | "promo" | "report" | "sistem";

export async function sendUserNotification(
  prisma: PrismaClient,
  input: {
    userId: number;
    category: NotificationCategory;
    title: string;
    message: string;
  }
): Promise<void> {
  try {
    const pref = await prisma.notificationPreference.findUnique({
      where: { userId: input.userId },
    });

    if (pref) {
      if (input.category === "booking" && !pref.enableBooking) return;
      if (input.category === "security" && !pref.enableSecurity) return;
      if (input.category === "promo" && !pref.enablePromo) return;
      if (input.category === "report" && !pref.enableReport) return;
    }

    await prisma.notification.create({
      data: {
        userId: input.userId,
        category: input.category,
        title: input.title,
        message: input.message,
      },
    });
  } catch (err) {
    console.error("[Notifications] Gagal menyimpan notifikasi:", err);
  }
}
