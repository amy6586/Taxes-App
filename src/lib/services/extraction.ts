import Anthropic from "@anthropic-ai/sdk";
import { db } from "@/lib/db";
import { document, extraction } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { generateId } from "@/lib/utils/id";
import fs from "fs/promises";
import path from "path";

const EXPENSE_CATEGORIES = [
  "revenue", "software", "ai_subscriptions", "office_supplies",
  "computer_equipment", "travel", "hotels", "meals", "transportation",
  "education", "books", "professional_services", "insurance",
  "phone", "internet", "bank_fees", "marketing", "office_rent",
  "coworking", "utilities", "other",
];

const EXTRACTION_PROMPT = `You are a German tax document extraction specialist for a Kleinunternehmer.

Analyze this document and extract all tax-relevant information. Return ONLY valid JSON matching the schema below.

Rules:
- NEVER invent or hallucinate values. If a field cannot be determined from the document, set it to null.
- For German documents: VAT (Mehrwertsteuer/MwSt) is typically 19% or 7% or 0% (Kleinunternehmer).
- Amounts should be numbers (no currency symbols).
- Dates must be ISO format: YYYY-MM-DD.
- confidence: 0.0–1.0 for the overall extraction quality.
- warnings: list any issues, ambiguities, or missing required fields.

Return this exact JSON structure:
{
  "documentType": "income_invoice" | "expense_receipt" | "bank_statement" | "credit_card_statement" | "paypal_statement" | "contract" | "unknown",
  "documentTypeConfidence": 0.0-1.0,
  "date": "YYYY-MM-DD or null",
  "invoiceNumber": "string or null",
  "vendor": "company/person that issued this document or null",
  "client": "recipient of invoice (your company) or null",
  "grossAmount": number or null,
  "netAmount": number or null,
  "vatAmount": number or null,
  "vatRate": number or null,
  "currency": "EUR" | "USD" | "GBP" | etc,
  "paymentStatus": "paid" | "unpaid" | "partial" | "unknown",
  "paymentMethod": "bank_transfer" | "credit_card" | "paypal" | "stripe" | "wise" | "cash" | "unknown",
  "category": one of: ${EXPENSE_CATEGORIES.join(", ")},
  "subcategory": "string or null",
  "categoryConfidence": 0.0-1.0,
  "confidence": 0.0-1.0,
  "warnings": ["array of warning strings"],
  "reasoning": "brief explanation of your classification decisions"
}`;

export interface ExtractionResult {
  documentType: string | null;
  documentTypeConfidence: number | null;
  date: string | null;
  invoiceNumber: string | null;
  vendor: string | null;
  client: string | null;
  grossAmount: number | null;
  netAmount: number | null;
  vatAmount: number | null;
  vatRate: number | null;
  currency: string | null;
  paymentStatus: string | null;
  paymentMethod: string | null;
  category: string | null;
  subcategory: string | null;
  categoryConfidence: number | null;
  confidence: number | null;
  warnings: string[];
  reasoning: string | null;
}

async function readFileAsBase64(filePath: string): Promise<{ base64: string; mediaType: string }> {
  const buffer = await fs.readFile(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mediaTypeMap: Record<string, string> = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
  };
  return {
    base64: buffer.toString("base64"),
    mediaType: mediaTypeMap[ext] || "application/pdf",
  };
}

