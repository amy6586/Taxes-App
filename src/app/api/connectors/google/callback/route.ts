import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { documentSource, verification } from "@/lib/db/schema";
import { eq, and, gt } from "drizzle-orm";
import { exchangeGoogleCode, getGoogleUserEmail } from "@/lib/services/gmail";
import { generateId } from "@/lib/utils/id";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");

  const appUrl = process.env.APP_URL || "http://localhost:3000";

  if (error || !code || !state) {
    return NextResponse.redirect(`${appUrl}/connectors?error=${error ?? "cancelled"}`);
  }

  // Verify state
  const rows = await db
    .select()
    .from(verification)
    .where(
      and(
        eq(verification.identifier, `oauth:google:${state}`),
        gt(verification.expiresAt, new Date())
      )
    )
    .limit(1);

  if (!rows.length) {
    return NextResponse.redirect(`${appUrl}/connectors?error=invalid_state`);
  }

  const userId = rows[0].value;
  await db.delete(verification).where(eq(verification.id, `oauth_${state}`));

  try {
    const redirectUri = `${appUrl}/api/connectors/google/callback`;
    const tokens = await exchangeGoogleCode(code, redirectUri);
    const email = await getGoogleUserEmail(tokens.access_token);

    const config = JSON.stringify({
      provider: "google",
      email,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      tokenExpiry: Math.floor(Date.now() / 1000) + tokens.expires_in,
    });

    // Upsert: if same email already connected, update tokens
    const existing = await db
      .select({ id: documentSource.id })
      .from(documentSource)
      .where(and(eq(documentSource.userId, userId), eq(documentSource.name, email)))
      .limit(1);

    if (existing.length) {
      await db
        .update(documentSource)
        .set({ config, lastSyncedAt: null })
        .where(eq(documentSource.id, existing[0].id));
    } else {
      await db.insert(documentSource).values({
        id: generateId("src"),
        userId,
        type: "gmail",
        name: email,
        config,
        createdAt: new Date(),
      });
    }

    return NextResponse.redirect(`${appUrl}/connectors?connected=gmail&email=${encodeURIComponent(email)}`);
  } catch (err: any) {
    console.error("Google OAuth callback error:", err);
    return NextResponse.redirect(`${appUrl}/connectors?error=token_exchange`);
  }
}
