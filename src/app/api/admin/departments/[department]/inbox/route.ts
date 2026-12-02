import { NextRequest, NextResponse } from "next/server";
import { requireDepartmentPermission } from "@/lib/auth";
import { isDepartmentId } from "@/lib/department-types";
import { hasSameOrigin } from "@/lib/request-origin";
import { prisma } from "@/lib/db";

async function authorize(department: string) {
  if (!isDepartmentId(department)) return { response: NextResponse.json({ error: "Not found." }, { status: 404 }) };
  try {
    await requireDepartmentPermission("departments:inbox:read", department);
    return {};
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not authorize this request.";
    return {
      response: NextResponse.json(
        { error: message },
        { status: message === "Unauthorized" ? 401 : message === "Forbidden" ? 403 : 503 },
      ),
    };
  }
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ department: string }> },
) {
  const { department } = await context.params;
  const authorization = await authorize(department);
  if (authorization.response) return authorization.response;
  try {
    const messages = await prisma.departmentInboxMessage.findMany({
      where: { department },
      select: {
        id: true,
        fromAddress: true,
        senderName: true,
        subject: true,
        text: true,
        receivedAt: true,
        readAt: true,
      },
      orderBy: { receivedAt: "desc" },
      take: 100,
    });
    return NextResponse.json({ messages }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load the department inbox:", error);
    return NextResponse.json({ error: "The department inbox is temporarily unavailable." }, { status: 503 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ department: string }> },
) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  const { department } = await context.params;
  const authorization = await authorize(department);
  if (authorization.response) return authorization.response;

  let body: { messageId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const messageId = typeof body.messageId === "string" ? body.messageId : "";
  if (!messageId) return NextResponse.json({ error: "A message ID is required." }, { status: 400 });

  try {
    const result = await prisma.departmentInboxMessage.updateMany({
      where: { id: messageId, department, readAt: null },
      data: { readAt: new Date() },
    });
    if (result.count === 0) {
      const message = await prisma.departmentInboxMessage.findFirst({
        where: { id: messageId, department },
        select: { id: true },
      });
      if (!message) return NextResponse.json({ error: "Message not found." }, { status: 404 });
    }
    return NextResponse.json({ updated: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not update the department inbox message:", error);
    return NextResponse.json({ error: "Could not update the message." }, { status: 503 });
  }
}