async function extractWithClaude(
  filePath: string,
  mimeType: string,
  apiKey: string
): Promise<ExtractionResult> {
  const client = new Anthropic({ apiKey });
  const { base64, mediaType } = await readFileAsBase64(filePath);

  // Claude supports PDF and images natively
  const isImage = mediaType.startsWith("image/");
  const isPdf = mediaType === "application/pdf";

  if (!isImage && !isPdf) {
    return {
      documentType: "unknown",
      documentTypeConfidence: 0,
      date: null,
      invoiceNumber: null,
      vendor: null,
      client: null,
      grossAmount: null,
      netAmount: null,
      vatAmount: null,
      vatRate: null,
      currency: "EUR",
      paymentStatus: "unknown",
      paymentMethod: "unknown",
      category: "other",
      subcategory: null,
      categoryConfidence: 0,
      confidence: 0,
      warnings: [`Unsupported file type: ${mediaType}. Only PDF and images are supported for AI extraction.`],
      reasoning: "Cannot extract from this file type.",
    };
  }

  const contentBlock: any = isPdf
    ? {
        type: "document",
        source: {
          type: "base64",
          media_type: "application/pdf",
          data: base64,
        },
      }
    : {
        type: "image",
        source: {
          type: "base64",
          media_type: mediaType,
          data: base64,
        },
      };

  const response = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 2048,
    messages: [
      {
        role: "user",
        content: [
          contentBlock,
          {
            type: "text",
            text: EXTRACTION_PROMPT,
          },
        ],
      },
    ],
  });

  const text = response.content[0].type === "text" ? response.content[0].text : "";

  // Parse JSON from Claude's response
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("Claude did not return valid JSON");
  }

  const parsed = JSON.parse(jsonMatch[0]);

  return {
    documentType: parsed.documentType ?? null,
    documentTypeConfidence: parsed.documentTypeConfidence ?? null,
    date: parsed.date ?? null,
    invoiceNumber: parsed.invoiceNumber ?? null,
    vendor: parsed.vendor ?? null,
    client: parsed.client ?? null,
    grossAmount: parsed.grossAmount ?? null,
    netAmount: parsed.netAmount ?? null,
    vatAmount: parsed.vatAmount ?? null,
    vatRate: parsed.vatRate ?? null,
    currency: parsed.currency ?? "EUR",
    paymentStatus: parsed.paymentStatus ?? "unknown",
    paymentMethod: parsed.paymentMethod ?? "unknown",
    category: parsed.category ?? "other",
    subcategory: parsed.subcategory ?? null,
    categoryConfidence: parsed.categoryConfidence ?? null,
    confidence: parsed.confidence ?? null,
    warnings: Array.isArray(parsed.warnings) ? parsed.warnings : [],
    reasoning: parsed.reasoning ?? null,
  };
}

export async function extractDocument(documentId: string, apiKey: string): Promise<void> {
  // Mark as extracting
  await db
    .update(document)
    .set({ status: "extracting", updatedAt: new Date() })
    .where(eq(document.id, documentId));

  const docs = await db
    .select()
    .from(document)
    .where(eq(document.id, documentId))
    .limit(1);

  if (!docs.length) throw new Error("Document not found");
  const doc = docs[0];

  try {
    const result = await extractWithClaude(doc.filePath, doc.mimeType ?? "application/pdf", apiKey);

    // Generate renamed filename based on extraction
    const ext = path.extname(doc.originalFilename);
    const dateStr = result.date?.replace(/-/g, "-") ?? "unknown-date";
    const vendor = (result.vendor ?? "unknown-vendor").replace(/[^a-zA-Z0-9]/g, "-").slice(0, 30);
    const amount = result.grossAmount != null ? result.grossAmount.toFixed(2) : "0.00";
    const category = result.category ?? "other";
    const newStoredFilename = `${dateStr}_${vendor}_${amount}_${category}${ext}`;

    // Upsert extraction
    const existingExtraction = await db
      .select({ id: extraction.id })
      .from(extraction)
      .where(eq(extraction.documentId, documentId))
      .limit(1);

    if (existingExtraction.length) {
      await db
        .update(extraction)
        .set({
          ...result,
          warnings: JSON.stringify(result.warnings),
          rawExtraction: JSON.stringify(result),
          updatedAt: new Date(),
        })
        .where(eq(extraction.documentId, documentId));
    } else {
      await db.insert(extraction).values({
        id: generateId("ext"),
        documentId,
        userId: doc.userId,
        ...result,
        warnings: JSON.stringify(result.warnings),
        rawExtraction: JSON.stringify(result),
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    // Move document to review status with renamed file
    await db
      .update(document)
      .set({
        status: "review",
        storedFilename: newStoredFilename,
        updatedAt: new Date(),
      })
      .where(eq(document.id, documentId));
  } catch (err: any) {
    // Mark as pending again with error note in extraction
    await db
      .update(document)
      .set({ status: "pending", updatedAt: new Date() })
      .where(eq(document.id, documentId));

    const existingExtraction = await db
      .select({ id: extraction.id })
      .from(extraction)
      .where(eq(extraction.documentId, documentId))
      .limit(1);

    const errorData = {
      documentType: null,
      documentTypeConfidence: null,
      date: null,
      invoiceNumber: null,
      vendor: null,
      client: null,
      grossAmount: null,
      netAmount: null,
      vatAmount: null,
      vatRate: null,
      currency: "EUR",
      paymentStatus: null,
      paymentMethod: null,
      category: null,
      subcategory: null,
      categoryConfidence: null,
      confidence: 0,
      warnings: JSON.stringify([`Extraction failed: ${err.message}`]),
      reasoning: null,
      rawExtraction: null,
    };

    if (existingExtraction.length) {
      await db
        .update(extraction)
        .set({ ...errorData, updatedAt: new Date() })
        .where(eq(extraction.documentId, documentId));
    } else {
      await db.insert(extraction).values({
        id: generateId("ext"),
        documentId,
        userId: doc.userId,
        ...errorData,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    throw err;
  }
}
