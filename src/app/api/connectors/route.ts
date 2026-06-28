import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { documentSource } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sources = await db
    .select()
    .from(documentSource)
    .where(eq(documentSource.userId, session.user.id));

  // Strip tokens from config before sending to client
  const sanitized = sources.map((s) => {
    const config = s.config ? JSON.parse(s.config) : {};
    return {
      id: s.id,
      type: s.type,
      name: s.name,
      lastSyncedAt: s.lastSyncedAt,
      createdAt: s.createdAt,
      email: config.email ?? s.name,
    };
  });

  return NextResponse.json({ connectors: sanitized });
}
