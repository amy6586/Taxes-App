import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { extractDocument } from "@/lib/services/extraction";
import { db } from "@/lib/db";
import { document } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { documentId, apiKey } = await req.json();
  if (!documentId) return NextResponse.json({ error: "documentId required" }, { status: 400 });

  const resolvedKey = apiKey || process.env.ANTHROPIC_API_KEY;
  if (!resolvedKey) {
    return NextResponse.json(
      { error: "No API key. Add your Anthropic API key in Settings." },
      { status: 400 }
    );
  }

  // Verify ownership
  const doc = await db
    .select({ id: document.id })
    .from(document)
    .where(and(eq(document.id, documentId), eq(document.userId, session.user.id)))
    .limit(1);

  if (!doc.length) return NextResponse.json({ error: "Document not found" }, { status: 404 });

  // Run extraction (async — don't await so the response returns immediately)
  extractDocument(documentId, resolvedKey).catch((err) => {
    console.error(`Extraction failed for ${documentId}:`, err.message);
  });

  return NextResponse.json({ status: "extracting" });
}
