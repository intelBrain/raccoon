import { prisma } from "./db";
import { sendUserEmail } from "./email";

export async function notify(userId: string, title: string, body: string, channel = "in-app") {
  const notification = await prisma.notification.create({ data: { userId, title, body, channel } });
  if (channel === "email" || channel === "both") {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    if (user?.email) {
      await sendUserEmail({
        to: user.email,
        subject: title,
        text: body,
        cta: { label: "Open Raccoon", href: process.env.APP_URL || "http://127.0.0.1:3000" },
      });
    }
  }
  return notification;
}

export async function notifyEmail(userId: string, title: string, body: string) {
  return notify(userId, title, body, "email");
}
