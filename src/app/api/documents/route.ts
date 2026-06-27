import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { document, extraction } from "@/lib/db/schema";
import { eq, and, desc, like, or, sql } from "drizzle-orm";
import { headers } from "next/headers";

export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const year = searchParams.get("year");
  const search = searchParams.get("search");
  const page = parseInt(searchParams.get("page") || "1");
  const limit = parseInt(searchParams.get("limit") || "50");
  const offset = (page - 1) * limit;

  const conditions = [eq(document.userId, session.user.id)];

  if (status && status !== "all") conditions.push(eq(document.status, status));
  if (year) conditions.push(eq(document.year, parseInt(year)));
  if (search) {
    conditions.push(
      or(
        like(document.originalFilename, `%${search}%`),
        like(document.sourceRef, `%${search}%`)
      )!
    );
  }

  const docs = await db
    .select({
      document,
      extraction: {
        id: extraction.id,
        documentType: extraction.documentType,
        date: extraction.date,
        vendor: extraction.vendor,
        client: extraction.client,
        grossAmount: extraction.grossAmount,
        currency: extraction.currency,
        category: extraction.category,
        confidence: extraction.confidence,
        warnings: extraction.warnings,
        paymentStatus: extraction.paymentStatus,
      },
    })
    .from(document)
    .leftJoin(extraction, eq(extraction.documentId, document.id))
    .where(and(...conditions))
    .orderBy(desc(document.createdAt))
    .limit(limit)
    .offset(offset);

  const total = await db
    .select({ count: sql<number>`count(*)` })
    .from(document)
    .where(and(...conditions));

  return NextResponse.json({
    documents: docs,
    total: total[0].count,
    page,
    limit,
  });
}
