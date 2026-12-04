import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { departmentForInboxAddress, verifyInboundEmailSignature } from "@/lib/inbound-email";
import { normalizeEmail } from "@/lib/email-policy";

const MAX_BODY_BYTES = 512 * 1024;
const MAX_TEXT_LENGTH = 200_000;

async function readLimitedBody(request: NextRequest) {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new Error("EMAIL_BODY_TOO_LARGE");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export async function POST(request: NextRequest) {
  const secret = process.env.INBOUND_EMAIL_SECRET || "";
  if (secret.length < 32) {
    return NextResponse.json({ error: "Inbound email is not configured." }, { status: 503 });
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return NextResponse.json({ error: "Inbound email requires a JSON payload." }, { status: 415 });
  }
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Email payload is too large." }, { status: 413 });
  }

  let rawBody: string;
  try {
    rawBody = await readLimitedBody(request);
  } catch (error) {
    if (error instanceof Error && error.message === "EMAIL_BODY_TOO_LARGE") {
      return NextResponse.json({ error: "Email payload is too large." }, { status: 413 });
    }
    console.error("Could not read the inbound email payload:", error);
    return NextResponse.json({ error: "Could not read inbound email." }, { status: 400 });
  }
  const timestamp = request.headers.get("x-raccoon-timestamp") || "";
  const signature = request.headers.get("x-raccoon-signature") || "";
  if (!verifyInboundEmailSignature(rawBody, timestamp, signature, secret)) {
    return NextResponse.json({ error: "Invalid or expired email signature." }, { status: 401 });
  }

  let body: {
    to?: unknown;
    from?: unknown;
    senderName?: unknown;
    subject?: unknown;
    text?: unknown;
    providerMessageId?: unknown;
  };
  try {
    body = JSON.parse(rawBody);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid email payload." }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "Invalid email payload." }, { status: 400 });
  }

  const emailDomain = process.env.RACCOON_EMAIL_DOMAIN || "raccoon.com";
  const toAddress = normalizeEmail(body.to);
  const fromAddress = normalizeEmail(body.from);
  const department = departmentForInboxAddress(toAddress, emailDomain);
  const mailbox = !department && toAddress
    ? await prisma.raccoonMailbox.findUnique({ where: { address: toAddress }, select: { id: true, userId: true } })
    : null;
  const senderName = typeof body.senderName === "string" ? body.senderName.trim() : "";
  const subject = typeof body.subject === "string" ? body.subject.trim() : "";
  const text = typeof body.text === "string" ? body.text : "";
  const providerMessageId = typeof body.providerMessageId === "string" ? body.providerMessageId.trim() : "";
  if (
    !toAddress ||
    !fromAddress ||
    (!department && !mailbox) ||
    !subject ||
    subject.length > 200 ||
    senderName.length > 160 ||
    !text.trim() ||
    text.length > MAX_TEXT_LENGTH ||
    !providerMessageId ||
    providerMessageId.length > 200
  ) {
    return NextResponse.json({ error: "Email payload fields are invalid or the recipient is not a Raccoon inbox." }, { status: 400 });
  }

  if (mailbox) {
    const preview = text.trim().slice(0, 2000);
    try {
      const duplicate = await prisma.auditLog.findFirst({
        where: { action: "mailbox.email.received", entityId: mailbox.id, metadata: { contains: providerMessageId } },
        select: { id: true },
      });
      if (duplicate) return NextResponse.json({ received: true, duplicate: true }, { headers: { "Cache-Control": "no-store" } });
      const message = await prisma.$transaction(async (transaction) => {
        const received = await transaction.notification.create({
          data: { userId: mailbox.userId, channel: "email", title: subject, body: preview },
          select: { id: true },
        });
        await transaction.auditLog.create({
          data: {
            action: "mailbox.email.received",
            entity: "RaccoonMailbox",
            entityId: mailbox.id,
            userId: mailbox.userId,
            metadata: JSON.stringify({ providerMessageId }),
          },
        });
        return received;
      });
      return NextResponse.json({ received: true, id: message.id }, { status: 201, headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      console.error("Could not store mailbox email:", error);
      return NextResponse.json({ error: "Could not store inbound email." }, { status: 503 });
    }
  }

  if (!department) {
    return NextResponse.json({ error: "Email payload fields are invalid or the recipient is not a Raccoon inbox." }, { status: 400 });
  }

  try {
    const message = await prisma.$transaction(async (transaction) => {
      const received = await transaction.departmentInboxMessage.create({
        data: {
          department,
          toAddress,
          fromAddress,
          senderName: senderName || null,
          subject,
          text,
          providerMessageId,
        },
        select: { id: true },
      });
      await transaction.auditLog.create({
        data: {
          action: "department.email.received",
          entity: "DepartmentInboxMessage",
          entityId: received.id,
          metadata: JSON.stringify({ department }),
        },
      });
      return received;
    });
    return NextResponse.json({ received: true, id: message.id }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" && providerMessageId) {
      return NextResponse.json({ received: true, duplicate: true }, { headers: { "Cache-Control": "no-store" } });
    }
    console.error("Could not store inbound email:", error);
    return NextResponse.json({ error: "Could not store inbound email." }, { status: 503 });
  }
}
