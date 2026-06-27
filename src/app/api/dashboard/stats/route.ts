import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { document, extraction } from "@/lib/db/schema";
import { eq, and, sql, sum } from "drizzle-orm";
import { headers } from "next/headers";
import { TAX_YEAR } from "@/lib/constants";

export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = session.user.id;
  const year = parseInt(new URL(req.url).searchParams.get("year") || String(TAX_YEAR));

  // Document counts by status
  const docCounts = await db
    .select({
      status: document.status,
      count: sql<number>`count(*)`,
    })
    .from(document)
    .where(and(eq(document.userId, userId), eq(document.year, year)))
    .groupBy(document.status);

  // Revenue and expense totals from approved documents
  const financials = await db
    .select({
      documentType: extraction.documentType,
      totalGross: sql<number>`sum(${extraction.grossAmount})`,
      totalNet: sql<number>`sum(${extraction.netAmount})`,
      currency: extraction.currency,
    })
    .from(extraction)
    .innerJoin(document, eq(document.id, extraction.documentId))
    .where(
      and(
        eq(document.userId, userId),
        eq(document.year, year),
        eq(document.status, "approved")
      )
    )
    .groupBy(extraction.documentType, extraction.currency);

  // Category breakdown for expenses
  const categoryBreakdown = await db
    .select({
      category: extraction.category,
      total: sql<number>`sum(${extraction.grossAmount})`,
      count: sql<number>`count(*)`,
    })
    .from(extraction)
    .innerJoin(document, eq(document.id, extraction.documentId))
    .where(
      and(
        eq(document.userId, userId),
        eq(document.year, year),
        eq(document.status, "approved"),
        sql`${extraction.documentType} = 'expense_receipt'`
      )
    )
    .groupBy(extraction.category);

  // Monthly breakdown
  const monthly = await db
    .select({
      month: sql<string>`substr(${extraction.date}, 1, 7)`,
      documentType: extraction.documentType,
      total: sql<number>`sum(${extraction.grossAmount})`,
    })
    .from(extraction)
    .innerJoin(document, eq(document.id, extraction.documentId))
    .where(
      and(
        eq(document.userId, userId),
        eq(document.year, year),
        eq(document.status, "approved")
      )
    )
    .groupBy(sql`substr(${extraction.date}, 1, 7)`, extraction.documentType);

  // Duplicate count
  const duplicates = await db
    .select({ count: sql<number>`count(*)` })
    .from(document)
    .where(and(eq(document.userId, userId), eq(document.isDuplicate, true)));

  const statusMap = Object.fromEntries(docCounts.map((r) => [r.status, r.count]));

  let totalRevenue = 0;
  let totalExpenses = 0;

  for (const f of financials) {
    if (f.documentType === "income_invoice") totalRevenue += f.totalGross ?? 0;
    else if (f.documentType === "expense_receipt") totalExpenses += f.totalGross ?? 0;
  }

  return NextResponse.json({
    year,
    documents: {
      total: Object.values(statusMap).reduce((a, b) => a + b, 0),
      pending: statusMap.pending ?? 0,
      extracting: statusMap.extracting ?? 0,
      review: statusMap.review ?? 0,
      approved: statusMap.approved ?? 0,
      rejected: statusMap.rejected ?? 0,
    },
    financials: {
      totalRevenue,
      totalExpenses,
      estimatedProfit: totalRevenue - totalExpenses,
    },
    categoryBreakdown,
    monthly,
    duplicates: duplicates[0].count,
  });
}
