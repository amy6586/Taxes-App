import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { document, extraction } from "@/lib/db/schema";
import { eq, and, like, or, sql } from "drizzle-orm";
import { headers } from "next/headers";
import Anthropic from "@anthropic-ai/sdk";
import { TAX_YEAR } from "@/lib/constants";
import { formatCurrency } from "@/lib/utils/format";

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { messages } = await req.json();
  const userMessage = messages[messages.length - 1]?.content ?? "";

  // Gather relevant context from the database
  const approvedDocs = await db
    .select({
      docId: document.id,
      filename: document.originalFilename,
      status: document.status,
      documentType: extraction.documentType,
      date: extraction.date,
      vendor: extraction.vendor,
      client: extraction.client,
      grossAmount: extraction.grossAmount,
      netAmount: extraction.netAmount,
      currency: extraction.currency,
      category: extraction.category,
      paymentStatus: extraction.paymentStatus,
      invoiceNumber: extraction.invoiceNumber,
    })
    .from(document)
    .leftJoin(extraction, eq(extraction.documentId, document.id))
    .where(
      and(
        eq(document.userId, session.user.id),
        eq(document.year, TAX_YEAR),
        eq(document.status, "approved")
      )
    )
    .limit(200);

  // Build a concise summary for the AI context
  const totalRevenue = approvedDocs
    .filter((d) => d.documentType === "income_invoice")
    .reduce((s, d) => s + (d.grossAmount ?? 0), 0);

  const totalExpenses = approvedDocs
    .filter((d) => d.documentType === "expense_receipt")
    .reduce((s, d) => s + (d.grossAmount ?? 0), 0);

  const docSummary = approvedDocs
    .map(
      (d) =>
        `ID:${d.docId} | ${d.documentType ?? "unknown"} | ${d.date ?? "no-date"} | ${d.vendor ?? d.client ?? "unknown"} | ${d.grossAmount != null ? formatCurrency(d.grossAmount, d.currency ?? "EUR") : "unknown amount"} | category:${d.category ?? "uncategorized"} | payment:${d.paymentStatus ?? "unknown"}`
    )
    .join("\n");

  const systemPrompt = `You are TaxBox DE, an AI tax assistant for a German Kleinunternehmer preparing their ${TAX_YEAR} taxes.

You have access to the user's approved tax documents. Answer questions ONLY based on this data. Never invent or hallucinate information.

If you don't know something from the data, say so clearly.

FINANCIAL SUMMARY (${TAX_YEAR}):
- Total Revenue: ${formatCurrency(totalRevenue)}
- Total Expenses: ${formatCurrency(totalExpenses)}
- Estimated Profit: ${formatCurrency(totalRevenue - totalExpenses)}
- Total approved documents: ${approvedDocs.length}

APPROVED DOCUMENTS:
${docSummary || "No approved documents yet."}

When referencing specific documents, include their ID so the user can look them up.
Be concise, accurate, and helpful. Format numbers in German style when appropriate.`;

  const apiKey = req.headers.get("x-anthropic-key") || process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { response: "No Claude API key configured. Please add your API key in Settings.", citations: [] },
      { status: 200 }
    );
  }

  const client = new Anthropic({ apiKey });

  const response = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 1024,
    system: systemPrompt,
    messages: messages.map((m: any) => ({ role: m.role, content: m.content })),
  });

  const text = response.content[0].type === "text" ? response.content[0].text : "";

  // Extract cited document IDs from response
  const citations = [...text.matchAll(/ID:([a-zA-Z0-9_-]+)/g)].map((m) => m[1]);

  return NextResponse.json({ response: text, citations: [...new Set(citations)] });
}
