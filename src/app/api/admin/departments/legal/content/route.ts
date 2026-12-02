import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireDepartmentPermission } from "@/lib/auth";
import { hasSameOrigin } from "@/lib/request-origin";
import {
  isLegalDocumentSlug,
  LEGAL_DOCUMENTS,
  parseLegalDocumentInput,
  parseSiteFaqs,
} from "@/lib/legal-content-settings";
import {
  getLegalEditorState,
  revertLegalDocument,
  saveLegalDocument,
  saveSiteFaqs,
} from "@/lib/legal-content";

async function authorize() {
  return requireDepartmentPermission("legal:records", "legal");
}

function authErrorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (message === "Unauthorized") return NextResponse.json({ error: "Sign in with a Legal department account." }, { status: 401 });
  if (message === "Forbidden") return NextResponse.json({ error: "Only Legal department staff can edit public policies and FAQs." }, { status: 403 });
  return null;
}

export async function GET() {
  try {
    await authorize();
  } catch (error) {
    const response = authErrorResponse(error);
    if (response) return response;
    console.error("Could not authorize legal publishing access:", error);
    return NextResponse.json({ error: "Could not authorize this request." }, { status: 503 });
  }
  try {
    const content = await getLegalEditorState();
    return NextResponse.json(content, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load legal publishing content:", error);
    return NextResponse.json({ error: "Legal publishing content is temporarily unavailable." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  let actor;
  try {
    actor = await authorize();
  } catch (error) {
    const response = authErrorResponse(error);
    if (response) return response;
    console.error("Could not authorize legal publishing access:", error);
    return NextResponse.json({ error: "Could not authorize this request." }, { status: 503 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Enter a policy document or FAQ list." }, { status: 400 });
  }
  const value = body as Record<string, unknown>;
  try {
    if ("document" in value) {
      const document = parseLegalDocumentInput(value.document);
      if (!document) {
        return NextResponse.json({ error: "Check the document title, effective date, introduction, and section text." }, { status: 400 });
      }
      const published = await saveLegalDocument(document, actor.id);
      const href = LEGAL_DOCUMENTS.find((item) => item.slug === document.slug)?.href;
      if (href) revalidatePath(href);
      return NextResponse.json({ document: published }, { headers: { "Cache-Control": "no-store" } });
    }
    if ("faqs" in value) {
      const faqs = parseSiteFaqs(value.faqs);
      if (!faqs) return NextResponse.json({ error: "Add between one and twelve complete FAQ questions and answers." }, { status: 400 });
      const publishedFaqs = await saveSiteFaqs(faqs, actor.id);
      revalidatePath("/", "layout");
      return NextResponse.json({ faqs: publishedFaqs }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ error: "Enter a policy document or FAQ list." }, { status: 400 });
  } catch (error) {
    console.error("Could not publish legal content:", error);
    return NextResponse.json({ error: "Could not publish this legal content. Please try again." }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  let actor;
  try {
    actor = await authorize();
  } catch (error) {
    const response = authErrorResponse(error);
    if (response) return response;
    console.error("Could not authorize legal publishing access:", error);
    return NextResponse.json({ error: "Could not authorize this request." }, { status: 503 });
  }
  let body: { slug?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!isLegalDocumentSlug(body.slug)) {
    return NextResponse.json({ error: "Choose a known legal document." }, { status: 400 });
  }
  try {
    const changed = await revertLegalDocument(body.slug, actor.id);
    const href = LEGAL_DOCUMENTS.find((item) => item.slug === body.slug)?.href;
    if (href) revalidatePath(href);
    return NextResponse.json({ reverted: changed }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not revert the legal document:", error);
    return NextResponse.json({ error: "Could not revert this legal document." }, { status: 503 });
  }
}
