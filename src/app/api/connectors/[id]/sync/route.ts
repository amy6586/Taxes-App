import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { documentSource } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { headers } from "next/headers";
import { syncGmailAccount, refreshGoogleToken } from "@/lib/services/gmail";
import { syncOutlookAccount, refreshMicrosoftToken } from "@/lib/services/outlook";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const apiKey = process.env.ANTHROPIC_API_KEY;

  const sources = await db
    .select()
    .from(documentSource)
    .where(and(eq(documentSource.id, id), eq(documentSource.userId, session.user.id)))
    .limit(1);

  if (!sources.length) return NextResponse.json({ error: "Connector not found" }, { status: 404 });

  const source = sources[0];
  const config = JSON.parse(source.config ?? "{}");

  // Refresh token if expired (with 60s buffer)
  const now = Math.floor(Date.now() / 1000);
  let accessToken: string = config.accessToken;

  if (config.tokenExpiry && config.tokenExpiry - 60 < now) {
    if (!config.refreshToken) {
      return NextResponse.json(
        { error: "Token expired and no refresh token available. Please reconnect." },
        { status: 401 }
      );
    }

    try {
      let refreshed: { access_token: string; expires_in: number };
      if (source.type === "gmail") {
        refreshed = await refreshGoogleToken(config.refreshToken);
      } else {
        refreshed = await refreshMicrosoftToken(config.refreshToken);
      }

      accessToken = refreshed.access_token;
      config.accessToken = accessToken;
      config.tokenExpiry = now + refreshed.expires_in;

      await db
        .update(documentSource)
        .set({ config: JSON.stringify(config) })
        .where(eq(documentSource.id, id));
    } catch {
      return NextResponse.json(
        { error: "Token refresh failed. Please reconnect this account." },
        { status: 401 }
      );
    }
  }

  try {
    let stats;
    if (source.type === "gmail") {
      stats = await syncGmailAccount(
        id, session.user.id, accessToken, source.lastSyncedAt, apiKey
      );
    } else if (source.type === "outlook") {
      stats = await syncOutlookAccount(
        id, session.user.id, accessToken, source.lastSyncedAt, apiKey
      );
    } else {
      return NextResponse.json({ error: "Unknown connector type" }, { status: 400 });
    }

    await db
      .update(documentSource)
      .set({ lastSyncedAt: new Date() })
      .where(eq(documentSource.id, id));

    return NextResponse.json({ success: true, stats });
  } catch (err: any) {
    console.error(`Sync failed for ${id}:`, err.message);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
