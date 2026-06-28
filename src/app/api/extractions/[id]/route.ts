import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { document, extraction } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";

const UpdateSchema = z.object({
  documentType: z.string().nullable().optional(),
  date: z.string().nullable().optional(),
  invoiceNumber: z.string().nullable().optional(),
  vendor: z.string().nullable().optional(),
  client: z.string().nullable().optional(),
  grossAmount: z.number().nullable().optional(),
  netAmount: z.number().nullable().optional(),
  vatAmount: z.number().nullable().optional(),
  vatRate: z.number().nullable().optional(),
  currency: z.string().nullable().optional(),
  paymentStatus: z.string().nullable().optional(),
  paymentMethod: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  subcategory: z.string().nullable().optional(),
  reviewNotes: z.string().nullable().optional(),
  userOverrides: z.record(z.string(), z.any()).nullable().optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();
  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const { userOverrides, ...fields } = parsed.data;

  await db
    .update(extraction)
    .set({
      ...fields,
      userOverrides: userOverrides ? JSON.stringify(userOverrides) : undefined,
      reviewedAt: new Date(),
      reviewedBy: session.user.id,
      updatedAt: new Date(),
    })
    .where(and(eq(extraction.documentId, id), eq(extraction.userId, session.user.id)));

  return NextResponse.json({ success: true });
}
